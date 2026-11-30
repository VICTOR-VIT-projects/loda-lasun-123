// Scripted product demo of the real Namma Space app (dev server on :3100). Frame-stepped with a fake clock. 1920x1080 @ 30 fps.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = process.argv[2] ?? 'ui';
const QUICK = process.argv[3] === 'quick';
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
  css.textContent = `#cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%);padding:12px 26px;background:rgba(10,18,40,.92);border:1px solid #5b8cff;border-left:4px solid #5b8cff;color:#e8eefc;font:600 24px Rajdhani,system-ui;letter-spacing:.06em;z-index:9999;display:none;white-space:nowrap;text-transform:uppercase}
  #card{position:fixed;inset:0;z-index:10000;background:#07090d;display:none;flex-direction:column;justify-content:center;padding:0 14%;font-family:'Chakra Petch',system-ui;color:#e8eefc}
  #card h1{font-size:92px;margin:0 0 14px;font-style:italic} #card h2{font-size:34px;font-weight:400;color:#aebbd6;margin:0 0 34px} #card p{font-size:28px;color:#8b9bb0;margin:8px 0} #card b{color:#5b8cff}`;
  document.head.append(css);
  const cap = document.createElement('div'); cap.id = 'cap'; document.body.append(cap);
  const card = document.createElement('div'); card.id = 'card'; document.body.append(card);
});

let n = 0;
const shot = () => page.screenshot({ path: `${OUT}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 });
const step = async (k = 1) => { for (let i = 0; i < k; i++) { await page.evaluate((ms) => window.__tick(ms), 1000 / FPS); await shot(); } };
const hold = (s) => step(Math.round(s * FPS * (QUICK ? 0.3 : 1)));
const cap = (t) => page.evaluate((t) => { const c = document.getElementById('cap'); c.textContent = t; c.style.display = t ? 'block' : 'none'; }, t);
const card = (html) => page.evaluate((h) => { const c = document.getElementById('card'); c.innerHTML = h; c.style.display = h ? 'flex' : 'none'; }, html);
const S = (fn) => page.evaluate(fn);
async function type(text) {
  await page.keyboard.press('Slash'); await step(8);
  for (const ch of text) { await page.keyboard.type(ch); await step(4); }
}
// walk the active route: hold W and steer toward the next waypoint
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

// ---- title card
await card(`<h1>Namma Space</h1><h2>Walk a real space in 3D. Search it. Get walked to it.</h2><p>Built from one walkthrough video</p><p>Runs in the browser, no install</p>`);
await hold(3.5); await card('');

// ---- cinematic flythrough of the whole map
for (let i = 0; i < 20; i++) await page.evaluate(() => window.__tick(33.3));
await S(() => { const p = window.__nm.player; window.__p0 = { x: p.x, z: p.z, yaw: p.yaw, pitch: 0 }; });
await S(() => window.__nm.store.getState().set({ started: true, help: false, cinematic: true, cineStart: performance.now() }));
await cap('Full-map flythrough of the scanned space');
await step(Math.round(16.3 * FPS * (QUICK ? 0.3 : 1)));
await cap('');

// ---- search -> route -> walk
await cap('Search by name. "couch" finds the nearest sofa');
await type('couch'); await hold(1.6);
await page.keyboard.press('Enter'); await step(2);
const r1 = await S(() => { const s = window.__nm.store.getState(); return { dest: s.destId, relaxed: s.routeRelaxed, gap: s.routeGap, len: s.routeTotal }; });
console.log('route 1', JSON.stringify(r1));
await cap('Route planned around walls and furniture'); await hold(2.2);
await cap('Follow the line'); await walkRoute(QUICK ? 4 : 18);
await hold(1.5);

// ---- semantic view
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

// ---- map
await cap('Plan view with every detected place');
await S(() => window.__nm.store.getState().set({ overlay: 'map' })); await hold(3.6);
await S(() => window.__nm.store.getState().set({ overlay: 'none' })); await cap('');

// ---- outro
await card(`<h1>Search. Walk. Follow the line.</h1><h2>One walkthrough video to a navigable 3D space</h2>
<p><b>76</b> places found across <b>21</b> object types, plus walls, floors, doors and windows</p>
<p>Camera error <b>3.1 cm</b> on the TUM RGB-D benchmark (real ground truth)</p>
<p>Segmentation F1 <b>0.48</b> vs <b>0.44</b> for the earlier detector on a 9-frame hand-labelled set (recall 0.64 vs 0.39)</p>
<p>Routes that cross floor the camera never saw are flagged, not hidden</p>`);
await hold(6);
console.log('frames', n);
await browser.close();
