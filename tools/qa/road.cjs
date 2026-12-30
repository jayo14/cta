// pictures along the campus main road under a kind of weather: node road.cjs PORT PREFIX QUALITY 'JSON [[weather,hour,js?],…]'  (no passes are switched off)
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},115000);const S='shots/';
const [port,pre,q,list]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+(process.env.W||1100),height:+(process.env.H||620)}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&/THREE|shader|render/i.test(m.text())&&!/Clock/.test(m.text()))console.log('CON',m.text().slice(0,700))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';
 // the longest straight piece of road
let best=null;const W=G.world,g=W.roads;for(const e of g.edges){const a=g.nodes[e.a],b=g.nodes[e.b];if(!W.isInCampus((a.x+b.x)/2,(a.z+b.z)/2))continue;if(!best||e.len>best.l)best={l:e.len,a:[a.x,a.z],b:[b.x,b.z],w:e.width}}
 window.best=best;return JSON.stringify(best)??Object.keys(G.world.roads).join(' ')}));
for(const [i,[kind,hour,js]] of JSON.parse(list).entries()){
 console.log(pre+i,await p.evaluate(([kind,hour,js])=>{const G=window.game,{a,b}=window.best;G.tryWeather(kind);G.env.day=G.lastDay=2;const u=[(b[0]-a[0])/window.best.l,(b[1]-a[1])/window.best.l],e=new THREE.Vector3(a[0]+u[0]*6+u[1]*1.5,1.5,a[1]+u[1]*6-u[0]*1.5);G.cam.photo={pos:e,look:e.clone().add(new THREE.Vector3(u[0],-0.015,u[1])),fov:38};if(js)eval(js);G.world.foliage.update(0,e,true);for(let k=0;k<4;k++){G.env.time=hour;G.lastHour=hour;G.frame(0.03)}window.draw=true;G.env.time=hour;G.frame(0.02);G.env.time=hour;G.frame(0.02);window.draw=false;return G.env.hourString},[kind,hour,js]));
 await p.screenshot({path:S+pre+i+'.jpg',type:'jpeg',quality:88})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
