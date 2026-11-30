// Records the cinematic flythrough of the real Namma Space app (dev server on :3100), frame-stepped, 1920x720.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = process.argv[2] ?? 'fly';
const SECS = Number(process.argv[3] ?? 16), FPS = 30;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 720 });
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
const tick = (ms) => page.evaluate((m) => window.__tick(m), ms);
for (let i = 0; i < 20; i++) await tick(33.3);
await page.evaluate(() => window.__nm.store.getState().set({ started: true, help: false, cinematic: true, cineStart: performance.now() }));
let n = 0;
for (let i = 0; i < SECS * FPS; i++) {
  await tick(1000 / FPS);
  await page.screenshot({ path: `${OUT}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
}
console.log('frames', n);
await browser.close();
