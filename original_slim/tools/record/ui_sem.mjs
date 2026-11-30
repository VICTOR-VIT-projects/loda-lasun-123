import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 160)); });
await page.goto('http://localhost:3100/', { waitUntil: 'load' });
await page.waitForFunction('window.__meshReady === true', { timeout: 120000, polling: 300 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await page.evaluate(() => window.__nm.store.getState().set({ started: true, help: false }));
await wait(1200);
await page.screenshot({ path: '../../data/work/dbg/sem1.png' });
await page.evaluate(() => window.__nm.store.getState().toggleSemantic());
await wait(1500);
await page.screenshot({ path: '../../data/work/dbg/sem2.png' });
// reachability of all POIs from spawn
const r = await page.evaluate(() => { const st = window.__nm.store.getState(); return Object.keys(st).length; });
await browser.close();
