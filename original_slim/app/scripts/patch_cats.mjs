import fs from 'node:fs';
const dir = new URL('../src/components/hud/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const rw = (f, fn) => { const p = dir + f; fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); };

fs.writeFileSync(dir + 'CatIcon.tsx', `'use client';

import { MapPin, Armchair, Utensils, Tv, Sprout, Flower2 } from 'lucide-react';
import type { Cat } from '@/lib/venue';

const map = {
  seating: Armchair,
  dining: Utensils,
  display: Tv,
  plant: Sprout,
  decor: Flower2,
  pin: MapPin,
};

export const catLabel: Record<Cat, string> = {
  seating: 'Seating',
  dining: 'Dining',
  display: 'Screens',
  plant: 'Plants',
  decor: 'Decor',
  pin: 'Custom',
};

export function CatIcon({ cat, size = 16 }: { cat: Cat; size?: number }) {
  const I = map[cat];
  return <I size={size} strokeWidth={2.2} />;
}
`);

rw('SearchOverlay.tsx', (s) => {
  const a = s.indexOf('const CHIPS');
  const b = s.indexOf('];', a) + 2;
  return s.slice(0, a) + `const CHIPS: { cat: Cat | null; label: string }[] = [
  { cat: null, label: 'All' },
  { cat: 'seating', label: 'Seating' },
  { cat: 'dining', label: 'Dining' },
  { cat: 'display', label: 'Screens' },
  { cat: 'plant', label: 'Plants' },
  { cat: 'decor', label: 'Decor' },
];` + s.slice(b);
});

rw('Extras.tsx', (s) => {
  s = s.replace(/const WHEEL: Cat\[\] = \[[^\]]*\];/, "const WHEEL: Cat[] = ['seating', 'dining', 'display', 'plant', 'decor'];\nconst N = WHEEL.length;\nconst STEP = 360 / N;");
  s = s.replace('const a0 = ((i * 45 - 22.5 - 90)', 'const a0 = ((i * STEP - STEP / 2 - 90)').replace('const a1 = ((i * 45 + 22.5 - 90)', 'const a1 = ((i * STEP + STEP / 2 - 90)');
  s = s.replace('const a = (i * 45 * Math.PI) / 180;', 'const a = (i * STEP * Math.PI) / 180;');
  s = s.replace('+ 360 + 22.5) % 360;\n    setHot(Math.floor(a / 45) % 8);', '+ 360 + STEP / 2) % 360;\n    setHot(Math.floor(a / STEP) % N);');
  s = s.replace("<span>{catLabel[c] === 'Service' ? 'Reception' : c === 'meeting' ? 'Meetings' : catLabel[c]}</span>", '<span>{catLabel[c]}</span>');
  s = s.replace('LEVEL 1 · 36 × 24 M · {POIS.length} PLACES · {ZONES.length} ZONES', 'SCANNED FROM VIDEO · {SIZE.w.toFixed(0)} × {SIZE.d.toFixed(0)} M · {POIS.length} PLACES');
  s = s.replace("import { POIS, Cat, ZONES, poiById } from '@/lib/venue';", "import { POIS, Cat, SIZE, poiById } from '@/lib/venue';");
  return s;
});
console.log('ok');
