import { chromium } from 'playwright-core'; import http from 'http'; import fs from 'fs'; import path from 'path';
const PORT=8100+process.argv[2].length*7; const G='/tmp/w/game', TY={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
http.createServer((q,r)=>{const f=path.join(G,q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':TY[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f));}).listen(PORT);
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await (await b.newContext({viewport:{width:900,height:404},hasTouch:true,isMobile:true})).newPage(); p.on('console',m=>console.log('LOG',m.text().slice(0,300))); p.on('pageerror',e=>console.log('ERR',e.message, e.stack?.split('\n')[1]));
await p.route('https://cdn.jsdelivr.net/npm/three@0.180.0/build/*',r=>r.fulfill({path:'/tmp/w/node_modules/three/build/'+r.request().url().split('/').pop(),contentType:'text/javascript'})); await p.route('https://fonts.*/**',r=>r.abort());

const mode=process.argv[2];
await p.addInitScript(m=>{ if(m==='app'||m==='ok'||m==='deny') window.claude={use:async n=>n==='permissions'?{state:async()=>m==='app'?'unavailable':window.__st||'prompt',request:async()=>{window.__st=m==='ok'?'granted':'denied'}}:null};
 if(m==='ok') setInterval(()=>dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:45,gamma:window.__g||0})),16); },mode);
await p.goto('http://localhost:'+PORT+'/'); await p.waitForFunction(()=>window.__game&&!document.getElementById('go').disabled,{timeout:60000});
await p.evaluate(()=>window.__hold=1);
console.log(mode,'menu:',await p.evaluate(()=>document.getElementById('note').textContent));
await p.tap('#go'); await p.waitForTimeout(2600); let st=await p.evaluate(()=>__game.state+' '+__game.input.scheme+' | '+document.getElementById('note').textContent+' | '+document.getElementById('go').textContent); console.log(mode,'after tap:',st);
if(st.startsWith('menu')){await p.tap('#go');await p.waitForTimeout(500);}
const c=await p.context().newCDPSession(p), T=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
await T('touchStart',[{x:150,y:300,id:1}]); await T('touchMove',[{x:150,y:220,id:1}]); await p.evaluate(()=>window.__g=14); await p.waitForTimeout(80);
console.log(mode,'drag:',await p.evaluate(()=>{const g=__game;for(let i=0;i<90;i++)g.update(1/60);return JSON.stringify({s:g.state,sch:g.input.scheme,fwd:g.inp.fwd,steer:+g.inp.steer.toFixed(2),v:+g.sim.v.toFixed(1),h:+g.sim.h.toFixed(2)})}));
await T('touchStart',[{x:150,y:220,id:1},{x:700,y:200,id:2}]); console.log(mode,'jump:',await p.evaluate(()=>{const g=__game;for(let i=0;i<15;i++)g.update(1/60);return JSON.stringify({air:!g.sim.ground,hold:g.inp.hold,fwd:g.inp.fwd})}));
await p.evaluate(()=>__game.render()); await p.screenshot({path:'/tmp/w/t-'+mode+'.png'}); await b.close(); process.exit();
