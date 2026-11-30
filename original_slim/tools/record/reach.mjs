import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load' });
await p.waitForFunction('window.__namma && window.__namma.ready', { timeout: 120000 });
const out = await p.evaluate(() => {
  const n = window.__namma, res = {};
  n.search('plant'); n.jump(0);
  const home = [n.camera.position.x, n.camera.position.z];
  for (const t of ['chair', 'sofa', 'table', 'tv', 'vase', 'plant']) {
    const labels = n.search(t);
    res[t] = labels.slice(0, 6).map((_, i) => { n.setView(home[0], home[1], 0); n.goTo(i); const r = n.route; const card = document.getElementById('route').innerText.replace(/\s+/g, ' ').slice(0, 90); return r ? r.length.toFixed(1) + ' m | ' + card.slice(0, 70) : 'NONE'; });
  }
  return { home, res };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
