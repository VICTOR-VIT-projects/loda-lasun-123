// One-off patch: replaces the procedural zones/blocks/walls drawing in the minimap and map overlay with the baked scan grid.
import fs from 'node:fs';
const dir = new URL('../src/components/hud/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
for (const f of ['Minimap.tsx', 'MapOverlay.tsx']) {
  let s = fs.readFileSync(dir + f, 'utf8');
  const a = s.indexOf('for (const z of ZONES) {');
  const endMark = 'ctx.stroke();';
  const b = s.indexOf(endMark, s.indexOf('for (const w of WALLS)')) + endMark.length;
  if (a < 0 || b < endMark.length) throw new Error('markers not found in ' + f);
  s = s.slice(0, a) + "ctx.imageSmoothingEnabled = false;\n      ctx.drawImage(gridImage('#5a6ca0'), 0, 0, SIZE.w, SIZE.d);" + s.slice(b);
  s = s.replace("import { themeNow, useStore } from '@/lib/store';", "import { themeNow, useStore } from '@/lib/store';\nimport { gridImage } from '@/lib/grid';");
  fs.writeFileSync(dir + f, s);
  console.log('patched', f);
}
