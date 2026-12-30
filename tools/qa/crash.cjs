// crash a vehicle into an unseen wall or post and look at it: node crash.cjs PORT PREFIX KIND[,KIND] SPEED MODE[,MODE] [VIEWS] [HOUR] [Q] -> shots/PREFIX-KIND-MODE-VIEW.jpg
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},170000);const S='shots/';
const [port,pre,kinds,speed='14',modes='front',views='fl',hour='15',q='medium']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q+'&weather=clear&hour='+hour);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(async()=>{window.RAPIER=(await import('/src/physics/Physics.ts')).RAPIER;const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';document.head.insertAdjacentHTML('beforeend','<style>#hud,#ui,#subtitle,#subtitles,#minimap,#stats,#tip,#prompt{opacity:0!important}</style>');
 G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z-6),0);G.traffic.enabled=false;for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v)});
for(const k of kinds.split(','))for(const mode of modes.split(',')){
 console.log(await p.evaluate(([k,mode,speed])=>{const G=window.game;const RA=G.physics.world;if(window.V&&!V.driver)G.removeVehicle(V);if(window.W)RA.removeRigidBody(W);window.W=null;
  const at=G.player.position,x=at.x+1,z=at.z+14;const v=G.spawnVehicle(k,x,z,0,0x2b5c8a);window.V=v;for(let i=0;i<30;i++)G.frame(1/60);
  const R=v.body.constructor,h=v.spec.half,p=v.position;const RAP=window.RAPIER;
  const dir={front:[0,1],offset:[0,1],pole:[0,1],rear:[0,-1],left:[1,0],right:[-1,0],sidepole:[1,0]}[mode];
  if(dir){const d=dir[1]?h[2]:h[0],gap=0.6;
   const off=mode==='offset'?[h[0]*1.0,0]:mode==='pole'?[h[0]*0.35,0]:mode==='sidepole'?[0,0.15]:[0,0];
   const cx=p.x+dir[0]*(d+gap+(/pole/.test(mode)?.15:1))+off[0],cz=p.z+dir[1]*(d+gap+(/pole/.test(mode)?.15:1))+off[1];
   const rb=RA.createRigidBody(RAP.RigidBodyDesc.fixed().setTranslation(cx,1.5,cz));window.W=rb;
   RA.createCollider(/pole/.test(mode)?RAP.ColliderDesc.cylinder(1.5,.15):RAP.ColliderDesc.cuboid(dir[0]?1:mode==='offset'?h[0]:3,1.5,dir[1]?1:3),rb);
   v.driver='ai';v.input={throttle:0,brake:0,steer:0,handbrake:false};v.body.setLinvel({x:dir[0]*speed,y:0,z:dir[1]*speed},true);v.lastVel.set(dir[0]*speed,0,dir[1]*speed);if(dir[1])v.drive.roll(speed*dir[1]);v.driver=null}
  const t0=performance.now();let most=0;for(let i=0;i<14;i++){const t=performance.now();G.physics.step(1/60);most=Math.max(most,performance.now()-t)}
  for(let i=0;i<60;i++)G.frame(1/60);
  const d=v.bodywork;return k+' '+mode+' health '+v.health.toFixed(0)+' lamps '+(d?d.lamps.map(x=>+x).join(''):'-')+' mirrors '+(d?d.mirrors.map(x=>+x).join(''):'-')+' glass '+(d?d.glass.map(g=>(g.front?'F':'')+g.state[0]).join(' '):'-')+' slowest step '+most.toFixed(0)+' ms'},[k,mode,+speed]));
 for(const n of views.split(',')){
  await p.evaluate(([n])=>{const G=window.game,v=window.V,q=v.root.quaternion,o={fl:[2.6,1.5,4.2],fr:[-2.6,1.5,4.2],f:[0,1.3,5.2],rl:[2.6,1.5,-4.4],rr:[-2.6,1.5,-4.4],l:[5,1.2,0.3],r:[-5,1.2,0.3],top:[1.2,4.5,3],near:[1.4,1.1,2.9],in:null}[n],s=v.spec.half[2]/2.25;
   if(o){const f=new THREE.Vector3(o[0]*s,o[1],o[2]*s).applyQuaternion(q).add(v.root.position);G.cam.photo={pos:f,look:v.root.position.clone().add(new THREE.Vector3(0,n==='near'?.2:.15,0).applyQuaternion(q)).addScaledVector(new THREE.Vector3(0,0,1).applyQuaternion(q),/^f|near/.test(n)?.7*s:/^r[lr]/.test(n)?-.7*s:0),fov:42}}
   window.draw=true;G.frame(1/60);window.draw=false},[n]);
  await p.screenshot({path:S+pre+'-'+k+'-'+mode+'-'+n+'.jpg',type:'jpeg',quality:86})}}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
