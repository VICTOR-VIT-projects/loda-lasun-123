import fs from 'node:fs';
const root = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const rw = (f, fn) => { const p = root + f; const s = fs.readFileSync(p, 'utf8'); const o = fn(s); if (o === s) console.log('NO CHANGE', f); fs.writeFileSync(p, o); };

rw('lib/grid.ts', (s) => {
  s = s.replace("export const blocked = new Uint8Array(COLS * ROWS);", `export const blocked = new Uint8Array(COLS * ROWS);
/** Relaxed grid: only real obstacles block (inflated a little); never-scanned cells can be crossed, at a cost, and are flagged to the user. */
export const blockedLoose = new Uint8Array(COLS * ROWS);
export const unk = new Uint8Array(COLS * ROWS);
export const mode = { relaxed: false };`);
  s = s.replace("export const near = new Uint8Array(COLS * ROWS);\n{", `export const near = new Uint8Array(COLS * ROWS);
{
  const rl = Math.ceil(0.15 / CELL);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      unk[r * COLS + c] = raw[r * COLS + c] === 2 ? 1 : 0;
      if (raw[r * COLS + c] !== 1) continue;
      for (let dr = -rl; dr <= rl; dr++) {
        for (let dc = -rl; dc <= rl; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (dr * dr + dc * dc <= rl * rl && rr >= 0 && cc >= 0 && rr < ROWS && cc < COLS) blockedLoose[rr * COLS + cc] = 1;
        }
      }
    }
  }
}
{`);
  s = s.replace("  return blocked[r * COLS + c] === 1;\n}", "  return (mode.relaxed ? blockedLoose : blocked)[r * COLS + c] === 1;\n}");
  s = s.replace("if (c < 0 || r < 0 || c >= COLS || r >= ROWS || blocked[r * COLS + c]) continue;", "if (c < 0 || r < 0 || c >= COLS || r >= ROWS || (mode.relaxed ? blockedLoose : blocked)[r * COLS + c]) continue;");
  return s;
});

rw('lib/pathfind.ts', (s) => {
  s = s.replace("import { CELL, COLS, ROWS, blocked, lineClear, near, nearestFree } from './grid';", "import { CELL, COLS, ROWS, blocked, blockedLoose, lineClear, mode, near, nearestFree, unk } from './grid';");
  s = s.replace("export function findPath(sx: number, sz: number, gx: number, gz: number): Pt[] | null {", `/** Info about the most recent findPath call: whether it had to cross never-scanned floor, and how many metres of it. */
export const routeInfo = { relaxed: false, unscanned: 0 };

function unscannedLength(p: Pt[]): number {
  let m = 0;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    const n = Math.max(1, Math.ceil(d / (CELL * 0.5)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const c = Math.floor((p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t) / CELL);
      const r = Math.floor((p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t) / CELL);
      if (c >= 0 && r >= 0 && c < COLS && r < ROWS && unk[r * COLS + c]) m += d / n;
    }
  }
  return m;
}

/** Strict plan over scanned floor first; if the goal is sealed off, retry crossing unscanned floor (flagged in routeInfo). */
export function findPath(sx: number, sz: number, gx: number, gz: number): Pt[] | null {
  const prev = mode.relaxed;
  for (const relaxed of [false, true]) {
    mode.relaxed = relaxed;
    const p = plan(sx, sz, gx, gz);
    if (p) {
      mode.relaxed = prev;
      routeInfo.relaxed = relaxed;
      routeInfo.unscanned = relaxed ? unscannedLength(p) : 0;
      return p;
    }
  }
  mode.relaxed = prev;
  routeInfo.relaxed = false;
  routeInfo.unscanned = 0;
  return null;
}

function plan(sx: number, sz: number, gx: number, gz: number): Pt[] | null {
  const B = mode.relaxed ? blockedLoose : blocked;`);
  s = s.replace("if (blocked[ni] || closed[ni]) continue;", "if (B[ni] || closed[ni]) continue;");
  s = s.replace("(blocked[cr * COLS + nc] || blocked[nr * COLS + cc])", "(B[cr * COLS + nc] || B[nr * COLS + cc])");
  s = s.replace("const ng = gs[cur] + cost * (near[ni] ? 1.8 : 1);", "const ng = gs[cur] + cost * (near[ni] ? 1.8 : 1) * (mode.relaxed && unk[ni] ? 4 : 1);");
  return s;
});

rw('lib/store.ts', (s) => {
  s = s.replace("import { findPath, pathLength, Pt } from './pathfind';", "import { findPath, pathLength, routeInfo, Pt } from './pathfind';");
  s = s.replace("import { lineClear, nearestFree } from './grid';", "import { isBlocked, lineClear, mode, nearestFree } from './grid';");
  s = s.replace("  arrived: string | null;\n", "  arrived: string | null;\n  routeRelaxed: boolean;\n  unscannedM: number;\n");
  s = s.replace("  arrived: null,\n  flash: 0,", "  arrived: null,\n  routeRelaxed: false,\n  unscannedM: 0,\n  flash: 0,");
  s = s.replace("    const p = findPath(player.x, player.z, poi.x, poi.z);\n    if (p && p.length > 1) player.turnTarget", "    const p = findPath(player.x, player.z, poi.x, poi.z);\n    const relaxed = !!p && routeInfo.relaxed;\n    const unscanned = routeInfo.unscanned;\n    mode.relaxed = relaxed;\n    if (p && p.length > 1) player.turnTarget");
  s = s.replace("      arrived: null,\n      nav: null,\n      pingAt: performance.now(),\n    });\n    sfx.route();\n    get().push(`ROUTE SET · ${poi.name.toUpperCase()}`);", "      arrived: null,\n      nav: null,\n      routeRelaxed: relaxed,\n      unscannedM: unscanned,\n      pingAt: performance.now(),\n    });\n    sfx.route();\n    get().push(`ROUTE SET · ${poi.name.toUpperCase()}`);\n    if (!p) get().push('NO ROUTE · BLOCKED BY OBSTACLES');\n    else if (relaxed) get().push(`CROSSES ${unscanned.toFixed(1)} M OF UNSCANNED FLOOR`);");
  s = s.replace("    set({ destId: null, path: [], nav: null, routeTotal: 0, preview: null });", "    leaveRelaxed();\n    set({ destId: null, path: [], nav: null, routeTotal: 0, preview: null, routeRelaxed: false, unscannedM: 0 });");
  s = s.replace("export const useStore = create<State>", `/** Back to strict collision; if the player is standing on never-scanned floor, move them to the nearest scanned spot. */
export function leaveRelaxed() {
  mode.relaxed = false;
  if (isBlocked(player.x, player.z)) {
    const [x, z] = nearestFree(player.x, player.z);
    player.x = x;
    player.z = z;
  }
}

export const useStore = create<State>`);
  return s;
});

rw('components/Controller.tsx', (s) => {
  s = s.replace("import { findPath, pathLength } from '@/lib/pathfind';", "import { findPath, pathLength, routeInfo } from '@/lib/pathfind';\nimport { leaveRelaxed } from '@/lib/store';\nimport { mode } from '@/lib/grid';");
  s = s.replace("      const p = findPath(player.x, player.z, poi.x, poi.z);\n      if (!p) {", "      const p = findPath(player.x, player.z, poi.x, poi.z);\n      if (p) {\n        mode.relaxed = routeInfo.relaxed;\n        if (s.routeRelaxed !== routeInfo.relaxed) s.set({ routeRelaxed: routeInfo.relaxed, unscannedM: routeInfo.unscanned });\n      }\n      if (!p) {");
  s = s.replace("        s.set({ destId: null, path: [], nav: null, routeTotal: 0, arrived: poi.id });", "        leaveRelaxed();\n        s.set({ destId: null, path: [], nav: null, routeTotal: 0, arrived: poi.id, routeRelaxed: false, unscannedM: 0 });");
  return s;
});

rw('components/hud/RouteBanner.tsx', (s) => s.replace("  const dest = poiById(destId);", "  const relaxed = useStore((s) => s.routeRelaxed);\n  const unscanned = useStore((s) => s.unscannedM);\n  const dest = poiById(destId);")
  .replace('      <div className="rt-bar">', "      {relaxed && (\n        <div style={{ gridColumn: '1 / -1', padding: '6px 12px', fontSize: 13, letterSpacing: '.06em', color: '#ffb02e', borderTop: '1px solid rgba(255,176,46,.35)' }}>\n          ⚠ CROSSES {unscanned.toFixed(1)} M OF UNSCANNED FLOOR · ROUTE IS A GUESS\n        </div>\n      )}\n      <div className=\"rt-bar\">"));
console.log('ok');
