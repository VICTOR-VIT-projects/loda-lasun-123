import puppeteer from 'puppeteer-core';
const [S, scene, cut] = [process.argv[2], process.argv[3], process.argv[4] ?? '2.6'];
const b=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:640}); p.on('pageerror',e=>console.log('ERR',e.message));
p.on('console',m=>m.type()==='error'&&console.log('CONSOLE',m.text()));
await p.goto(`http://localhost:5173/render.html?scene=${scene}&w=1280&h=640&cut=${cut}`,{waitUntil:'load'});
await p.waitForFunction('window.__ready===true',{timeout:180000});
console.log(JSON.stringify(await p.evaluate(()=>window.__navInfo)));
for (const f of [0.15,0.6,1.0]) { await p.evaluate((f)=>window.__render('nav',f),f); await p.screenshot({path:`${S}/nav_${scene}_${f}.jpg`,type:'jpeg',quality:90}); }
await b.close();
