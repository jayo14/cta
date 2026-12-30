// still pictures from given places: node spot.cjs PORT PREFIX QUALITY 'JSON [[x,y,z, lookx,looky,lookz, fov, hour, weather?], …]'
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},+(process.env.T||175)*1000);const S='shots/';
const [port,pre,q,list]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+(process.env.W||1100),height:+(process.env.H||620)}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&/THREE|shader|render/i.test(m.text())&&!/Clock/.test(m.text()))console.log('CON',m.text().slice(0,700))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q+(process.env.G?'&gender='+process.env.G:''));await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';const h=document.querySelector('#hud');if(h)h.style.visibility='hidden'});
if(process.env.JS)console.log(await p.evaluate(js=>{const G=window.game,W=G.world;return JSON.stringify(eval(js))},process.env.JS));
for(const [i,[x,y,z,lx,ly,lz,fov,hour,kind]] of JSON.parse(list).entries()){
 await p.evaluate(([x,y,z,lx,ly,lz,fov,hour,kind])=>{const G=window.game,e=new THREE.Vector3(x,y,z);G.tryWeather(kind||'clear');G.env.day=G.lastDay=2;G.cam.photo={pos:e,look:new THREE.Vector3(lx,ly,lz),fov:fov||50};G.player.teleport?0:0;G.world.foliage.update(0,e,true);G.world.buildingLOD?.update(1,e);for(let k=0;k<4;k++){G.env.time=hour;G.lastHour=hour;G.frame(0.03)}window.draw=true;G.env.time=hour;G.frame(0.02);G.env.time=hour;G.frame(0.02);window.draw=false},[x,y,z,lx,ly,lz,fov,hour,kind]);
 await p.screenshot({path:S+pre+i+'.jpg',type:'jpeg',quality:88})}
console.log('done');await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
