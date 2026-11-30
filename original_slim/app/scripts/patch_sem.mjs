import fs from 'node:fs';
const root = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const rw = (f, fn) => { const p = root + f; const s = fs.readFileSync(p, 'utf8'); const o = fn(s); if (o === s) console.log('NO CHANGE', f); fs.writeFileSync(p, o); };

// venue.ts: categories + instance-driven POIs
rw('lib/venue.ts', (s) => {
  s = s.replace("export type Cat = 'seating' | 'dining' | 'display' | 'plant' | 'decor' | 'pin';", "export type Cat = 'seating' | 'dining' | 'display' | 'plant' | 'decor' | 'storage' | 'appliance' | 'access' | 'pin';");
  s = s.replace("  decor: '#ff7ac8',\n", "  decor: '#ff7ac8',\n  storage: '#c9a46b',\n  appliance: '#7fd6ff',\n  access: '#ff8c28',\n");
  const a = s.indexOf('const KIND:'), b = s.indexOf('export let customPoi');
  s = s.slice(0, a) + `const SYN: Record<string, string[]> = {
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
    name: count[p.label] > 1 ? \`\${p.label} \${seen[p.label]}\` : p.label,
    cat: p.cat as Cat,
    x: p.x,
    z: p.z,
    zone: scene.name,
    desc: \`\${p.label}, found in the walkthrough video (\${p.support} views).\`,
    tags: [key, ...(SYN[key] ?? [])],
  };
});

` + s.slice(b);
  return s;
});

// grid.ts: footprints of detected furniture are obstacles
rw('lib/grid.ts', (s) => s.replace("export const blocked = new Uint8Array(COLS * ROWS);", `for (const b of (SCENE as { blocks?: number[][] }).blocks ?? []) {
  const c0 = Math.max(0, Math.floor(b[0] / CELL)), c1 = Math.min(COLS - 1, Math.floor(b[2] / CELL));
  const r0 = Math.max(0, Math.floor(b[1] / CELL)), r1 = Math.min(ROWS - 1, Math.floor(b[3] / CELL));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) raw[r * COLS + c] = 1;
}

export const blocked = new Uint8Array(COLS * ROWS);`));

rw('components/hud/CatIcon.tsx', (s) => s.replace("import { MapPin, Armchair, Utensils, Tv, Sprout, Flower2 }", "import { MapPin, Armchair, Utensils, Tv, Sprout, Flower2, Archive, Refrigerator, DoorOpen }")
  .replace("  decor: Flower2,\n", "  decor: Flower2,\n  storage: Archive,\n  appliance: Refrigerator,\n  access: DoorOpen,\n")
  .replace("  decor: 'Decor',\n", "  decor: 'Decor',\n  storage: 'Storage',\n  appliance: 'Appliances',\n  access: 'Doors & stairs',\n"));

rw('components/hud/SearchOverlay.tsx', (s) => s.replace("  { cat: 'decor', label: 'Decor' },\n", "  { cat: 'decor', label: 'Decor' },\n  { cat: 'storage', label: 'Storage' },\n  { cat: 'access', label: 'Doors' },\n"));

rw('components/hud/Extras.tsx', (s) => s.replace("const WHEEL: Cat[] = ['seating', 'dining', 'display', 'plant', 'decor'];", "const WHEEL: Cat[] = ['seating', 'dining', 'display', 'plant', 'decor', 'storage', 'access', 'appliance'];"));
console.log('ok');
