import * as THREE from 'three';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { NavGrid, FREE, BLOCKED, PREDICTED, UNKNOWN } from './nav/grid';
import { findPath, type PathResult } from './nav/astar';
import { POIIndex, type POI } from './poi';

/**
 * Namma Space viewer. Loads a reconstructed scene (mesh + nav grid + POIs) from /scenes/<id>/ and offers
 * first-person roaming, POI search, jump-to, and obstacle-aware routes. Routes that cross floor the camera never
 * actually saw are drawn amber and flagged, because that floor is a prediction, not an observation.
 */
const params = new URLSearchParams(location.search);
const SCENE = params.get('scene') ?? 'house8';
const AGENT_RADIUS = 0.3;
const WALK = 1.5; // m/s auto-walk

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0f14);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 200);

let yaw = 0, pitch = 0, eye = 1.4;
let grid!: NavGrid, plan!: NavGrid, relaxed!: NavGrid, index!: POIIndex;
let pois: POI[] = [];
const markers: { poi: POI; mesh: THREE.Sprite }[] = [];
const routeGroup = new THREE.Group();
scene.add(routeGroup);
let route: PathResult | null = null, routeTarget: POI | null = null, walkT: number | null = null;
let minimapBig = false;
const keys = new Set<string>();

function toast(msg: string, ms = 2600) {
  const t = $('toast');
  t.textContent = msg; t.style.display = 'block';
  window.setTimeout(() => (t.style.display = 'none'), ms);
}
const progress = (f: number, text?: string) => {
  ($('bar').firstElementChild as HTMLElement).style.width = `${Math.round(f * 100)}%`;
  if (text) $('gate-sub').textContent = text;
};

let _pin: THREE.CanvasTexture | null = null;
function pinTex() {
  if (_pin) return _pin;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(8,12,17,0.9)"; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill();
  g.fillStyle = "#fbbf24"; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill();
  return (_pin = new THREE.CanvasTexture(c));
}

// ---------------------------------------------------------------- loading
async function load() {
  const base = `${import.meta.env.BASE_URL}scenes/${SCENE}`;
  const j = (u: string) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${u}: ${r.status}`))));
  progress(0.05, 'Reading scene...');
  const [info, poseFile, gridJson] = await Promise.all([j(`${base}/info.json`), j(`${base}/poses.json`), j(`${base}/navgrid.json`)]);
  pois = await fetch(`${base}/pois.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  $('scene-name').textContent = info.name ?? SCENE;

  progress(0.15, 'Downloading 3D surface...');
  const meshBuf = await (await fetch(`${base}/mesh.ply`)).arrayBuffer();
  progress(0.7, 'Building surface...');
  const g = new PLYLoader().parse(meshBuf);
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute; // Open3D writes float64, WebGL needs float32
    if (a.array instanceof Float64Array) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a.array), a.itemSize));
  }
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  scene.add(mesh); // pulled toward the camera so it always wins over the fill points drawn at the same surface

  // soft point-cloud fill behind the surface so unmeshed gaps are not black voids
  if (params.get('fill') === '1') { // raw fill points are off by default: they read as noise
    try {
      const [pb, cb] = await Promise.all([fetch(`${base}/cloud_pos.bin`).then((r) => r.arrayBuffer()), fetch(`${base}/cloud_col.bin`).then((r) => r.arrayBuffer())]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pb), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(cb), 3, true));
      scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.018, vertexColors: true, sizeAttenuation: true })));
    } catch { /* optional */ }
  }

  grid = NavGrid.fromJSON(gridJson);
  plan = grid.inflate(AGENT_RADIUS);
  relaxed = grid.inflate(0.18, false); // fallback squeezes through tighter gaps (and may cross unscanned space)
  relaxed.allowUnknown = true;
  index = new POIIndex(pois);

  // eye height and start pose come from the capture itself
  const ys = poseFile.poses.map((p: { p: number[] }) => p.p[1]).sort((a: number, b: number) => a - b);
  eye = ys[Math.floor(ys.length / 2)];
  const p0 = poseFile.poses[0];
  camera.position.set(p0.p[0], eye, p0.p[2]);
  const fx = -p0.R[2], fz = -p0.R[8]; // camera forward in world
  yaw = Math.atan2(-fx, -fz);

  // POI pins
  for (const p of pois) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: pinTex(), sizeAttenuation: false, depthTest: false, transparent: true }));
    m.scale.set(0.028, 0.028, 1);
    m.position.set(p.position[0], Math.max(0.5, (p as POI & { height?: number }).height ?? 0.7) , p.position[1]);
    m.renderOrder = 4;
    m.userData.poi = p;
    scene.add(m);
    markers.push({ poi: p, mesh: m });
  }
  buildChips();
  buildMinimapBase();
  progress(1, 'Ready');
  $('gate-title').textContent = info.name ?? 'Space ready';
  $('gate-sub').textContent = `${pois.length} points of interest detected. Search for anything, or walk around.`;
  $('bar').style.display = 'none';
  $('enter').style.display = 'block';
  $('keys').style.display = matchMedia('(pointer:coarse)').matches ? 'none' : 'block';
}

// ---------------------------------------------------------------- search + POI UI
const q = $<HTMLInputElement>('q');
const results = $<HTMLUListElement>('results');
let shown: POI[] = [];

function buildChips() {
  const counts = new Map<string, number>();
  for (const p of pois) counts.set(p.label, (counts.get(p.label) ?? 0) + 1);
  $('chips').innerHTML = [...counts.entries()].sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `<button class="chip" data-l="${l}">${l}<small>${n}</small></button>`).join('');
}
$('chips').addEventListener('click', (e) => {
  const c = (e.target as HTMLElement).closest('.chip') as HTMLElement | null;
  if (c) { q.value = c.dataset.l!; renderResults(); }
});

function distTo(p: POI) { return Math.hypot(p.position[0] - camera.position.x, p.position[1] - camera.position.z); }
function renderResults() {
  const text = q.value.trim();
  shown = text ? index.search(text, [camera.position.x, camera.position.z], 10) : [];
  results.innerHTML = shown.map((p, i) =>
    `<li data-i="${i}"><span class="n">${p.label} <small>${distTo(p).toFixed(0)} m away</small></span><button data-a="jump">Jump</button><button data-a="go">Route</button></li>`).join('')
    || (text ? '<li><span class="n"><small>No match. Try rack, shelf, door or exit.</small></span></li>' : '');
}
q.addEventListener('input', renderResults);
// FPS-style pointer lock swallows clicks: release it whenever the user goes to the UI
q.addEventListener('focus', () => document.exitPointerLock?.());
for (const id of ['route', 'results', 'chips', 'mini']) $(id).addEventListener('mouseenter', () => document.exitPointerLock?.());
q.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter' && shown[0]) goTo(shown[0]);
  if (e.key === 'Escape') q.blur();
});
results.addEventListener('click', (e) => {
  const li = (e.target as HTMLElement).closest('li') as HTMLElement | null;
  if (!li || li.dataset.i === undefined) return;
  const p = shown[Number(li.dataset.i)];
  const a = (e.target as HTMLElement).closest('button')?.dataset.a;
  if (a === 'jump') jump(p); else goTo(p);
});

/** Walkable cell nearest to a point, searched on the inflated planning grid. */
function snap(x: number, z: number): [number, number] | null {
  const [i, j] = plan.worldToCell(x, z);
  const c = plan.nearestFree(i, j, 60);
  return c ? plan.cellToWorld(c[0], c[1]) : null;
}

function faceTowards(x: number, z: number) { yaw = Math.atan2(-(x - camera.position.x), -(z - camera.position.z)); pitch = 0; }

function jump(p: POI) {
  const s = snap(p.position[0], p.position[1]);
  if (!s) return toast('No walkable floor near that item.');
  // stand ~1.2 m short of it, looking at it
  const dx = p.position[0] - s[0], dz = p.position[1] - s[1];
  const d = Math.hypot(dx, dz);
  const back = snap(s[0] - (dx / (d || 1)) * 1.0, s[1] - (dz / (d || 1)) * 1.0) ?? s;
  camera.position.set(back[0], eye, back[1]);
  faceTowards(p.position[0], p.position[1]);
  clearRoute();
  toast(`Jumped to ${p.label}`);
  q.blur();
}

// ---------------------------------------------------------------- routing
function clearRoute() {
  route = null; routeTarget = null; walkT = null;
  routeGroup.clear();
  $('route').style.display = 'none';
}

function goTo(p: POI) {
  const target = snap(p.position[0], p.position[1]);
  if (!target) return toast('No walkable floor near that item.');
  // 1) strict plan: observed + predicted floor only. 2) fallback: may cross never-scanned space at high cost, and says so.
  let usedPlan = plan;
  let res = findPath(plan, camera.position.x, camera.position.z, target[0], target[1]);
  if (!res) {
    usedPlan = relaxed;
    res = findPath(relaxed, camera.position.x, camera.position.z, target[0], target[1]);
  }
  routeGroup.clear();
  if (!res) {
    $('route').style.display = 'block';
    route = null; routeTarget = null; walkT = null;
    $('route').innerHTML = `<h3>${p.label}</h3><div class="m">No walkable route from here.</div><div class="warn">Blocked by obstacles in every direction. Try Jump instead.</div><div class="row"><button class="btn" id="rclose">Close</button></div>`;
    $('rclose').onclick = clearRoute;
    return;
  }
  route = res; routeTarget = p; walkT = null;
  q.blur(); results.innerHTML = '';
  drawRoute(res);
  // how much of the route is over unverified floor?
  let pred = 0, unk = 0;
  for (let k = 1; k < res.points.length; k++) {
    const [ax, az] = res.points[k - 1], [bx, bz] = res.points[k];
    pred += usedPlan.predictedLength(ax, az, bx, bz); unk += usedPlan.unknownLength(ax, az, bx, bz);
  }
  const pct = Math.round((100 * pred) / Math.max(res.length, 0.01));
  const upct = Math.round((100 * unk) / Math.max(res.length, 0.01));
  $('route').style.display = 'block';
  $('route').innerHTML = `<h3>Route to ${p.label}</h3>
    <div class="m">${res.length.toFixed(1)} m &middot; about ${Math.max(1, Math.round(res.length / 1.3))} s walk</div>
    ${upct >= 3 ? `<div class="warn" style="color:var(--bad);background:rgba(248,113,113,.12)">${upct}% of this route passes through space that was never scanned (shown red). It is a best guess, not a verified path.</div>` : ''}
    ${pct >= 10 ? `<div class="warn">${pct}% crosses predicted floor that was inferred, not seen (shown amber).</div>` : ''}
    <div class="row"><button class="btn primary" id="rwalk">Walk me there</button><button class="btn" id="rclose">Clear</button></div>`;
  $('rwalk').onclick = () => { walkT = 0; };
  $('rclose').onclick = clearRoute;
  faceTowards(res.points[Math.min(1, res.points.length - 1)][0], res.points[Math.min(1, res.points.length - 1)][1]);
}

/** Floor ribbon: teal over observed floor, amber over predicted floor. */
function drawRoute(res: PathResult) {
  const pos: number[] = [], col: number[] = [];
  const teal = [0.18, 0.83, 0.75], amber = [0.98, 0.75, 0.14], red = [0.97, 0.44, 0.44];
  const pts: [number, number][] = [res.points[0]];
  for (let k = 1; k < res.points.length; k++) { // resample every 0.3 m so colour can change along a segment
    const [ax, az] = res.points[k - 1], [bx, bz] = res.points[k];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3));
    for (let s = 1; s <= n; s++) pts.push([ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n]);
  }
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * 0.07, nz = (dx / l) * 0.07;
    const [ci, cj] = grid.worldToCell((ax + bx) / 2, (az + bz) / 2);
    const st = grid.inBounds(ci, cj) ? grid.cells[grid.idx(ci, cj)] : UNKNOWN;
    const c = st === PREDICTED ? amber : st === UNKNOWN ? red : teal;
    const y = 0.05;
    pos.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz);
    for (let v = 0; v < 6; v++) col.push(...c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const rib = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: false }));
  rib.renderOrder = 3;
  routeGroup.add(rib);
  const end = res.points[res.points.length - 1];
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.35, depthTest: false }));
  beacon.position.set(end[0], 1.0, end[1]);
  beacon.renderOrder = 3;
  routeGroup.add(beacon);
}

// ---------------------------------------------------------------- controls
addEventListener('keydown', (e) => {
  if (document.activeElement === q) return;
  keys.add(e.code);
  if (e.code === 'KeyM') minimapBig = !minimapBig;
  if (e.code === 'KeyF') { q.focus(); e.preventDefault(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
const enterBtn = $('enter');
enterBtn.addEventListener('click', () => {
  $('gate').style.display = 'none';
  if (!matchMedia('(pointer:coarse)').matches) canvas.requestPointerLock?.();
});
canvas.addEventListener('click', (e) => {
  if (document.pointerLockElement !== canvas && !matchMedia('(pointer:coarse)').matches) canvas.requestPointerLock?.();
  else pick(e.clientX, e.clientY);
});
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  yaw -= e.movementX * 0.0022;
  pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0022));
});
// touch: left stick moves, dragging anywhere else looks
const stick = $('stick');
const mv = { x: 0, z: 0 };
let lookTouch: { id: number; x: number; y: number } | null = null;
stick.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
stick.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const r = stick.getBoundingClientRect(), t = e.touches[0];
  const dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.min(1, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
  mv.x = Math.cos(a) * l; mv.z = Math.sin(a) * l;
  (stick.firstElementChild as HTMLElement).style.transform = `translate(${mv.x * 34}px, ${mv.z * 34}px)`;
}, { passive: false });
stick.addEventListener('touchend', () => { mv.x = mv.z = 0; (stick.firstElementChild as HTMLElement).style.transform = ''; });
canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!lookTouch) return;
  for (const t of Array.from(e.changedTouches)) if (t.identifier === lookTouch.id) {
    yaw -= (t.clientX - lookTouch.x) * 0.005;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - (t.clientY - lookTouch.y) * 0.005));
    lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
}, { passive: true });
canvas.addEventListener('touchend', () => (lookTouch = null));

const ray = new THREE.Raycaster();
function pick(px: number, py: number) {
  ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1), camera);
  const hit = ray.intersectObjects(markers.map((m) => m.mesh), false)[0];
  if (hit) goTo(hit.object.userData.poi as POI);
}

function tryMove(dx: number, dz: number) {
  const p = camera.position;
  const [ci] = plan.worldToCell(p.x + dx, p.z);
  const [, cj] = plan.worldToCell(p.x + dx, p.z);
  if (plan.isFree(ci, cj)) p.x += dx;
  const [ci2, cj2] = plan.worldToCell(p.x, p.z + dz);
  if (plan.isFree(ci2, cj2)) p.z += dz;
}

// ---------------------------------------------------------------- minimap
const mini = $<HTMLCanvasElement>('minimap');
const mctx = mini.getContext('2d')!;
let baseImg: HTMLCanvasElement;
let mScale = 1;
function buildMinimapBase() {
  baseImg = document.createElement('canvas');
  baseImg.width = grid.width; baseImg.height = grid.height;
  const g = baseImg.getContext('2d')!;
  const colours: Record<number, string> = { [FREE]: '#1f9e8f', [BLOCKED]: '#7f2a2a', [PREDICTED]: '#8a6a14' };
  for (let j = 0; j < grid.height; j++) for (let i = 0; i < grid.width; i++) {
    const c = colours[grid.cells[grid.idx(i, j)]];
    if (c) { g.fillStyle = c; g.fillRect(i, j, 1, 1); }
  }
}
function drawMinimap() {
  const W = mini.width, H = mini.height;
  mctx.fillStyle = '#0a1017'; mctx.fillRect(0, 0, W, H);
  mScale = Math.min(W / grid.width, H / grid.height);
  const ox = (W - grid.width * mScale) / 2, oy = (H - grid.height * mScale) / 2;
  mctx.imageSmoothingEnabled = false;
  mctx.drawImage(baseImg, ox, oy, grid.width * mScale, grid.height * mScale);
  const toM = (x: number, z: number): [number, number] => [ox + ((x - grid.originX) / grid.cell) * mScale, oy + ((z - grid.originZ) / grid.cell) * mScale];
  if (route) {
    mctx.strokeStyle = '#fff'; mctx.lineWidth = 2; mctx.beginPath();
    route.points.forEach(([x, z], k) => { const [a, b] = toM(x, z); k ? mctx.lineTo(a, b) : mctx.moveTo(a, b); });
    mctx.stroke();
  }
  for (const p of pois) { const [a, b] = toM(p.position[0], p.position[1]); mctx.fillStyle = p === routeTarget ? '#fff' : '#fbbf24'; mctx.fillRect(a - 1.5, b - 1.5, 3, 3); }
  const [px, pz] = toM(camera.position.x, camera.position.z);
  mctx.fillStyle = '#2dd4bf'; mctx.beginPath(); mctx.arc(px, pz, 4, 0, 7); mctx.fill();
  mctx.strokeStyle = '#2dd4bf'; mctx.lineWidth = 2; mctx.beginPath(); mctx.moveTo(px, pz); mctx.lineTo(px - Math.sin(yaw) * 14, pz - Math.cos(yaw) * 14); mctx.stroke();
}
mini.addEventListener('click', (e) => { // click the map to route to that spot
  const r = mini.getBoundingClientRect();
  const sx = ((e.clientX - r.left) / r.width) * mini.width, sy = ((e.clientY - r.top) / r.height) * mini.height;
  const ox = (mini.width - grid.width * mScale) / 2, oy = (mini.height - grid.height * mScale) / 2;
  const wx = grid.originX + ((sx - ox) / mScale) * grid.cell, wz = grid.originZ + ((sy - oy) / mScale) * grid.cell;
  const t = snap(wx, wz);
  if (t) goTo({ id: 'spot', label: 'selected spot', kind: 'zone', position: [t[0], t[1]] });
});

// ---------------------------------------------------------------- label under the crosshair
const label = $('label');
const v3 = new THREE.Vector3();
function updateLabel() {
  let best: POI | null = null, bd = 1e9;
  for (const m of markers) {
    v3.copy(m.mesh.position).project(camera);
    if (v3.z > 1) continue;
    const d = Math.hypot(v3.x, v3.y);
    if (d < 0.07 && d < bd) { best = m.poi; bd = d; }
  }
  if (best) {
    const mk = markers.find((m) => m.poi === best)!;
    v3.copy(mk.mesh.position).project(camera);
    label.style.display = 'block';
    label.style.left = `${(v3.x * 0.5 + 0.5) * innerWidth}px`;
    label.style.top = `${(-v3.y * 0.5 + 0.5) * innerHeight}px`;
    label.textContent = `${best.label} - click for route`;
  } else label.style.display = 'none';
}

// ---------------------------------------------------------------- loop
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  mini.width = minimapBig ? 480 : 240; mini.height = minimapBig ? 340 : 170;
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function step(dt: number) {
  const speed = (keys.has('ShiftLeft') ? 3.2 : 1.6) * dt;
  if (walkT !== null && route) {
    walkT += WALK * dt;
    let rem = walkT, pos = route.points[route.points.length - 1];
    for (let k = 1; k < route.points.length; k++) {
      const a = route.points[k - 1], b = route.points[k];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (rem <= seg) {
        const t = rem / seg;
        pos = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const want = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
        let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        yaw += d * Math.min(1, dt * 5);
        break;
      }
      rem -= seg;
    }
    camera.position.x = pos[0]; camera.position.z = pos[1];
    if (walkT >= route.length) { toast(`Arrived at ${routeTarget?.label}`); walkT = null; }
  } else {
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) - mv.z;
    const r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + mv.x;
    if (f || r) {
      const sx = -Math.sin(yaw), sz = -Math.cos(yaw), len = Math.max(1, Math.hypot(f, r));
      tryMove(((sx * f - sz * r) / len) * speed, ((sz * f + sx * r) / len) * speed);
    }
  }
  camera.position.y = eye;
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
}
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (grid) {
    step(dt);
    renderer.render(scene, camera);
    drawMinimap();
    updateLabel();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

load().catch((e) => {
  $('gate-title').textContent = 'Could not load this space';
  $('gate-sub').textContent = String(e.message ?? e);
  $('bar').style.display = 'none';
});

// hooks for automated checks and the demo recorder
(window as unknown as Record<string, unknown>).__namma = {
  camera, get ready() { return !!grid; },
  search: (t: string) => { q.value = t; renderResults(); return shown.map((p) => p.label); },
  goTo: (i: number) => goTo(shown[i]), jump: (i: number) => jump(shown[i]),
  walk: () => { walkT = 0; }, setView: (x: number, z: number, y: number) => { camera.position.set(x, eye, z); yaw = y; pitch = 0; },
  get route() { return route ? { length: route.length, target: routeTarget?.label } : null; },
};
