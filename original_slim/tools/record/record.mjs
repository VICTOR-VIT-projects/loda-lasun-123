// Frame-stepped recorder: drives the viewer deterministically (fake rAF clock) and writes JPEG frames for ffmpeg.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const URL = process.argv[2] ?? 'http://localhost:5173/';
const OUT = process.argv[3] ?? 'frames';
const FPS = 30;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox', '--window-size=1280,720'],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));

await page.evaluateOnNewDocument(() => {
  let cbs = [], t = 0;
  window.requestAnimationFrame = (cb) => (cbs.push(cb), cbs.length);
  performance.now = () => t;
  window.__tick = (ms) => { t += ms; const c = cbs; cbs = []; c.forEach((f) => f(t)); };
});
await page.goto(URL, { waitUntil: 'load' });
await page.evaluate(() => { document.getElementById('hint').style.display = 'none'; });

let n = 0;
const cap = async () => page.screenshot({ path: `${OUT}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88 });
const step = async (k = 1) => { for (let i = 0; i < k; i++) { await page.evaluate((ms) => window.__tick(ms), 1000 / FPS); await cap(); } };
const status = () => page.evaluate(() => document.getElementById('status').innerText);

await step(1);
const ok = await page.evaluate(() => !!window.__namma);
console.log('app loaded:', ok);

async function search(text, walk = true) {
  await page.focus('#q');
  await page.evaluate(() => { document.getElementById('q').value = ''; });
  for (const ch of text) { await page.keyboard.press(ch === ' ' ? 'Space' : ch); await step(4); }
  await step(30); // let viewers read the ranked results
  await page.keyboard.press('Enter');
  await step(50); // show the planned route + readout
  if (walk) {
    await page.click('#walk');
    for (let i = 0; i < 1200; i++) {
      await step(1);
      if ((await status()).startsWith('Arrived')) break;
    }
    await step(45);
  }
}

await step(45);                 // idle intro
await search('couch');          // synonym search -> 3-seater sofa, through the doorway
await search('reception');      // route back across the room
await search('white');          // partial match -> Whiteboard
console.log('frames:', n, 'final status:', await status());
await browser.close();
