import { create } from 'zustand';
import { poiById, setCustomPoi } from './venue';
import type { Cat } from './venue';
import { findPath, pathLength, routeInfo, Pt } from './pathfind';
import { player, yawToward } from './player';
import { isBlocked, lineClear, mode, nearestFree } from './grid';
import { THEMES, THEME_ORDER, ThemeName, applyThemeCss } from './theme';
import { setMuted, sfx } from './sound';

export type Nav = {
  distance: number;
  eta: number;
  toCorner: number;
  angle: number;
  next: 'left' | 'right' | 'straight' | null;
  progress: number;
};

type Overlay = 'none' | 'search' | 'map' | 'wheel';

export type Feed = { id: number; text: string };
let feedId = 0;

const ls = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

type State = {
  started: boolean;
  locked: boolean;
  overlay: Overlay;
  selectedId: string | null;
  destId: string | null;
  aimedId: string | null;
  path: Pt[];
  nav: Nav | null;
  routeTotal: number;
  arrived: string | null;
  routeRelaxed: boolean;
  unscannedM: number;
  routeGap: number;
  flash: number;
  zone: string;
  help: boolean;
  query: string;
  catFilter: Cat | null;
  cinematic: boolean;
  cineStart: number;
  preview: { start: number; path: Pt[] } | null;
  pingAt: number;
  theme: ThemeName;
  muted: boolean;
  semantic: boolean;
  feed: Feed[];
  push: (text: string) => void;
  set: (p: Partial<State>) => void;
  select: (id: string | null) => void;
  startRoute: (id: string) => void;
  routeToPoint: (x: number, z: number, name?: string) => void;
  cancelRoute: () => void;
  teleport: (id: string) => void;
  startPreview: () => void;
  cycleTheme: () => void;
  toggleMute: () => void;
  toggleSemantic: () => void;
};

const savedTheme = (ls('nm-theme') as ThemeName) in THEMES ? (ls('nm-theme') as ThemeName) : 'cobalt';
const savedMute = ls('nm-muted') === '1';
if (typeof document !== 'undefined') applyThemeCss(THEMES[savedTheme]);
setMuted(savedMute);

/** Back to strict collision; if the player is standing on never-scanned floor, move them to the nearest scanned spot. */
export function leaveRelaxed() {
  mode.relaxed = false;
  if (isBlocked(player.x, player.z)) {
    const [x, z] = nearestFree(player.x, player.z);
    player.x = x;
    player.z = z;
  }
}

export const useStore = create<State>((set, get) => ({
  started: false,
  locked: false,
  overlay: 'none',
  selectedId: null,
  destId: null,
  aimedId: null,
  path: [],
  nav: null,
  routeTotal: 0,
  arrived: null,
  routeRelaxed: false,
  unscannedM: 0,
  routeGap: 0,
  flash: 0,
  zone: '',
  help: true,
  query: '',
  catFilter: null,
  cinematic: false,
  cineStart: 0,
  preview: null,
  pingAt: 0,
  theme: savedTheme,
  muted: savedMute,
  semantic: false,
  feed: [],
  push: (text) => {
    const id = ++feedId;
    set((s) => ({ feed: [...s.feed.slice(-3), { id, text }] }));
    setTimeout(() => set((s) => ({ feed: s.feed.filter((f) => f.id !== id) })), 3800);
  },
  set: (p) => set(p),
  select: (id) => {
    if (id) sfx.select();
    set({ selectedId: id });
  },
  startRoute: (id) => {
    const poi = poiById(id);
    if (!poi) return;
    const p = findPath(player.x, player.z, poi.x, poi.z);
    const relaxed = !!p && routeInfo.relaxed;
    const unscanned = routeInfo.unscanned;
    mode.relaxed = relaxed;
    if (p && p.length > 1) player.turnTarget = yawToward(p[1][0] - player.x, p[1][1] - player.z);
    set({
      destId: id,
      selectedId: null,
      path: p ?? [],
      routeTotal: p ? pathLength(p) : 0,
      arrived: null,
      nav: null,
      routeRelaxed: relaxed,
      unscannedM: unscanned,
      routeGap: p ? routeInfo.gap : 0,
      pingAt: performance.now(),
    });
    sfx.route();
    get().push(`ROUTE SET · ${poi.name.toUpperCase()}`);
    if (!p) get().push('NO ROUTE · BLOCKED BY OBSTACLES');
    else if (routeInfo.approx && routeInfo.gap > 0.5) get().push(`NEAREST REACHABLE POINT · ${routeInfo.gap.toFixed(1)} M SHORT`);
    else if (relaxed) get().push(`CROSSES ${unscanned.toFixed(1)} M OF UNSCANNED FLOOR`);
  },
  routeToPoint: (x, z, name) => {
    setCustomPoi(x, z, name);
    get().startRoute('custom');
  },
  cancelRoute: () => {
    if (get().destId) {
      sfx.cancel();
      get().push('ROUTE CANCELLED');
    }
    leaveRelaxed();
    set({ destId: null, path: [], nav: null, routeTotal: 0, preview: null, routeRelaxed: false, unscannedM: 0 });
  },
  teleport: (id) => {
    const poi = poiById(id);
    if (!poi) return;
    const dx = player.x - poi.x;
    const dz = player.z - poi.z;
    const d = Math.hypot(dx, dz) || 1;
    let tx = poi.x;
    let tz = poi.z;
    const bx = poi.x + (dx / d) * 2.2;
    const bz = poi.z + (dz / d) * 2.2;
    const [fx, fz] = nearestFree(bx, bz);
    if (Math.hypot(fx - bx, fz - bz) < 0.3 && lineClear(fx, fz, poi.x, poi.z)) {
      tx = fx;
      tz = fz;
    }
    player.x = tx;
    player.z = tz;
    player.turnTarget = null;
    if (Math.hypot(poi.x - tx, poi.z - tz) > 0.5) {
      player.yaw = yawToward(poi.x - tx, poi.z - tz);
      player.pitch = 0;
    }
    const s = get();
    sfx.teleport();
    set({ flash: s.flash + 1, selectedId: null, arrived: null });
    get().push(`TELEPORTED · ${poi.name.toUpperCase()}`);
    if (s.destId) get().startRoute(s.destId);
  },
  startPreview: () => {
    const s = get();
    if (!s.destId || s.path.length < 2 || s.cinematic || s.preview) return;
    sfx.preview();
    set({ preview: { start: performance.now(), path: s.path.map((p) => [...p] as Pt) }, overlay: 'none' });
  },
  cycleTheme: () => {
    const i = THEME_ORDER.indexOf(get().theme);
    const next = THEME_ORDER[(i + 1) % THEME_ORDER.length];
    applyThemeCss(THEMES[next]);
    lsSet('nm-theme', next);
    sfx.chip();
    set({ theme: next });
    get().push(`STYLE · ${THEMES[next].label}`);
  },
  toggleSemantic: () => {
    const v = !get().semantic;
    sfx.chip();
    set({ semantic: v });
    get().push(v ? 'SEMANTIC VIEW · ON' : 'SEMANTIC VIEW · OFF');
  },
  toggleMute: () => {
    const m = !get().muted;
    setMuted(m);
    lsSet('nm-muted', m ? '1' : '0');
    set({ muted: m });
    get().push(m ? 'SOUND OFF' : 'SOUND ON');
  },
}));

export const useTheme = () => THEMES[useStore((s) => s.theme)];
export const themeNow = () => THEMES[useStore.getState().theme];
