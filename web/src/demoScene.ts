import * as THREE from 'three';
import { NavGrid, BLOCKED } from './nav/grid';
import type { POI } from './poi';

/** Procedural two-room test space. Real scans replace this via a scene manifest. */
export interface Box { name: string; min: [number, number]; max: [number, number]; h: number; color: number; solid?: boolean }

export const WORLD = { w: 12, d: 8 };

export const BOXES: Box[] = [
  // outer walls
  { name: 'wall-n', min: [0, -0.1], max: [12, 0], h: 2.8, color: 0xd9d6cf },
  { name: 'wall-s', min: [0, 8], max: [12, 8.1], h: 2.8, color: 0xd9d6cf },
  { name: 'wall-w', min: [-0.1, 0], max: [0, 8], h: 2.8, color: 0xd9d6cf },
  { name: 'wall-e', min: [12, 0], max: [12.1, 8], h: 2.8, color: 0xd9d6cf },
  // divider with a doorway at z 3.4..4.6
  { name: 'div-a', min: [5.9, 0], max: [6.1, 3.4], h: 2.8, color: 0xcfcac0 },
  { name: 'div-b', min: [5.9, 4.6], max: [6.1, 8], h: 2.8, color: 0xcfcac0 },
  // room A: meeting room
  { name: 'meeting table', min: [1.5, 2.5], max: [4.5, 4.5], h: 0.75, color: 0x8b6b4a },
  { name: 'chair 1', min: [1.7, 1.9], max: [2.2, 2.4], h: 0.9, color: 0x3a4a63 },
  { name: 'chair 2', min: [3.7, 1.9], max: [4.2, 2.4], h: 0.9, color: 0x3a4a63 },
  { name: 'whiteboard', min: [0.1, 5.5], max: [0.3, 7.5], h: 1.6, color: 0xf2f2f2 },
  // room B: lounge + reception
  { name: 'sofa', min: [7, 6.6], max: [9.4, 7.6], h: 0.85, color: 0x9b4d4d },
  { name: 'reception desk', min: [10, 1], max: [11.7, 2.6], h: 1.05, color: 0x4d7c8a },
  { name: 'plant', min: [7.2, 0.5], max: [7.8, 1.1], h: 1.2, color: 0x3d7a4a },
  { name: 'pillar', min: [8.8, 3.6], max: [9.2, 4.0], h: 2.8, color: 0xb8b4aa },
];

export const POIS: POI[] = [
  { id: 'mr1', label: 'Meeting Room A', kind: 'room', position: [3, 3.5], bbox: [0.1, 0.1, 5.9, 7.9], tags: ['conference'] },
  { id: 'lounge', label: 'Lounge', kind: 'zone', position: [8.2, 5.5], bbox: [6.1, 4.8, 11.9, 7.9], tags: ['seating'] },
  { id: 'recep', label: 'Reception', kind: 'zone', position: [10.8, 1.8], bbox: [9.6, 0.2, 11.9, 3.2], tags: ['front desk', 'help'] },
  { id: 'sofa', label: '3-seater Sofa', kind: 'object', position: [8.2, 7.1], bbox: [7, 6.6, 9.4, 7.6], tags: ['seating'] },
  { id: 'table', label: 'Meeting Table', kind: 'object', position: [3, 3.5], bbox: [1.5, 2.5, 4.5, 4.5] },
  { id: 'wb', label: 'Whiteboard', kind: 'object', position: [0.3, 6.5], bbox: [0.1, 5.5, 0.3, 7.5] },
  { id: 'exit', label: 'Exit', kind: 'zone', position: [11.6, 5.4], bbox: [11.2, 4.8, 11.9, 6], tags: ['door'] },
];

export function buildNavGrid(cell = 0.1): NavGrid {
  const g = NavGrid.empty(Math.round(WORLD.w / cell), Math.round(WORLD.d / cell), cell, 0, 0);
  for (const b of BOXES) {
    // only things that block a standing person (between knee and head height)
    if (b.h < 0.3) continue;
    const [i0, j0] = g.worldToCell(b.min[0], b.min[1]);
    const [i1, j1] = g.worldToCell(b.max[0] - 1e-6, b.max[1] - 1e-6);
    for (let j = Math.max(0, j0); j <= Math.min(g.height - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(g.width - 1, i1); i++) g.cells[g.idx(i, j)] = BLOCKED;
  }
  return g;
}

export function buildThreeScene(): THREE.Group {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.w, WORLD.d),
    new THREE.MeshStandardMaterial({ color: 0xbfb8a8, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(WORLD.w / 2, 0, WORLD.d / 2);
  group.add(floor);
  for (const b of BOXES) {
    const w = b.max[0] - b.min[0], d = b.max[1] - b.min[1];
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, b.h, d),
      new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.8 }),
    );
    m.position.set(b.min[0] + w / 2, b.h / 2, b.min[1] + d / 2);
    group.add(m);
  }
  return group;
}
