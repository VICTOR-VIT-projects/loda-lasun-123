import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.goto('http://localhost:3100/', { waitUntil: 'load' });
await page.waitForFunction('window.__meshReady === true', { timeout: 120000, polling: 300 });
await page.evaluate(() => window.__nm.store.getState().set({ started: true, help: false }));
const res = await page.evaluate(async () => {
  const sc = await (await fetch('/scenes/house8/instances.json')).json();
  const st = window.__nm.store; const c = { strict: 0, crossesUnscanned: 0, nearestPoint: 0, none: 0 }; const gaps = [];
  for (const o of sc) { st.getState().startRoute(o.id); const s = st.getState();
    if (s.path.length < 2) c.none++; else if (s.routeGap > 0.5) { c.nearestPoint++; gaps.push(+s.routeGap.toFixed(1)); } else if (s.routeRelaxed) c.crossesUnscanned++; else c.strict++; st.getState().cancelRoute(); }
  return { total: sc.length, ...c, medianGapM: gaps.sort((a, b) => a - b)[gaps.length >> 1] };
});
console.log(JSON.stringify(res));
await page.evaluate(() => window.__nm.store.getState().startRoute('tv-1'));
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: '../../data/work/dbg/route_approx.png' });
await browser.close();
