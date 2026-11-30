import { describe, expect, it } from 'vitest';
import { NavGrid } from './grid';
import { findPath } from './astar';
import { POIIndex } from '../poi';

// 40 x 20 cells @ 0.1 m = 4 m x 2 m room, wall at i=20 with a 3-cell door at j=8..10
function twoRooms() {
  const g = NavGrid.empty(40, 20);
  for (let j = 0; j < 20; j++) if (j < 8 || j > 10) g.cells[g.idx(20, j)] = 1;
  return g;
}

describe('pathfinding', () => {
  it('routes through the doorway, not through the wall', () => {
    const g = twoRooms().inflate(0.1);
    const p = findPath(g, 0.5, 0.3, 3.5, 0.3)!;
    expect(p).not.toBeNull();
    // every segment must stay on free cells
    for (let k = 1; k < p.points.length; k++) {
      const [a, b] = [p.points[k - 1], p.points[k]];
      expect(g.lineOfSight(a[0], a[1], b[0], b[1])).toBe(true);
    }
    // must pass near the door (z ~ 0.9 m)
    expect(p.points.some(([x, z]) => Math.abs(x - 2.05) < 0.3 && Math.abs(z - 0.95) < 0.3)).toBe(true);
  });

  it('returns null when the door is sealed', () => {
    const g = twoRooms();
    for (let j = 8; j <= 10; j++) g.cells[g.idx(20, j)] = 1;
    expect(findPath(g.inflate(0.1), 0.5, 0.3, 3.5, 0.3)).toBeNull();
  });

  it('snaps a goal inside furniture to the nearest free cell', () => {
    const g = NavGrid.empty(40, 20);
    for (let j = 8; j < 12; j++) for (let i = 28; i < 32; i++) g.cells[g.idx(i, j)] = 1;
    const p = findPath(g, 0.5, 1.0, 3.0, 1.0)!; // goal is inside the box
    expect(p).not.toBeNull();
    const last = p.points[p.points.length - 1];
    const [ci, cj] = g.worldToCell(last[0], last[1]);
    expect(g.isFree(ci, cj)).toBe(true);
  });

  it('smooths an open-room path to a straight line', () => {
    const g = NavGrid.empty(40, 20);
    const p = findPath(g, 0.3, 0.3, 3.7, 1.7)!;
    expect(p.points.length).toBe(2);
  });
});

describe('POI index', () => {
  const idx = new POIIndex([
    { id: 'r1', label: 'Meeting Room 4', kind: 'room', position: [1, 1], bbox: [0, 0, 3, 3] },
    { id: 'o1', label: 'Sofa (3-seater)', kind: 'object', position: [2, 2], bbox: [1.5, 1.5, 2.5, 2.2], tags: ['seating'] },
    { id: 'o2', label: 'Restroom', kind: 'room', position: [8, 1], bbox: [7, 0, 9, 2] },
  ]);

  it('finds by label, synonym and tag', () => {
    expect(idx.search('meeting room')[0].id).toBe('r1');
    expect(idx.search('couch')[0].id).toBe('o1');
    expect(idx.search('toilet')[0].id).toBe('o2');
    expect(idx.search('somewhere to sit')[0].id).toBe('o1');
  });

  it('prefers the smallest POI under a point', () => {
    expect(idx.at(2, 2).map((p) => p.id)).toEqual(['o1', 'r1']);
  });
});

describe('predicted cells', () => {
  // 40 x 10 grid: left half observed free, a corridor of PREDICTED cells in the middle, right half observed free
  function withPredictedBridge() {
    const g = NavGrid.empty(40, 10);
    for (let j = 0; j < 10; j++) for (let i = 18; i < 22; i++) g.cells[g.idx(i, j)] = 3; // PREDICTED
    return g;
  }
  it('crosses predicted cells when allowed', () => {
    const g = withPredictedBridge();
    expect(findPath(g, 0.3, 0.5, 3.7, 0.5)).not.toBeNull();
  });
  it('refuses to cross predicted cells when disallowed', () => {
    const g = withPredictedBridge();
    g.allowPredicted = false;
    expect(findPath(g, 0.3, 0.5, 3.7, 0.5)).toBeNull();
  });
  it('prefers a longer path over verified floor to a short one over predicted floor', () => {
    const g = NavGrid.empty(40, 12);
    // short row j=2..3 is predicted in the middle; row j=9 stays observed
    for (let j = 0; j < 6; j++) for (let i = 10; i < 30; i++) g.cells[g.idx(i, j)] = 3;
    for (let i = 10; i < 30; i++) g.cells[g.idx(i, 6)] = 1; // wall between the two lanes
    const p = findPath(g, 0.3, 0.3, 3.7, 0.3)!;
    expect(p).not.toBeNull();
    // the path should dip into the observed lane (z > 0.7 m) instead of staying in predicted cells
    expect(p.points.some(([, z]) => z > 0.7)).toBe(true);
  });
  it('parses the comma state from navgrid json', () => {
    const g = NavGrid.fromJSON({ cell: 0.1, origin: [0, 0], size: [3, 1], rows: ['.,#'] });
    expect(g.cells[1]).toBe(3);
  });
});

describe('unscanned-space fallback', () => {
  // two observed pockets separated by an UNKNOWN strip
  function pockets() {
    const g = NavGrid.empty(40, 10);
    for (let j = 0; j < 10; j++) for (let i = 18; i < 22; i++) g.cells[g.idx(i, j)] = 2; // UNKNOWN
    return g;
  }
  it('strict planning cannot cross unknown space', () => {
    expect(findPath(pockets().inflate(0.1), 0.3, 0.5, 3.7, 0.5)).toBeNull();
  });
  it('fallback planning crosses it and the crossing is measurable', () => {
    const g = pockets();
    const relaxed = g.inflate(0.1, false);
    relaxed.allowUnknown = true;
    const p = findPath(relaxed, 0.3, 0.5, 3.7, 0.5)!;
    expect(p).not.toBeNull();
    let unk = 0;
    for (let k = 1; k < p.points.length; k++) unk += relaxed.unknownLength(p.points[k - 1][0], p.points[k - 1][1], p.points[k][0], p.points[k][1]);
    expect(unk).toBeGreaterThan(0.3); // about the 0.4 m strip
  });
  it('does not shortcut across unknown space when a verified detour exists', () => {
    const g = NavGrid.empty(40, 12);
    for (let j = 0; j < 6; j++) for (let i = 10; i < 30; i++) g.cells[g.idx(i, j)] = 2; // unknown lane
    for (let i = 10; i < 30; i++) g.cells[g.idx(i, 6)] = 1;
    const r = g.inflate(0.1, false);
    r.allowUnknown = true;
    const p = findPath(r, 0.3, 0.3, 3.7, 0.3)!;
    expect(p.points.some(([, z]) => z > 0.7)).toBe(true);
  });
});
