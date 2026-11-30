import puppeteer from 'puppeteer-core';
const S=process.argv[2];
const b=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--no-sandbox']});
async function shot(mode,w,h,fs,name,cut='1.1'){
  const p=await b.newPage(); await p.setViewport({width:w,height:h}); p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto(`http://localhost:5173/render.html?scene=house3&w=${w}&h=${h}&cut=${cut}`,{waitUntil:'load'});
  await p.waitForFunction('window.__ready===true',{timeout:180000});
  for(const f of fs){ await p.evaluate((m,f)=>window.__render(m,f),mode,f); await p.screenshot({path:`${S}/${name}_${f}.jpg`,type:'jpeg',quality:90}); }
  await p.close();
}
await shot('cloud',960,540,[0.25,0.6],'q_cloud');
await shot('mesh',960,540,[0.25,0.6],'q_mesh');
await shot('orbit',1920,540,[0.3],'q_orbit');
await b.close();
