// Records v4 assets: pose-synced cloud + mesh (960x540), dollhouse orbit (1920x540), navigation plan view (1920x540).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const SCENE = process.argv[2] ?? 'house7';
const OUT = process.argv[3] ?? 'v4';
const CUT = process.argv[4] ?? '2.6';
const only = process.argv[5];
const FPS = 30, SECONDS = { cloud: 12, mesh: 12, orbit: 10, nav: 14 };
const SIZE = { cloud: [960, 540], mesh: [960, 540], orbit: [1920, 540], nav: [1920, 540] };
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
for (const mode of ['cloud', 'mesh', 'orbit', 'nav']) {
  if (only && only !== mode) continue;
  const [w, h] = SIZE[mode];
  fs.rmSync(`${OUT}/${mode}`, { recursive: true, force: true });
  fs.mkdirSync(`${OUT}/${mode}`, { recursive: true });
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.goto(`http://localhost:5173/render.html?scene=${SCENE}&w=${w}&h=${h}&cut=${CUT}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  if (mode === 'nav') fs.writeFileSync(`${OUT}/nav_info.json`, JSON.stringify(await page.evaluate(() => window.__navInfo)));
  const total = SECONDS[mode] * FPS;
  for (let i = 0; i < total; i++) {
    await page.evaluate((m, f) => window.__render(m, f), mode, i / (total - 1));
    await page.screenshot({ path: `${OUT}/${mode}/f${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
  }
  console.log(mode, 'done', total);
  await page.close();
}
await browser.close();
