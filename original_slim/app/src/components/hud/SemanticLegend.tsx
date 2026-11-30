'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { BASE, SCENE } from '@/lib/venue';

type Cls = { id: number; name: string; color: number[]; kind: string; verts: number };

/** Colour key for the semantic mesh view (toggle with Z). Lists the classes that cover most of the surface. */
export function SemanticLegend() {
  const on = useStore((s) => s.semantic);
  const [cls, setCls] = useState<Cls[]>([]);
  useEffect(() => {
    fetch(`${BASE}/scenes/${SCENE.scene}/classes.json`).then((r) => r.json()).then((j) => setCls(j.classes)).catch(() => {});
  }, []);
  if (!on || !cls.length) return null;
  const top = cls.slice().sort((a, b) => b.verts - a.verts).slice(0, 9);
  const total = cls.reduce((n, c) => n + c.verts, 0) || 1;
  return (
    <div className="panel" style={{ position: 'absolute', left: 24, top: 150, padding: '12px 14px', minWidth: 190, pointerEvents: 'none' }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>SEMANTIC SURFACE</div>
      {top.map((c) => (
        <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, lineHeight: '22px' }}>
          <i style={{ width: 12, height: 12, borderRadius: 3, background: `rgb(${c.color.join(',')})`, display: 'inline-block' }} />
          <span style={{ flex: 1, textTransform: 'uppercase', letterSpacing: '.04em' }}>{c.name}</span>
          <span className="muted">{Math.round((c.verts / total) * 100)}%</span>
        </div>
      ))}
    </div>
  );
}
