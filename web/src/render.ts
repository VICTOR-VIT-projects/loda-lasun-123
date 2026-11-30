import * as THREE from 'three';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { NavGrid } from './nav/grid';
import { findPath } from './nav/astar';

/**
 * Scan renderer used for the demo videos. Driven by window.__render(mode, f), f in [0,1].
 *  - 'cloud' / 'mesh': replay the capture using the SOLVED camera poses and FOV (same view as the phone had)
 *  - 'orbit': dollhouse orbit of the mesh with the capture path and a moving camera marker
 * Query: ?scene=house3&w=960&h=540&cut=1.1 (cut = y above which the ceiling is clipped in orbit mode)
 */
const q = new URLSearchParams(location.search);
const base = `/scenes/${q.get('scene') ?? 'house3'}`;
const W = Number(q.get('w') ?? innerWidth), H = Number(q.get('h') ?? innerHeight);
const CUT = Number(q.get('cut') ?? 1.1);

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, W / H, 0.03, 200);

// soft vertical gradient background instead of flat black
const bg = document.createElement('canvas');
bg.width = 2; bg.height = 256;
{
  const g = bg.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0f1620'); grad.addColorStop(1, '#05070a');
  g.fillStyle = grad; g.fillRect(0, 0, 2, 256);
}
{ const t = new THREE.CanvasTexture(bg); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; }

const buf = async (u: string) => (await fetch(u)).arrayBuffer();
const poseFile = await (await fetch(`${base}/poses.json`)).json();
const poses: { p: number[]; R: number[] }[] = poseFile.poses;
const info = await (await fetch(`${base}/info.json`)).json();
camera.fov = poseFile.fovy;

// ---- point cloud with round, soft sprites
const pos = new Float32Array(await buf(`${base}/cloud_pos.bin`));
const col = new Uint8Array(await buf(`${base}/cloud_col.bin`));
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
const sprite = document.createElement('canvas');
sprite.width = sprite.height = 64;
{
  const g = sprite.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.7, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
}
const cloud = new THREE.Points(geo, new THREE.PointsMaterial({
  size: 0.021, vertexColors: true, sizeAttenuation: true, map: new THREE.CanvasTexture(sprite), alphaTest: 0.35, transparent: false,
}));
scene.add(cloud);

// ---- mesh (Open3D writes float64 PLY data, which WebGL cannot upload)
const meshGeo = new PLYLoader().parse(await buf(`${base}/mesh.ply`));
for (const name of Object.keys(meshGeo.attributes)) {
  const a = meshGeo.getAttribute(name) as THREE.BufferAttribute;
  if (a.array instanceof Float64Array) meshGeo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a.array), a.itemSize));
}
meshGeo.computeVertexNormals();
const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT);
const mesh = new THREE.Mesh(meshGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, clippingPlanes: [clip] }));
scene.add(mesh);
// invisible occluder: hides cloud points lying behind the reconstructed surface, so far points
// no longer show through the gaps between sprites on nearer surfaces
const occluder = new THREE.Mesh(meshGeo, new THREE.MeshBasicMaterial({
  colorWrite: false, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6, side: THREE.DoubleSide, clippingPlanes: [clip],
}));
occluder.renderOrder = -1; // must draw before the cloud so its depth is already in the buffer
scene.add(occluder);

// ---- capture path + moving camera marker (orbit mode)
const pathPts = poses.map((p) => new THREE.Vector3(p.p[0], p.p[1], p.p[2]));
const pathLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pathPts), new THREE.LineBasicMaterial({ color: 0x2dd4bf }));
const marker = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
marker.geometry.rotateX(-Math.PI / 2);
scene.add(pathLine, marker);

// ---- pose interpolation between solved keyframe poses
const mats = poses.map((p) => {
  const m = new THREE.Matrix4().set(
    p.R[0], p.R[1], p.R[2], p.p[0], p.R[3], p.R[4], p.R[5], p.p[1], p.R[6], p.R[7], p.R[8], p.p[2], 0, 0, 0, 1);
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(pos, q, s);
  return { pos, q };
});
function poseAt(f: number) {
  // keyframe i was taken from time window i, so its time is (i + 0.5) / n
  const x = Math.min(mats.length - 1, Math.max(0, f * mats.length - 0.5));
  const i = Math.floor(x), j = Math.min(mats.length - 1, i + 1), t = x - i;
  return { pos: mats[i].pos.clone().lerp(mats[j].pos, t), q: mats[i].q.clone().slerp(mats[j].q, t) };
}

const centre = new THREE.Vector3(...[0, 1, 2].map((a) => (info.min[a] + info.max[a]) / 2));
const extent = Math.max(info.max[0] - info.min[0], info.max[2] - info.min[2]);

// ---- navigation view: the REAL web planner (A*) on the exported grid, plus detected POIs
const navGroup = new THREE.Group();
scene.add(navGroup);
let route: [number, number][] = [];
let routeLen = 0;
const routeInfo: Record<string, unknown> = {};
{
  const gj = await fetch(`${base}/navgrid.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const pois: { id: string; label: string; position: [number, number]; support?: number }[] =
    await fetch(`${base}/pois.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  const textSprite = (text: string, color = '#e6edf3') => {
    const c = document.createElement('canvas');
    c.width = 384; c.height = 80;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(11,15,20,0.82)'; g.strokeStyle = '#2dd4bf'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(4, 4, 376, 72, 16); g.fill(); g.stroke();
    g.fillStyle = color; g.font = 'bold 38px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 192, 42);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    sp.scale.set(1.2, 0.25, 1);
    sp.renderOrder = 10;
    return sp;
  };
  if (gj) {
    const grid = NavGrid.fromJSON(gj);
    // colour overlay of cell states on the floor
    const px = 3, cv = document.createElement('canvas');
    cv.width = grid.width * px; cv.height = grid.height * px;
    const g = cv.getContext('2d')!;
    const colours: Record<number, string> = { 0: 'rgba(45,212,191,0.38)', 1: 'rgba(239,68,68,0.55)', 3: 'rgba(251,191,36,0.38)' };
    for (let j = 0; j < grid.height; j++) for (let i = 0; i < grid.width; i++) {
      const c = colours[grid.cells[grid.idx(i, j)]];
      if (c) { g.fillStyle = c; g.fillRect(i * px, j * px, px, px); }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    const wm = grid.width * grid.cell, hm = grid.height * grid.cell;
    const ov = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    ov.rotation.x = -Math.PI / 2;
    ov.position.set(grid.originX + wm / 2, 0.03, grid.originZ + hm / 2);
    navGroup.add(ov);

    // POIs: pin + label
    for (const p of pois) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 14), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      pin.position.set(p.position[0], 0.12, p.position[1]);
      const lab = textSprite(p.label);
      lab.position.set(p.position[0], 0.55, p.position[1]);
      navGroup.add(pin, lab);
    }
    // route: start of the capture -> two real POIs, planned on the inflated grid (0.3 m agent radius)
    const plan = grid.inflate(0.3);
    const start: [number, number] = [poses[0].p[0], poses[0].p[2]];
    const far = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const ranked = pois.slice().sort((a, b) => (b.support ?? 0) - (a.support ?? 0));
    const A = ranked.find((p) => far(start, p.position) > 2.5);
    const B = ranked.find((p) => A && p.id !== A.id && far(A.position, p.position) > 2.5);
    const legs: [number, number][][] = [];
    let cur = start;
    for (const t of [A, B]) {
      if (!t) continue;
      const r = findPath(plan, cur[0], cur[1], t.position[0], t.position[1]);
      if (r) { legs.push(r.points); cur = r.points[r.points.length - 1]; }
    }
    route = legs.flat();
    for (let k = 1; k < route.length; k++) routeLen += Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]);
    Object.assign(routeInfo, { from: 'capture start', to: [A?.label, B?.label].filter(Boolean), length_m: +routeLen.toFixed(1), pois: pois.length });
  }
}
const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x2dd4bf, side: THREE.DoubleSide, depthTest: false }));
ribbon.renderOrder = 5;
const walker = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
walker.renderOrder = 6;
navGroup.add(ribbon, walker);
function updateRoute(f: number) {
  if (route.length < 2) { ribbon.visible = walker.visible = false; return; }
  const target = Math.min(1, f * 1.1) * routeLen; // arrive slightly before the end of the clip
  const pts: THREE.Vector3[] = [new THREE.Vector3(route[0][0], 0.06, route[0][1])];
  let acc = 0;
  for (let k = 1; k < route.length; k++) {
    const seg = Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]);
    if (acc + seg >= target) {
      const t = seg ? (target - acc) / seg : 0;
      pts.push(new THREE.Vector3(route[k - 1][0] + (route[k][0] - route[k - 1][0]) * t, 0.06, route[k - 1][1] + (route[k][1] - route[k - 1][1]) * t));
      break;
    }
    acc += seg;
    pts.push(new THREE.Vector3(route[k][0], 0.06, route[k][1]));
  }
  const pos: number[] = [];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    const d = new THREE.Vector3().subVectors(b, a); if (d.lengthSq() < 1e-9) continue; d.normalize();
    const n = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(0.06);
    const qd = [a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().sub(n)];
    pos.push(...qd[0].toArray(), ...qd[1].toArray(), ...qd[2].toArray(), ...qd[1].toArray(), ...qd[3].toArray(), ...qd[2].toArray());
  }
  ribbon.geometry.dispose();
  ribbon.geometry = new THREE.BufferGeometry();
  ribbon.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  walker.position.copy(pts[pts.length - 1]).setY(0.15);
  ribbon.visible = walker.visible = true;
}
(window as unknown as Record<string, unknown>).__navInfo = routeInfo;

(window as unknown as Record<string, unknown>).__render = (mode: 'cloud' | 'mesh' | 'orbit' | 'nav', f: number) => {
  cloud.visible = mode === 'cloud';
  occluder.visible = mode === 'cloud';
  mesh.visible = mode === 'mesh' || mode === 'orbit' || mode === 'nav';
  pathLine.visible = marker.visible = mode === 'orbit';
  navGroup.visible = mode === 'nav';
  const cp = poseAt(f);
  if (mode === 'nav') {
    updateRoute(f);
    const el = 1.05, r = extent * 0.62 * (camera.aspect < 2.5 ? 1.75 : 1);
    camera.fov = 42;
    camera.position.set(centre.x, centre.y + Math.sin(el) * r, centre.z + Math.cos(el) * r * 0.55);
    camera.up.set(0, 1, 0);
    camera.lookAt(centre.x, 0, centre.z);
  } else if (mode === 'orbit') {
    const az = Math.PI / 2 + (f - 0.5) * 1.7, el = 0.5, r = extent * 0.4;
    camera.fov = 45;
    camera.position.set(centre.x + Math.sin(az) * Math.cos(el) * r, centre.y + Math.sin(el) * r, centre.z + Math.cos(az) * Math.cos(el) * r);
    camera.up.set(0, 1, 0);
    camera.lookAt(centre.x, centre.y * 0.6, centre.z);
    marker.position.copy(cp.pos);
    marker.quaternion.copy(cp.q);
    marker.rotateY(Math.PI);
  } else {
    camera.fov = poseFile.fovy;
    camera.position.copy(cp.pos);
    camera.quaternion.copy(cp.q);
  }
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return true;
};
(window as unknown as Record<string, unknown>).__ready = true;
