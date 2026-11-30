'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { BASE, OFFSET, SCENE } from '@/lib/venue';
import { useStore, useTheme } from '@/lib/store';

/** Clips the scan's ceiling while the camera is in a wide (flythrough / preview) shot. constant 99 = no clipping. */
export const ceilClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99);

export function Venue() {
  const { gl } = useThree();
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);
  const semantic = useStore((s) => s.semantic);
  const photo = useRef<Float32Array | null>(null);
  const sem = useRef<Float32Array | null>(null);

  useEffect(() => {
    gl.localClippingEnabled = true;
    let dead = false;
    const base = `${BASE}/scenes/${SCENE.scene}`;
    Promise.all([
      fetch(`${base}/mesh.ply`).then((r) => r.arrayBuffer()),
      fetch(`${base}/labels.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
      fetch(`${base}/classes.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([buf, lab, cls]) => {
      if (dead) return;
      const g = new PLYLoader().parse(buf);
      for (const name of Object.keys(g.attributes)) {
        const a = g.getAttribute(name) as THREE.BufferAttribute; // Open3D writes float64, WebGL needs float32
        if (a.array instanceof Float64Array) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a.array), a.itemSize));
      }
      g.translate(-OFFSET[0], 0, -OFFSET[1]); // scan coordinates -> grid coordinates
      const col = g.getAttribute('color') as THREE.BufferAttribute;
      photo.current = Float32Array.from(col.array as ArrayLike<number>);
      if (lab && cls && lab.byteLength === col.count) {
        const l = new Uint8Array(lab);
        const pal = new Map<number, number[]>(cls.classes.map((c: { id: number; color: number[] }) => [c.id, c.color]));
        const out = new Float32Array(col.count * 3);
        for (let i = 0; i < col.count; i++) {
          const c = pal.get(l[i]) ?? [30, 32, 44];
          out[i * 3] = c[0] / 255;
          out[i * 3 + 1] = c[1] / 255;
          out[i * 3 + 2] = c[2] / 255;
        }
        sem.current = out;
      }
      setGeo(g);
      (window as unknown as Record<string, unknown>).__meshReady = true;
    });
    return () => {
      dead = true;
    };
  }, [gl]);

  useEffect(() => {
    if (!geo) return;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    const src = semantic && sem.current ? sem.current : photo.current;
    if (!src) return;
    (col.array as Float32Array).set(src);
    col.needsUpdate = true;
  }, [semantic, geo]);

  if (!geo) return null;
  return (
    <mesh geometry={geo} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} clippingPlanes={[ceilClip]} />
    </mesh>
  );
}

export function Lights() {
  const th = useTheme();
  return (
    <>
      <ambientLight intensity={1.0} color={th.amb} />
      <hemisphereLight args={['#c9d8ff', '#1a2038', 0.8]} />
    </>
  );
}
