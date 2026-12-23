import { chromium } from 'playwright-core'; import http from 'http'; import fs from 'fs'; import path from 'path';
const G='/tmp/w/game', TY={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
http.createServer((q,r)=>{const f=path.join(G,q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':TY[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f));}).listen(8099);
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:900,height:404}}); p.on('console',m=>console.log('LOG',m.text().slice(0,300))); p.on('pageerror',e=>console.log('ERR',e.message, e.stack?.split('\n')[1]));
await p.route('https://cdn.jsdelivr.net/npm/three@0.180.0/build/*',r=>r.fulfill({path:'/tmp/w/node_modules/three/build/'+r.request().url().split('/').pop(),contentType:'text/javascript'})); await p.route('https://fonts.*/**',r=>r.abort());
let t=Date.now(); await p.goto('http://localhost:8099/'); await p.waitForFunction(()=>window.__game&&!document.getElementById('go').disabled,{timeout:60000}); console.log('ready',Date.now()-t,'ms');
await p.evaluate(()=>{window.__hold=1;__game.update(.01);__game.render()}); await p.screenshot({path:'/tmp/w/s0.png'});
await p.click('#go'); await p.waitForTimeout(300);
fs.copyFileSync('/tmp/w/game/test/bot.mjs','/tmp/w/game/test/botw.js'); let s=fs.readFileSync('/tmp/w/game/test/botw.js','utf8'); s=s.slice(s.indexOf('const wrap'),s.indexOf("if (process.argv[1]")).replace('export function bot','window.mkbot=function'); await p.evaluate(`{const L=__game.level,DT=1/60,clamp=v=>Math.max(-1,Math.min(1,v));${s}}`); fs.unlinkSync('/tmp/w/game/test/botw.js');
await p.evaluate(()=>{const g=__game;g.bot=mkbot(g.sim,{speed:1.1});g.input.read=(dt,o)=>Object.assign(o,g.bot());g.run=t=>{for(let i=0;i<t*60;i++)g.update(1/60);g.render();return [g.sim.time.toFixed(1),g.sim.check+1,g.sim.v.toFixed(1),g.sim.falls,g.info.render.calls,g.info.render.triangles].join(' ')}});
const shots=(process.argv[2]||'3,6,8.5,6,6,6,6,6,5,6,6,6,6').split(',').map(Number); let i=1; for(const d of shots){console.log(i,await p.evaluate(d=>__game.run(d),d)); await p.screenshot({path:`/tmp/w/s${i++}.png`});}
await b.close(); process.exit();
