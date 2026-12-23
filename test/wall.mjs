import { Sim } from '../js/sim.js'; import { TUNE } from '../js/tuning.js'; import { buildLevel } from '../js/level.js';
const DT=1/240,p={kind:'line',x:20,y:12,z:-60,h:Math.PI/2,cos:0,sin:1,len:120,hw:.5,f:()=>0,th:14,look:'wall'},m=new Map();
for(let i=-10;i<20;i++)for(let j=-10;j<10;j++)m.set(i*4096+j,[p]);
const big={pieces:[p],coins:[],stars:[],pads:[],rivers:[],hints:[],buckets:m,checks:[{x:0,y:0,z:0,h:0}],finish:{x:1e9,y:0,z:0,h:0},land:{x0:-500,z0:-500,nx:2,nz:2,cell:500,H:new Float32Array(9),D:new Float32Array(9)}};
function go(v,ang,rel,hold=.2){const s=new Sim(big,TUNE);s.started=true;s.safe=0;s.h=ang;s.v=v;const d=5;s.x=19.5-d;s.z=0;let t=0,ev=[],k=null,top=0,hit=null;s.step({fwd:0,steer:0,hold:true,press:true},DT);
 // predicted contact time
 const tc=d/(v*Math.cos(ang));let done=0;while(t<5&&s.mode==='ride'){const pr=!done&&t>=tc+rel;if(pr)done=1;s.step({fwd:0,steer:0,hold:t<.2||(done&&t<tc+rel+hold),press:pr},DT);t+=DT;for(const e of s.events){ev.push(e.type);if(e.type==='wall')k={x:s.x,z:s.z,y:s.y};if(e.type==='land'&&k)hit={d:Math.hypot(s.x-k.x,s.z-k.z),v:s.v}}s.events.length=0;if(k)top=Math.max(top,s.y-k.y);if(s.ground&&t>.1)break;}
 return `${ev.join(',')} ${k?`kick at ${(k.y-.42).toFixed(1)}m, rises ${top.toFixed(1)}m more, carries ${hit?hit.d.toFixed(1):'?'}m, v after ${hit?.v.toFixed(1)}`:''} ${s.mode}`}
for(const v of [6,10,15])for(const a of [0,.8])console.log('v',v,'angle',Math.round(a*57),go(v,a,0));
for(const r of [-.4,-.3,-.18,-.1,0,.1,.18,.3])console.log('tap',r,'s from contact:',go(10,0,r));
const L=buildLevel(),w=L.pieces.find(p=>p.look==='wall');console.log('test wall',w.x.toFixed(0),w.z.toFixed(0),'nearest trail',Math.min(...L.route.map(r=>Math.hypot(r.p[0]-w.x-w.cos*6,r.p[2]-w.z-w.sin*6))).toFixed(1));
