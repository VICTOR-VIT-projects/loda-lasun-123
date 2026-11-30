import { SCENE } from './venue';

/** Navigation grid baked from the scan (see scripts/gen_scene.py). Obstacle and never-scanned cells are not walkable. */
export const CELL = SCENE.cell;
export const COLS = SCENE.cols;
export const ROWS = SCENE.rows;
const PAD = 0.25;

const raw = new Uint8Array(COLS * ROWS); // 0 free/predicted, 1 obstacle, 2 unscanned
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const ch = SCENE.grid[r][c];
    raw[r * COLS + c] = ch === '#' ? 1 : ch === '?' ? 2 : 0;
  }
}

for (const b of (SCENE as { blocks?: number[][] }).blocks ?? []) {
  const c0 = Math.max(0, Math.floor(b[0] / CELL)), c1 = Math.min(COLS - 1, Math.floor(b[2] / CELL));
  const r0 = Math.max(0, Math.floor(b[1] / CELL)), r1 = Math.min(ROWS - 1, Math.floor(b[3] / CELL));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) raw[r * COLS + c] = 1;
}

export const blocked = new Uint8Array(COLS * ROWS);
/** Relaxed grid: only real obstacles block (inflated a little); never-scanned cells can be crossed, at a cost, and are flagged to the user. */
export const blockedLoose = new Uint8Array(COLS * ROWS);
export const unk = new Uint8Array(COLS * ROWS);
export const mode = { relaxed: false };
export const near = new Uint8Array(COLS * ROWS);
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
{
  const rad = Math.ceil(PAD / CELL);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!raw[r * COLS + c]) continue;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (dr * dr + dc * dc <= rad * rad && rr >= 0 && cc >= 0 && rr < ROWS && cc < COLS) blocked[rr * COLS + cc] = 1;
        }
      }
    }
  }
  const nr = Math.ceil(0.6 / CELL);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!blocked[r * COLS + c]) continue;
      for (let dr = -nr; dr <= nr; dr++) {
        for (let dc = -nr; dc <= nr; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < ROWS && cc < COLS) near[rr * COLS + cc] = 1;
        }
      }
    }
  }
}

let img: HTMLCanvasElement | null = null;
/** Top-down image of the grid (1 px per cell) for the minimap and map overlay. Obstacles bright, unscanned dark. */
export function gridImage(obstacle: string): HTMLCanvasElement {
  if (img) return img;
  const cv = document.createElement('canvas');
  cv.width = COLS;
  cv.height = ROWS;
  const g = cv.getContext('2d')!;
  const d = g.createImageData(COLS, ROWS);
  const hex = parseInt(obstacle.replace('#', ''), 16);
  for (let i = 0; i < COLS * ROWS; i++) {
    const o = i * 4;
    if (raw[i] === 1) {
      d.data[o] = (hex >> 16) & 255;
      d.data[o + 1] = (hex >> 8) & 255;
      d.data[o + 2] = hex & 255;
    } else if (raw[i] === 2) {
      d.data[o] = 12;
      d.data[o + 1] = 14;
      d.data[o + 2] = 20;
    } else {
      d.data[o] = 28;
      d.data[o + 1] = 38;
      d.data[o + 2] = 58;
    }
    d.data[o + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  img = cv;
  return cv;
}

export function isBlocked(x: number, z: number): boolean {
  const c = Math.floor(x / CELL);
  const r = Math.floor(z / CELL);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
  return (mode.relaxed ? blockedLoose : blocked)[r * COLS + c] === 1;
}

export function nearestFree(x: number, z: number): [number, number] {
  if (!isBlocked(x, z)) return [x, z];
  let best: [number, number] = [x, z];
  let bd = Infinity;
  const c0 = Math.floor(x / CELL);
  const r0 = Math.floor(z / CELL);
  for (let rad = 1; rad < 120; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        const c = c0 + dc;
        const r = r0 + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS || (mode.relaxed ? blockedLoose : blocked)[r * COLS + c]) continue;
        const px = (c + 0.5) * CELL;
        const pz = (r + 0.5) * CELL;
        const d = Math.hypot(px - x, pz - z);
        if (d < bd) {
          bd = d;
          best = [px, pz];
        }
      }
    }
    if (bd < Infinity) return best;
  }
  return best;
}

export function lineClear(x0: number, z0: number, x1: number, z1: number): boolean {
  const d = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(d / (CELL * 0.8)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (isBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
  }
  return true;
}
