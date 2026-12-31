// driving views while really moving: node move.cjs PORT PREFIX KIND CASE[,CASE]  (speed:VIEW, slide:VIEW, crack:driver); Q=low for a slow machine
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},110000);const S='shots/';
const [port,pre,kind,cases]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));
await p.goto('http://localhost:'+port+'/?autostart&q='+(process.env.Q||'medium')+'&weather=clear&hour=15');await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(async kind=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';G.traffic.enabled=false;G.manageSpawns=()=>{};
 window.run=async(s,f)=>{for(let i=0;i<s*60;i++){f?.(i/60);G.frame(1/60);if(i%20===19)await new Promise(r=>setTimeout(r,0))}};
 // the longest straight road of some width near the campus
 let best=null;for(const e of G.world.roads.edges){const a=G.world.roads.nodes[e.a],c=G.world.roads.nodes[e.b],l=Math.hypot(a.x-c.x,a.z-c.z);if(e.width>=7&&l>120&&Math.hypot(a.x-G.world.spawn.x,a.z-G.world.spawn.z)<900&&(!best||l>best.l))best={a,c,l}}
 const {a,c,l}=best,yaw=Math.atan2(c.x-a.x,c.z-a.z);window.line={a,c,l,yaw};for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v);
 G.player.teleport(new THREE.Vector3(a.x+Math.sin(yaw)*6+3,.3,a.z+Math.cos(yaw)*6),0);await run(.4);const v=G.spawnVehicle(kind,a.x+Math.sin(yaw)*12,a.z+Math.cos(yaw)*12,yaw,0x7a1f1f);window.V=v;await run(.5);if(v)G.player.enterVehicle(v)},kind);
for(const c of cases.split(',')){const [what,view]=c.split(':');
 const o=await p.evaluate(async([what,view])=>{const G=window.game,{a,c,l,yaw}=window.line,v=window.V;if(!v)return 'no vehicle';v.dents?.repair?.();v.health=1000;const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
  v.body.setTranslation({x:a.x+Math.sin(yaw)*10,y:.8,z:a.z+Math.cos(yaw)*10},true);v.body.setRotation(q,true);v.body.setLinvel({x:0,y:0,z:0},true);v.body.setAngvel({x:0,y:0,z:0},true);G.cam.drive.set(view);await run(.6);const D=G.input.down;
  if(what==='speed'){v.launch(14);D.add('KeyW');await run(2.2);D.delete('KeyW')}
  if(what==='slide'){v.launch(17);D.add('KeyW');await run(1);D.add('KeyA');D.add('Space');await run(.75);D.delete('Space');D.delete('KeyA');await run(.12);D.delete('KeyW')}
  if(what==='crack'){v.knock({at:new THREE.Vector3(.1,.55,1.1),push:new THREE.Vector3(0,0,-1),depth:.03,wide:.15,fold:.3});v.knock({at:new THREE.Vector3(.6,0,2.2),push:new THREE.Vector3(0,0,-1),depth:.35,wide:.5,fold:.8});await run(.3)}
  window.draw=true;G.frame(1/60);window.draw=false;return JSON.stringify({what,view,speed:+v.speed.toFixed(1),slip:+(v.slipAngle??0).toFixed?.(2),fov:+G.r.camera.fov.toFixed(1),glass:v.dents?.glass.map(g=>g.state[0]).join('')})},[what,view]);console.log(o);
 await p.screenshot({path:S+pre+'-'+kind+'-'+what+'-'+view+'.jpg',type:'jpeg',quality:84})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
