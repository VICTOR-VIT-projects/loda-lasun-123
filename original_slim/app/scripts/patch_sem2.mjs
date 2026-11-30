import fs from 'node:fs';
const root = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const rw = (f, fn) => { const p = root + f; const s = fs.readFileSync(p, 'utf8'); const o = fn(s); if (o === s) console.log('NO CHANGE', f); fs.writeFileSync(p, o); };
rw('lib/store.ts', (s) => s.replace('  muted: boolean;\n', '  muted: boolean;\n  semantic: boolean;\n').replace('  toggleMute: () => void;\n', '  toggleMute: () => void;\n  toggleSemantic: () => void;\n')
  .replace('  muted: savedMute,\n', '  muted: savedMute,\n  semantic: false,\n')
  .replace('  toggleMute: () => {', `  toggleSemantic: () => {
    const v = !get().semantic;
    sfx.chip();
    set({ semantic: v });
    get().push(v ? 'SEMANTIC VIEW · ON' : 'SEMANTIC VIEW · OFF');
  },
  toggleMute: () => {`));
rw('components/Controller.tsx', (s) => s.replace("      if (e.code === 'KeyV') {", "      if (e.code === 'KeyZ') {\n        s.toggleSemantic();\n        return;\n      }\n      if (e.code === 'KeyV') {"));
rw('components/hud/Hud.tsx', (s) => s.replace("import { LayoutGrid, Map as MapIcon, Search, Volume2, VolumeX } from 'lucide-react';", "import { Layers, LayoutGrid, Map as MapIcon, Search, Volume2, VolumeX } from 'lucide-react';\nimport { SemanticLegend } from './SemanticLegend';")
  .replace('      <div className="toggles">\n', '      <div className="toggles">\n        <button className="chip sq" title="Semantic view (Z)" onClick={() => useStore.getState().toggleSemantic()}>\n          <Layers size={16} />\n        </button>\n')
  .replace('      <Crosshair />\n', '      <Crosshair />\n      <SemanticLegend />\n'));
console.log('ok');
