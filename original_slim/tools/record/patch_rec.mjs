import fs from 'node:fs';
let s = fs.readFileSync('record_ui.mjs', 'utf8');
const a = s.indexOf('// ---- semantic view');
const b = s.indexOf('// ---- map');
const mid = `// ---- semantic view
await cap('Press Z: every surface labelled by a segmentation model');
await S(() => window.__nm.store.getState().toggleSemantic()); await hold(3.6);
await S(() => window.__nm.store.getState().toggleSemantic()); await cap('');

// ---- open-vocabulary search: pick a label whose nearest result is a real walk away, so the route and caption are true
const route = () => S(() => { const s = window.__nm.store.getState(); return { dest: s.destId, relaxed: s.routeRelaxed, gap: s.routeGap, len: s.routeTotal }; });
let used = null;
for (const label of ['painting', 'lamp', 'fireplace', 'chandelier', 'mirror']) {
  await cap('Open vocabulary search: "' + label + '"');
  await type(label); await hold(1.5);
  await page.keyboard.press('Enter'); await step(3);
  const r = await route();
  console.log('try', label, JSON.stringify(r));
  if (r.dest && r.len > 5 && r.gap < 0.5) { used = label; break; }
  await S(() => window.__nm.store.getState().cancelRoute());
  await S(() => window.__nm.store.getState().set({ overlay: 'none' })); await step(2);
}
if (used) {
  await cap('Route to the nearest "' + used + '"'); await hold(2);
  await cap('Preview the route from above');
  await S(() => window.__nm.store.getState().startPreview()); await step(3);
  const pv = await S(() => !!window.__nm.store.getState().preview);
  console.log('preview started', pv);
  if (pv) await step(Math.round(9 * FPS * (QUICK ? 0.3 : 1)));
  await S(() => window.__nm.store.getState().set({ preview: null }));
  await hold(0.5);
}
await S(() => window.__nm.store.getState().cancelRoute());
await cap('');

// ---- honest route to a walled-in object (from the start position, where it is known to be sealed off)
await S(() => { const p = window.__nm.player; Object.assign(p, window.__p0, { turnTarget: null }); });
await step(2);
await S(() => window.__nm.store.getState().startRoute('tv-1')); await step(3);
const rt = await route();
console.log('tv route', JSON.stringify(rt));
await cap(rt.gap > 0.5 ? 'Sealed-off target: routes to the nearest reachable point and says so' : rt.relaxed ? 'Route crosses unscanned floor and is flagged' : 'Route to the TV');
await hold(4);
await S(() => window.__nm.store.getState().cancelRoute());

`;
s = s.slice(0, a) + mid + s.slice(b);
s = s.replace("await S(() => window.__nm.store.getState().set({ started: true, help: false, cinematic: true, cineStart: performance.now() }));", "await S(() => { const p = window.__nm.player; window.__p0 = { x: p.x, z: p.z, yaw: p.yaw, pitch: 0 }; });\nawait S(() => window.__nm.store.getState().set({ started: true, help: false, cinematic: true, cineStart: performance.now() }));");
fs.writeFileSync('record_ui.mjs', s);
