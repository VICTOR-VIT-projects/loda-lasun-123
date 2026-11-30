import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://localhost:3100/', { waitUntil: 'load' });
await page.waitForFunction('window.__meshReady === true', { timeout: 120000, polling: 300 });
await page.evaluate(() => window.__nm.store.getState().set({ started: true, help: false }));
const res = await page.evaluate(async () => {
  const sc = await (await fetch('/scenes/house8/instances.json')).json();
  const st = window.__nm.store; let ok = 0, fail = []; const lens = [];
  for (const o of sc) { st.getState().startRoute(o.id); const s = st.getState(); if (s.path.length > 1) { ok++; lens.push(s.routeTotal); } else fail.push(o.id); st.getState().cancelRoute(); }
  return { total: sc.length, ok, fail: fail.slice(0, 40), medianLen: lens.sort((a, b) => a - b)[lens.length >> 1] };
});
console.log(JSON.stringify(res));
await browser.close();
