'use client';

import { ArrowUp, Flag } from 'lucide-react';
import { poiById } from '@/lib/venue';
import { useStore } from '@/lib/store';

export function RouteBanner() {
  const destId = useStore((s) => s.destId);
  const nav = useStore((s) => s.nav);
  const arrived = useStore((s) => s.arrived);
  const relaxed = useStore((s) => s.routeRelaxed);
  const unscanned = useStore((s) => s.unscannedM);
  const gap = useStore((s) => s.routeGap);
  const dest = poiById(destId);
  const arrivedPoi = poiById(arrived);

  if (arrivedPoi) {
    return (
      <div className="arrived" key={arrivedPoi.id}>
        <small>DESTINATION REACHED</small>
        <h1>{arrivedPoi.name}</h1>
      </div>
    );
  }
  if (!dest) return null;

  const a = nav?.angle ?? 0;
  let line = 'CALCULATING ROUTE';
  if (nav) {
    if (Math.abs(a) > 30) line = a > 0 ? 'TURN RIGHT' : 'TURN LEFT';
    else if (nav.next && nav.next !== 'straight') line = `CONTINUE ${Math.round(nav.toCorner)} M`;
    else line = 'HEAD STRAIGHT';
  }
  const then = nav?.next && nav.next !== 'straight' && Math.abs(a) <= 30 ? `THEN TURN ${nav.next.toUpperCase()}` : null;

  return (
    <div className="route panel">
      <div className="rt-arrow" style={{ transform: `rotate(${a}deg)` }}>
        <ArrowUp size={34} strokeWidth={3} />
      </div>
      <div className="rt-main">
        <small>
          <Flag size={11} /> {dest.name.toUpperCase()}
        </small>
        <b>{line}</b>
        {then && <em>{then}</em>}
      </div>
      <div className="rt-stats">
        <div>
          <b>{nav ? Math.round(nav.distance) : '–'}</b>
          <small>METERS</small>
        </div>
        <div>
          <b>{nav ? Math.max(1, Math.round(nav.eta)) : '–'}</b>
          <small>SECONDS</small>
        </div>
      </div>
      <div className="rt-acts">
        <button onClick={() => useStore.getState().startPreview()}>
          <kbd>P</kbd> PREVIEW
        </button>
        <button onClick={() => useStore.getState().cancelRoute()}>
          <kbd>X</kbd> CANCEL
        </button>
      </div>
      {relaxed && (
        <div style={{ gridColumn: '1 / -1', padding: '6px 12px', fontSize: 13, letterSpacing: '.06em', color: '#ffb02e', borderTop: '1px solid rgba(255,176,46,.35)' }}>
          {gap > 0.5 ? `⚠ NEAREST REACHABLE POINT · ${gap.toFixed(1)} M SHORT OF TARGET` : `⚠ CROSSES ${unscanned.toFixed(1)} M OF UNSCANNED FLOOR · ROUTE IS A GUESS`}
        </div>
      )}
      <div className="rt-bar">
        <i style={{ width: `${(nav?.progress ?? 0) * 100}%` }} />
      </div>
    </div>
  );
}
