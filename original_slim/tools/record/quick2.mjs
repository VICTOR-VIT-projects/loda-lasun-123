import puppeteer from 'puppeteer-core';
const [S, f] = [process.argv[2], Number(process.argv[3] ?? 0.5)];
const b=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--no-sandbox']});
for (const scene of ['house3','house5']) for (const mode of ['cloud','mesh']) {
  const p=await b.newPage(); await p.setViewport({width:960,height:540}); p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto(`http://localhost:5173/render.html?scene=${scene}&w=960&h=540`,{waitUntil:'load'});
  await p.waitForFunction('window.__ready===true',{timeout:180000});
  await p.evaluate((m,f)=>window.__render(m,f),mode,f);
  await p.screenshot({path:`${S}/cmp_${scene}_${mode}.jpg`,type:'jpeg',quality:90}); await p.close();
}
await b.close();
