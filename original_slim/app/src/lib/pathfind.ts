import { CELL, COLS, ROWS, blocked, blockedLoose, lineClear, mode, near, nearestFree, unk } from './grid';

export type Pt = [number, number];

const DIRS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

class Heap {
  f: number[] = [];
  v: number[] = [];
  get size() {
    return this.v.length;
  }
  push(f: number, v: number) {
    let i = this.v.length;
    this.f.push(f);
    this.v.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p] <= this.f[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.v[0];
    const lf = this.f.pop()!;
    const lv = this.v.pop()!;
    if (this.v.length) {
      this.f[0] = lf;
      this.v[0] = lv;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.v.length && this.f[l] < this.f[m]) m = l;
        if (r < this.v.length && this.f[r] < this.f[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  swap(a: number, b: number) {
    [this.f[a], this.f[b]] = [this.f[b], this.f[a]];
    [this.v[a], this.v[b]] = [this.v[b], this.v[a]];
  }
}

/** Info about the most recent findPath call: whether it had to cross never-scanned floor, and how many metres of it. */
export const routeInfo = { relaxed: false, unscanned: 0, approx: false, gap: 0 };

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
      routeInfo.approx = false;
      routeInfo.gap = 0;
      routeInfo.unscanned = relaxed ? unscannedLength(p) : 0;
      return p;
    }
  }
  // goal is walled in even when unscanned floor is allowed: go to the closest point we can actually reach
  mode.relaxed = true;
  const q = plan(sx, sz, gx, gz, true);
  mode.relaxed = prev;
  routeInfo.relaxed = !!q;
  routeInfo.approx = !!q;
  routeInfo.unscanned = q ? unscannedLength(q) : 0;
  routeInfo.gap = q ? Math.hypot(q[q.length - 1][0] - gx, q[q.length - 1][1] - gz) : 0;
  return q;
}

function plan(sx: number, sz: number, gx: number, gz: number, approx = false): Pt[] | null {
  const B = mode.relaxed ? blockedLoose : blocked;
  const [fsx, fsz] = nearestFree(sx, sz);
  const [fgx, fgz] = nearestFree(gx, gz);
  const s = Math.floor(fsz / CELL) * COLS + Math.floor(fsx / CELL);
  let g = Math.floor(fgz / CELL) * COLS + Math.floor(fgx / CELL);
  const N = COLS * ROWS;
  const gs = new Float32Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const gc = g % COLS;
  const gr = (g / COLS) | 0;
  const h = (i: number) => {
    const dx = Math.abs((i % COLS) - gc);
    const dz = Math.abs(((i / COLS) | 0) - gr);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const open = new Heap();
  gs[s] = 0;
  open.push(h(s), s);
  let found = false;
  while (open.size) {
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === g) {
      found = true;
      break;
    }
    const cc = cur % COLS;
    const cr = (cur / COLS) | 0;
    for (const [dc, dr, cost] of DIRS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (B[ni] || closed[ni]) continue;
      if (dc !== 0 && dr !== 0 && (B[cr * COLS + nc] || B[nr * COLS + cc])) continue;
      const ng = gs[cur] + cost * (near[ni] ? 1.8 : 1) * (mode.relaxed && unk[ni] ? 4 : 1);
      if (ng < gs[ni]) {
        gs[ni] = ng;
        parent[ni] = cur;
        open.push(ng + h(ni), ni);
      }
    }
  }
  if (!found) {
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
  }
  const cells: Pt[] = [];
  for (let i = g; i !== -1; i = parent[i]) {
    cells.push([((i % COLS) + 0.5) * CELL, (((i / COLS) | 0) + 0.5) * CELL]);
  }
  cells.reverse();
  cells[0] = [fsx, fsz];
  if (found) cells[cells.length - 1] = [fgx, fgz];
  const out: Pt[] = [cells[0]];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !lineClear(cells[i][0], cells[i][1], cells[j][0], cells[j][1])) j--;
    out.push(cells[j]);
    i = j;
  }
  return out;
}

export function pathLength(p: Pt[]): number {
  let d = 0;
  for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return d;
}
