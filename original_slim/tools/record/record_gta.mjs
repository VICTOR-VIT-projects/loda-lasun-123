// GTA-style semantic segmentation segment: real app (dev :3100), semantic colours on, GTA HUD overlays. 1920x1080 @ 30 fps, fake clock.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = process.argv[2] ?? 'gta';
const QUICK = process.argv[3] === 'quick';
const PLACES = process.argv[4] ?? '76', PCT = process.argv[5] ?? '93';
const FPS = 30;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.evaluateOnNewDocument(() => {
  let cbs = [], t = 0;
  window.requestAnimationFrame = (cb) => (cbs.push(cb), cbs.length);
  window.cancelAnimationFrame = () => {};
  performance.now = () => t;
  window.__tick = (ms) => { t += ms; const c = cbs; cbs = []; c.forEach((f) => f(t)); };
});
await page.goto('http://localhost:3100/', { waitUntil: 'load' });
await page.waitForFunction('window.__meshReady === true', { timeout: 180000, polling: 300 });

await page.evaluate(() => {
  const css = document.createElement('style');
  css.textContent = `
  .brand,.top-right,.toggles,.controls,.help-hint,.scan,.speedlines,.telemetry,.zone,.crosshair,.cine-title,.cine-skip{display:none !important}
  .vignette{opacity:.55}
  .minimap{filter:saturate(1.2) drop-shadow(0 0 0 #000)} .minimap, .mm-ring{border-color:#fff !important}
  .g{font-family:Impact,'Arial Black',sans-serif;position:fixed;z-index:9999;color:#fff;-webkit-text-stroke:0;text-shadow:3px 3px 0 #000,-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,0 3px 0 #000}
  #g-money{right:56px;top:34px;font-size:64px;color:#7dc36a;letter-spacing:.04em}
  #g-stars{right:56px;top:112px;font-size:46px;color:#ffd23a;letter-spacing:.1em}
  #g-stars i{color:#ffd23a} #g-stars u{text-decoration:none;color:rgba(255,255,255,.35)}
  #g-time{right:56px;top:176px;font-size:26px;color:#e8e8e8;letter-spacing:.12em}
  #g-sub{left:50%;bottom:58px;transform:translateX(-50%);font-size:40px;font-family:'Arial Black',sans-serif;letter-spacing:.01em;display:none;white-space:nowrap;text-align:center}
  #g-sub b{color:#f0c040;font-weight:900}
  #g-name{left:50%;bottom:130px;transform:translateX(-50%);font-size:92px;color:#fff;font-style:italic;display:none;letter-spacing:.03em}
  #g-card{position:fixed;inset:0;z-index:10000;display:none;flex-direction:column;align-items:center;justify-content:center;background:#000}
  #g-card .t1{font:italic 190px Impact,sans-serif;background:linear-gradient(#ffe27a,#f08a1e);-webkit-background-clip:text;color:transparent;filter:drop-shadow(6px 6px 0 #000) drop-shadow(-3px -3px 0 #000);line-height:1}
  #g-card .t2{font:56px Impact,sans-serif;color:#fff;letter-spacing:.14em;margin-top:18px;text-shadow:4px 4px 0 #333}
  #g-card .t3{font:italic 120px Impact,sans-serif;color:#f0b323;text-shadow:5px 5px 0 #000,-3px -3px 0 #000,3px -3px 0 #000,-3px 3px 0 #000;letter-spacing:.03em}
  #g-card .t4{font:38px 'Arial Black',sans-serif;color:#fff;margin-top:26px;text-shadow:3px 3px 0 #000;letter-spacing:.02em}
  #g-card .t4 b{color:#7dc36a}
  #g-flash{position:fixed;inset:0;z-index:9998;background:#fff;opacity:0;pointer-events:none}`;
  document.head.append(css);
  const mk = (id, cls = 'g') => { const d = document.createElement('div'); d.id = id; d.className = cls; document.body.append(d); return d; };
  mk('g-money'); mk('g-stars'); mk('g-time'); mk('g-sub'); mk('g-name'); mk('g-card', ''); mk('g-flash', '');
    document.getElementById('g-stars').innerHTML = '<i>★★★★</i><u>★</u>';
});

await page.evaluate((p, c) => { document.getElementById('g-money').textContent = p + ' PLACES'; document.getElementById('g-time').textContent = c + '% SURFACE LABELLED'; document.getElementById('g-stars').innerHTML = (+c >= 95 ? '<i>★★★★★</i>' : '<i>★★★★</i><u>★</u>'); }, PLACES, PCT);
let n = 0;
const shot = () => page.screenshot({ path: `${OUT}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 });
const step = async (k = 1) => { for (let i = 0; i < k; i++) { await page.evaluate((ms) => window.__tick(ms), 1000 / FPS); await shot(); } };
const hold = (s) => step(Math.round(s * FPS * (QUICK ? 0.3 : 1)));
const S = (fn, a) => page.evaluate(fn, a);
const sub = (html) => S((h) => { const e = document.getElementById('g-sub'); e.innerHTML = h; e.style.display = h ? 'block' : 'none'; }, html);
const name = (t) => S((h) => { const e = document.getElementById('g-name'); e.textContent = h; e.style.display = h ? 'block' : 'none'; }, t);
const card = (html) => S((h) => { const c = document.getElementById('g-card'); c.innerHTML = h; c.style.display = h ? 'flex' : 'none'; }, html);

async function walkRoute(maxSec) {
  await S(() => window.__nm.keys.add('KeyW'));
  for (let i = 0; i < maxSec * FPS; i++) {
    const st = await S(() => {
      const s = window.__nm.store.getState(), p = window.__nm.player;
      if (!s.destId) return { done: true };
      let tgt = null;
      for (const q of s.path) if (Math.hypot(q[0] - p.x, q[1] - p.z) > 0.9) { tgt = q; break; }
      if (!tgt) return { done: true };
      const want = Math.atan2(-(tgt[0] - p.x), -(tgt[1] - p.z));
      let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += d * 0.12; p.turnTarget = null;
      return { done: false };
    });
    if (st.done) break;
    await step(1);
  }
  await S(() => window.__nm.keys.delete('KeyW'));
}

// ---- title
await card(`<div class="t2">NAMMA SPACE PRESENTS</div><div class="t1">SEGMENTED</div><div class="t2">EVERY SURFACE · EVERY OBJECT · LABELLED</div>`);
await hold(3);
await card('');

// ---- semantic colours on from the first frame, then the flythrough
for (let i = 0; i < 20; i++) await page.evaluate(() => window.__tick(33.3));
await S(() => { const p = window.__nm.player; window.__p0 = { x: p.x, z: p.z, yaw: p.yaw, pitch: 0 }; });
await S(() => { const st = window.__nm.store.getState(); if (!st.semantic) st.toggleSemantic(); });
await S(() => window.__nm.store.getState().set({ started: true, help: false, cinematic: true, cineStart: performance.now() }));
await step(2);
await sub('Walls, floors, ceilings, doors, windows: <b>all labelled by AI</b>');
await step(Math.round(5.5 * FPS * (QUICK ? 0.3 : 1)));
await sub('Every colour is a class the <b>segmentation model</b> found');
await step(Math.round(5.5 * FPS * (QUICK ? 0.3 : 1)));
await sub('Chairs, desks, shelves, posters and lamps become <b>places you can search</b>');
await step(Math.round(5.3 * FPS * (QUICK ? 0.3 : 1)));
await sub('');

// ---- mission: walk to the sofa
let r = null, target = null;
for (const id of ['chair-8','desk-1','chair-1','painting-3','shelf-2','door-1']) {
  await S((i) => window.__nm.store.getState().startRoute(i), id); await step(3);
  r = await S(() => { const s = window.__nm.store.getState(); return { dest: s.destId, len: s.routeTotal, relaxed: s.routeRelaxed, gap: s.routeGap }; });
  console.log('try', id, JSON.stringify(r));
  if (r.dest && r.len > 6 && r.gap < 0.5 && !r.relaxed) { target = id; break; }
  await S(() => window.__nm.store.getState().cancelRoute()); await step(2);
}
console.log('mission', JSON.stringify(r));
const tl = (target||'').split('-')[0].toUpperCase(); await name(tl); await sub('New mission: <b>go to the ' + tl.toLowerCase() + '</b>'); await hold(2.2);
await sub('Follow the <b>white arrows</b>'); await name('');
await walkRoute(QUICK ? 4 : 22);
const arrived = await S(() => window.__nm.store.getState().arrived);
console.log('arrived', arrived);
await sub(''); await hold(0.4);
if (arrived) {
  await S(() => { const f = document.getElementById('g-flash'); f.style.opacity = '.0'; });
  await card(`<div class="t3">mission passed!</div><div class="t4"><b>RESPECT +</b> &nbsp; route found, planned and walked from one video</div>`);
  await hold(4);
}
console.log('frames', n);
await browser.close();
