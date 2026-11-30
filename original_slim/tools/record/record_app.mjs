// Records a scripted product demo of the REAL viewer (frame-stepped, deterministic). Output: <OUT>/f00000.jpg ...
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const URL = process.argv[2] ?? 'http://127.0.0.1:4173/';
const OUT = process.argv[3] ?? 'app';
const FPS = 30;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.evaluateOnNewDocument(() => {
  let cbs = [], t = 0;
  window.requestAnimationFrame = (cb) => (cbs.push(cb), cbs.length);
  performance.now = () => t;
  window.__tick = (ms) => { t += ms; const c = cbs; cbs = []; c.forEach((f) => f(t)); };
});
await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction('window.__namma && window.__namma.ready', { timeout: 180000, polling: 200 });

// overlay helpers (caption pill + full-screen cards) live in the page so they appear in the screenshots
await page.evaluate(() => {
  const css = document.createElement('style');
  css.textContent = `#cap{position:fixed;left:50%;bottom:92px;transform:translateX(-50%);padding:10px 20px;border-radius:99px;background:rgba(6,35,31,.92);border:1px solid #2dd4bf;color:#e8fffb;font:600 18px system-ui;z-index:50;display:none;white-space:nowrap}
  #card{position:fixed;inset:0;z-index:60;background:#0b0f14;display:none;flex-direction:column;justify-content:center;padding:0 12%;font-family:system-ui;color:#e8eef6}
  #card h1{font-size:64px;margin:0 0 10px} #card h2{font-size:28px;font-weight:400;color:#c5d2e2;margin:0 0 26px} #card p{font-size:22px;color:#8b9bb0;margin:6px 0}
  #card b{color:#2dd4bf}`;
  document.head.append(css);
  const cap = document.createElement('div'); cap.id = 'cap'; document.body.append(cap);
  const card = document.createElement('div'); card.id = 'card'; document.body.append(card);
});

let n = 0;
const shot = () => page.screenshot({ path: `${OUT}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 });
const step = async (k = 1) => { for (let i = 0; i < k; i++) { await page.evaluate((ms) => window.__tick(ms), 1000 / FPS); await shot(); } };
const hold = (s) => step(Math.round(s * FPS));
const cap = (t) => page.evaluate((t) => { const c = document.getElementById('cap'); c.textContent = t; c.style.display = t ? 'block' : 'none'; }, t);
const card = (html) => page.evaluate((h) => { const c = document.getElementById('card'); c.innerHTML = h; c.style.display = h ? 'flex' : 'none'; }, html);
async function type(text) {
  await page.focus('#q');
  await page.evaluate(() => { const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input')); });
  for (const ch of text) { await page.keyboard.type(ch); await step(4); }
}
async function look(dy, secs) { // smooth yaw sweep to show first-person looking around
  const frames = Math.round(secs * FPS);
  const y0 = await page.evaluate(() => window.__namma.camera.rotation.y);
  for (let i = 1; i <= frames; i++) {
    await page.evaluate((y) => { const c = window.__namma.camera; window.__namma.setView(c.position.x, c.position.z, y); }, y0 + (dy * i) / frames);
    await step(1);
  }
}

// ---- title
await card(`<h1>Namma Space</h1><h2>Walk a real space in 3D. Search it. Get walked to it.</h2><p>Built from one phone-style walkthrough video</p><p>Runs in the browser - no install</p>`);
await hold(3.5); await card('');

// ---- load + enter
await cap('Load a scanned space - everything runs in the browser'); await hold(2.2);
await page.click('#enter'); await page.evaluate(() => document.exitPointerLock && document.exitPointerLock()); await cap('First-person roaming - WASD and mouse, touch on phones'); await hold(1.2);
await look(0.55, 2.0); await look(-1.1, 2.5);

// ---- search -> route -> walk
await cap('Search by name - synonyms work: "couch" finds Sofa'); await type('couch'); await hold(1.6);
await cap('Pick a result: route around walls and furniture'); await page.click('#results li:first-child button[data-a="go"]'); await step(2);
console.log('after click:', JSON.stringify(await page.evaluate(() => ({ route: window.__namma.route, toast: document.getElementById('toast').textContent, card: document.getElementById('route').innerHTML.slice(0, 90), pos: [window.__namma.camera.position.x, window.__namma.camera.position.z] }))));
await hold(2.4);
await cap('Walk me there - auto-walk follows the planned path'); await page.click('#rwalk');
for (let i = 0; i < 900; i++) { await step(1); if (await page.evaluate(() => !window.__namma.route === false && document.getElementById('toast').style.display === 'block' && document.getElementById('toast').textContent.startsWith('Arrived'))) break; }
await hold(1.4);

// ---- jump
await cap('Or jump straight to any item'); await type('plant'); await hold(1.2);
await page.click('#results li:first-child button[data-a="jump"]'); await cap('Jumped to the plant'); await hold(2.4);

// ---- second route, honest about unscanned floor
await cap('Search "chair" - nearest result first'); await type('chair'); await hold(1.2);
const nResults = await page.evaluate(() => document.querySelectorAll('#results li').length);
for (let i = 1; i <= nResults; i++) { // first reachable result (some items sit in pockets the scan never connected)
  await page.click(`#results li:nth-child(${i}) button[data-a="go"]`); await step(2);
  if ((await page.evaluate(() => document.getElementById('route').innerText)).startsWith('Route to')) break;
  await page.evaluate(() => { const q = document.getElementById('q'); q.dispatchEvent(new Event('input')); });
}
await hold(0.4);
const cardText = await page.evaluate(() => document.getElementById('route').innerText);
console.log('chair route card:', cardText.replace(/\s+/g, ' ').slice(0, 160));
const text = cardText.includes('never scanned') ? 'Red = space that was never scanned - the app flags it instead of guessing silently'
  : cardText.includes('predicted floor') ? 'Amber = floor inferred, not seen - flagged in the route card'
  : cardText.includes('No walkable') ? 'No safe route here - the app says so' : 'Route drawn on the floor - teal = observed floor';
await cap(text); await hold(3.4);

// ---- minimap
await cap('Click the map to route to any spot'); await hold(0.6);
const box = await page.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
await page.mouse.click(box.x + box.w * 0.42, box.y + box.h * 0.55); await hold(3.0);
await cap(''); await card('');

// ---- outro
await card(`<h1>Search. Jump. Route.</h1><h2>From a single walkthrough video to a navigable 3D space</h2>
<p><b>27</b> objects found automatically as points of interest</p>
<p>Camera error <b>3.1 cm</b> on the TUM RGB-D benchmark (real ground truth)</p>
<p>Routes flag floor that was never observed - no silent guessing</p>`);
await hold(5);
console.log('frames', n);
await browser.close();
