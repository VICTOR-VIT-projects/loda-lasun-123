import scene from './scene.json';

export type Cat = 'seating' | 'dining' | 'display' | 'plant' | 'decor' | 'storage' | 'appliance' | 'access' | 'pin';

export type Poi = {
  id: string;
  name: string;
  cat: Cat;
  x: number;
  z: number;
  zone: string;
  desc: string;
  tags: string[];
};

export type Wall = { x1: number; z1: number; x2: number; z2: number };
export type Block = { x: number; z: number; w: number; d: number; h: number };
export type Zone = { name: string; x1: number; z1: number; x2: number; z2: number; tint: string; color: string };

export const CAT_COLOR: Record<Cat, string> = {
  seating: '#b98cff',
  dining: '#ffb02e',
  display: '#5b8cff',
  plant: '#3ee68c',
  decor: '#ff7ac8',
  storage: '#c9a46b',
  appliance: '#7fd6ff',
  access: '#ff8c28',
  pin: '#ffffff',
};

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const SCENE = scene;
export const SCENE_NAME = scene.name;
export const SIZE = { w: scene.cols * scene.cell, d: scene.rows * scene.cell };
export const EYE = scene.eye;
export const SPAWN = scene.spawn;
/** Scan coordinates are shifted so the nav grid starts at (0, 0). The mesh is shifted by the same amount. */
export const OFFSET = scene.offset as [number, number];
export const WALL_H = 3;
export const WALLS: Wall[] = [];
export const BLOCKS: Block[] = [];
export const ZONES: Zone[] = [{ name: scene.name, x1: 0, z1: 0, x2: SIZE.w, z2: SIZE.d, tint: '#161a23', color: '#5b8cff' }];

const SYN: Record<string, string[]> = {
  sofa: ['couch', 'settee', 'lounge'], chair: ['seat', 'stool'], armchair: ['seat', 'lounge', 'chair'], table: ['desk', 'dining'], 'coffee table': ['table'],
  tv: ['television', 'screen', 'monitor'], plant: ['greenery', 'potted plant'], flowers: ['plant', 'vase'], lamp: ['light'], chandelier: ['light', 'lamp'],
  painting: ['picture', 'art', 'frame'], mirror: ['glass'], cushion: ['pillow'], pillow: ['cushion'], rug: ['carpet', 'mat'], door: ['exit', 'entrance', 'way out'],
  stairs: ['staircase', 'steps', 'upstairs'], cabinet: ['cupboard', 'storage'], bookcase: ['shelf', 'books'], fireplace: ['hearth'], curtain: ['drapes', 'blinds'],
};
const count: Record<string, number> = {};
for (const p of scene.pois) count[p.label] = (count[p.label] ?? 0) + 1;
const seen: Record<string, number> = {};

export const POIS: Poi[] = scene.pois.map((p): Poi => {
  seen[p.label] = (seen[p.label] ?? 0) + 1;
  const key = p.label.toLowerCase();
  return {
    id: p.id,
    name: count[p.label] > 1 ? `${p.label} ${seen[p.label]}` : p.label,
    cat: p.cat as Cat,
    x: p.x,
    z: p.z,
    zone: scene.name,
    desc: `${p.label}, found in the walkthrough video (${p.support} views).`,
    tags: [key, ...(SYN[key] ?? [])],
  };
});

export let customPoi: Poi | null = null;

export function setCustomPoi(x: number, z: number, name = 'Dropped Pin') {
  customPoi = { id: 'custom', name, cat: 'pin', x, z, zone: zoneAt(x, z), desc: 'Custom destination.', tags: [] };
}

export const poiById = (id: string | null) =>
  id ? (id === 'custom' ? customPoi : POIS.find((p) => p.id === id) ?? null) : null;

export function zoneAt(x: number, z: number): string {
  return x >= 0 && z >= 0 && x < SIZE.w && z < SIZE.d ? scene.name : 'Outside';
}

export function searchPois(q: string): Poi[] {
  const t = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!t.length) return POIS;
  return POIS.map((p) => {
    const hay = [p.name, p.cat, p.zone, ...p.tags].join(' ').toLowerCase();
    const name = p.name.toLowerCase();
    let s = 0;
    for (const w of t) {
      if (name.startsWith(w)) s += 5;
      else if (name.includes(w)) s += 3;
      else if (hay.includes(w)) s += 1;
      else return { p, s: -1 };
    }
    return { p, s };
  })
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((r) => r.p);
}
