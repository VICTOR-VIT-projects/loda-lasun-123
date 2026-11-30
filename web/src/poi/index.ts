import RBush from 'rbush';

export interface POI {
  id: string;
  label: string;
  /** room | zone | object */
  kind: 'room' | 'zone' | 'object';
  /** floor-plane position in metres [x, z] */
  position: [number, number];
  /** axis-aligned footprint [minX, minZ, maxX, maxZ]; defaults to a small box around position */
  bbox?: [number, number, number, number];
  tags?: string[];
  /** where a visitor should stand to "arrive" (defaults to position, snapped to free floor) */
  entry?: [number, number];
}

interface Item { minX: number; minY: number; maxX: number; maxY: number; poi: POI }

const RAW_SYNONYMS: Record<string, string[]> = {
  sofa: ['couch', 'settee', 'seating', 'sit'],
  chair: ['seat', 'seating', 'sit', 'stool'],
  table: ['desk'],
  desk: ['table', 'workstation'],
  toilet: ['restroom', 'washroom', 'bathroom', 'wc', 'loo'],
  restroom: ['toilet', 'washroom', 'bathroom'],
  exit: ['door', 'way out', 'egress'],
  door: ['exit', 'entrance'],
  meeting: ['conference', 'boardroom'],
  reception: ['front desk', 'help desk', 'entrance'],
  kitchen: ['pantry', 'cafeteria'],
};

// make the table symmetric: sofa->couch implies couch->sofa, and words sharing a head are related
const SYNONYMS: Record<string, string[]> = (() => {
  const m: Record<string, Set<string>> = {};
  const add = (a: string, b: string) => { (m[a] ??= new Set()).add(b); };
  for (const [k, v] of Object.entries(RAW_SYNONYMS)) for (const w of v) { add(k, w); add(w, k); for (const o of v) if (o !== w) add(w, o); }
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]]));
})();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

function tokens(s: string) {
  return norm(s).split(' ').filter(Boolean).map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t));
}

export class POIIndex {
  private tree = new RBush<Item>();
  private pois: POI[] = [];

  constructor(pois: POI[] = []) {
    this.load(pois);
  }

  load(pois: POI[]) {
    this.pois = pois;
    this.tree.clear();
    this.tree.load(
      pois.map((p) => {
        const [a, b, c, d] = p.bbox ?? [p.position[0] - 0.2, p.position[1] - 0.2, p.position[0] + 0.2, p.position[1] + 0.2];
        return { minX: a, minY: b, maxX: c, maxY: d, poi: p };
      }),
    );
  }

  all() {
    return this.pois;
  }

  get(id: string) {
    return this.pois.find((p) => p.id === id);
  }

  /** POIs whose footprint contains the point, smallest first (so an object beats the room around it). */
  at(x: number, z: number): POI[] {
    return this.tree
      .search({ minX: x, minY: z, maxX: x, maxY: z })
      .map((i) => i.poi)
      .sort((a, b) => area(a) - area(b));
  }

  /** POIs within `r` metres of a point, nearest first. */
  near(x: number, z: number, r: number): POI[] {
    return this.tree
      .search({ minX: x - r, minY: z - r, maxX: x + r, maxY: z + r })
      .map((i) => i.poi)
      .map((p) => ({ p, d: Math.hypot(p.position[0] - x, p.position[1] - z) }))
      .filter((e) => e.d <= r)
      .sort((a, b) => a.d - b.d)
      .map((e) => e.p);
  }

  /**
   * Ranked text search. Exact label > token match > synonym match > tag match.
   * If `from` is given, ties are broken by walking-distance proxy (straight-line).
   */
  search(query: string, from?: [number, number], limit = 8): POI[] {
    const q = tokens(query);
    if (!q.length) return [];
    const scored: { p: POI; s: number; d: number }[] = [];
    for (const p of this.pois) {
      const label = norm(p.label);
      const lt = tokens(p.label);
      const tagt = (p.tags ?? []).flatMap(tokens);
      let s = 0;
      if (label === norm(query)) s += 100;
      else if (label.includes(norm(query))) s += 60;
      for (const t of q) {
        if (lt.includes(t)) s += 20;
        else if (lt.some((x) => x.startsWith(t) && t.length >= 2)) s += 12;
        else if ((SYNONYMS[t] ?? []).some((syn) => tokens(syn).every((w) => lt.includes(w)))) s += 9;
        if (tagt.includes(t)) s += 7;
        else if ((SYNONYMS[t] ?? []).some((syn) => tagt.includes(norm(syn)))) s += 4;
      }
      if (s > 0) {
        const d = from ? Math.hypot(p.position[0] - from[0], p.position[1] - from[1]) : 0;
        scored.push({ p, s, d });
      }
    }
    scored.sort((a, b) => b.s - a.s || a.d - b.d);
    return scored.slice(0, limit).map((e) => e.p);
  }
}

function area(p: POI) {
  const b = p.bbox ?? [0, 0, 0.4, 0.4];
  return (b[2] - b[0]) * (b[3] - b[1]);
}
