// from the driver's eye: node cab.cjs PORT PREFIX KIND[,KIND] [GENDER] -> forward, left, right, outside front
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},118000);const S='shots/';
const [port,pre,kinds,gender='male',q='medium']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q+'&gender='+gender+'&weather=clear&hour=16');await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';for(const id of ['tip','prompt'])document.getElementById(id)?.remove();
 G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z+3),0)});
for(const k of kinds.split(',')){
 console.log(await p.evaluate(async(k)=>{const G=window.game;G.traffic.enabled=false;for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v);
  if(G.player.vehicle){G.player.exitVehicle(G.scene);const v=G.player.vehicle??window.V;for(let i=0;i<60;i++)G.frame(1/60);if(v&&!v.driver)G.removeVehicle(v)}
  G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z+3),0);
  const at=G.player.position;const v=G.spawnVehicle(k,at.x+1.9,at.z,0);const w=v??G.vehicles.at(-1);
  for(let i=0;i<20;i++)G.frame(1/60);G.input.pressed.add('KeyF');for(let i=0;i<90;i++)G.frame(1/60);
  const V=G.player.vehicle;window.V=V;if(!V)return k+' not in';V.root.updateMatrixWorld(true);const h=G.player.humanoid,hd=h.map.head;const e=V.root.worldToLocal(hd.getWorldPosition(new THREE.Vector3()));return k+' head joint '+e.toArray().map(x=>x.toFixed(3)).join(' ')+' vehicles '+G.vehicles.length+' state '+G.player.state},k));
 for(const [n,yaw,pitch] of [['f',0,-0.05],['l',1.35,-0.1],['r',-1.35,-0.1]]){
  await p.evaluate(([yaw,pitch])=>{const G=window.game,V=window.V,h=G.player.humanoid;V.root.updateMatrixWorld(true);const e=V.root.worldToLocal(h.map.head.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0,0.09,0.11));h.map.head.scale.setScalar(0.001);
   const pos=V.root.localToWorld(e.clone()),look=V.root.localToWorld(e.clone().add(new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))));G.cam.photo={pos,look,fov:60};G.r.camera.near=0.03;G.r.camera.updateProjectionMatrix();G.frame(0.001);window.draw=true;G.frame(0.001);window.draw=false;h.map.head.scale.setScalar(1)},[yaw,pitch]);
  await p.screenshot({path:S+pre+'-'+k+'-'+n+'.jpg',type:'jpeg',quality:86})}
 await p.evaluate(()=>{window.game.cam.photo=null})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
