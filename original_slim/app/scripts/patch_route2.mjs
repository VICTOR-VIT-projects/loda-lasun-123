import fs from 'node:fs';
const p = new URL('../src/lib/pathfind.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let s = fs.readFileSync(p, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, b); };
rep('export const routeInfo = { relaxed: false, unscanned: 0 };', 'export const routeInfo = { relaxed: false, unscanned: 0, approx: false, gap: 0 };');
rep(`  mode.relaxed = prev;
  routeInfo.relaxed = false;
  routeInfo.unscanned = 0;
  return null;`, `  // goal is walled in even when unscanned floor is allowed: go to the closest point we can actually reach
  mode.relaxed = true;
  const q = plan(sx, sz, gx, gz, true);
  mode.relaxed = prev;
  routeInfo.relaxed = !!q;
  routeInfo.approx = !!q;
  routeInfo.unscanned = q ? unscannedLength(q) : 0;
  routeInfo.gap = q ? Math.hypot(q[q.length - 1][0] - gx, q[q.length - 1][1] - gz) : 0;
  return q;`);
rep(`      routeInfo.relaxed = relaxed;
      routeInfo.unscanned`, `      routeInfo.relaxed = relaxed;
      routeInfo.approx = false;
      routeInfo.gap = 0;
      routeInfo.unscanned`);
rep('function plan(sx: number, sz: number, gx: number, gz: number): Pt[] | null {', 'function plan(sx: number, sz: number, gx: number, gz: number, approx = false): Pt[] | null {');
rep('  const g = Math.floor(fgz / CELL) * COLS + Math.floor(fgx / CELL);', '  let g = Math.floor(fgz / CELL) * COLS + Math.floor(fgx / CELL);');
rep('  if (!found) return null;', `  if (!found) {
    if (!approx) return null;
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < N; i++) {
      if (!closed[i]) continue;
      const d = Math.hypot(((i % COLS) + 0.5) * CELL - gx, (((i / COLS) | 0) + 0.5) * CELL - gz);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0 || best === s) return null;
    g = best;
  }`);
rep('  cells[cells.length - 1] = [fgx, fgz];', '  if (found) cells[cells.length - 1] = [fgx, fgz];');
fs.writeFileSync(p, s);

const b = new URL('../src/components/hud/RouteBanner.tsx', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let t = fs.readFileSync(b, 'utf8');
t = t.replace("⚠ CROSSES {unscanned.toFixed(1)} M OF UNSCANNED FLOOR · ROUTE IS A GUESS", "{gap > 0.5 ? `⚠ NEAREST REACHABLE POINT · ${gap.toFixed(1)} M SHORT OF TARGET` : `⚠ CROSSES ${unscanned.toFixed(1)} M OF UNSCANNED FLOOR · ROUTE IS A GUESS`}");
t = t.replace("  const unscanned = useStore((s) => s.unscannedM);", "  const unscanned = useStore((s) => s.unscannedM);\n  const gap = useStore((s) => s.routeGap);");
fs.writeFileSync(b, t);
const st = new URL('../src/lib/store.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let u = fs.readFileSync(st, 'utf8');
u = u.replace('  unscannedM: number;\n', '  unscannedM: number;\n  routeGap: number;\n').replace('  unscannedM: 0,\n  flash: 0,', '  unscannedM: 0,\n  routeGap: 0,\n  flash: 0,')
  .replace('      unscannedM: unscanned,\n', '      unscannedM: unscanned,\n      routeGap: p ? routeInfo.gap : 0,\n')
  .replace("else if (relaxed) get().push(`CROSSES", "else if (routeInfo.approx && routeInfo.gap > 0.5) get().push(`NEAREST REACHABLE POINT · ${routeInfo.gap.toFixed(1)} M SHORT`);\n    else if (relaxed) get().push(`CROSSES");
fs.writeFileSync(st, u);
console.log('ok');
