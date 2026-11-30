// Records the reconstructed scan: point-cloud replay of the capture path, then the same path through the meshed surface.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const URL = process.argv[2] ?? 'http://localhost:5173/render.html?scene=house';
const OUT = process.argv[3] ?? 'scan_frames';
const SECONDS = Number(process.argv[4] ?? 14);
const FPS = 30;
fs.rmSync(OUT, { recursive: true, force: true });
for (const m of ['cloud', 'mesh']) fs.mkdirSync(`${OUT}/${m}`, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 120000 });

const total = SECONDS * FPS;
for (const mode of ['cloud', 'mesh']) {
  for (let i = 0; i < total; i++) {
    await page.evaluate((m, t) => window.__render(m, t), mode, i / (total - 1));
    await page.screenshot({ path: `${OUT}/${mode}/f${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 });
  }
  console.log(mode, 'done');
}
await browser.close();
