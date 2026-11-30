import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:3100/', { waitUntil: 'load' });
await page.waitForFunction('window.__meshReady === true', { timeout: 120000, polling: 300 });
const S = () => page.evaluate(() => window.__nm.store.getState());
await page.evaluate(() => window.__nm.store.getState().set({ started: true, help: false }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(800);
const ids = await page.evaluate(() => Object.keys(window.__nm).concat([window.__nm.store.getState().path.length]));
console.log(ids);
// try routing to each POI: how many are reachable
const res = await page.evaluate(async () => {
  const st = window.__nm.store; const out = [];
  const pois = (await import('/_next/static/chunks/app/page.js').catch(() => null));
  return out;
});
await page.evaluate(() => window.__nm.store.getState().startRoute('chair-1'));
await wait(500);
const s = await S();
console.log('route len', s.path.length, 'total', s.routeTotal);
await page.screenshot({ path: '../../data/work/dbg/ui3.png' });
await page.keyboard.press('KeyM'); await wait(800);
await page.screenshot({ path: '../../data/work/dbg/ui4.png' });
await browser.close();
