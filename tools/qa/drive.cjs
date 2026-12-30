// drive the Camry down the campus avenue in some weather and photograph it from behind: node drive.cjs PORT PREFIX QUALITY WEATHER HOUR
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},115000);const S='shots/';
const [port,pre,q,kind,hour]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:620}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,700))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(async([kind,hour])=>{const G=window.game;window.KIND='saloon';const R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';
 G.tryWeather(kind);G.env.time=+hour;G.lastHour=+hour;
 let best=null;const W=G.world,g=W.roads;for(const e of g.edges){const a=g.nodes[e.a],b=g.nodes[e.b];if(!W.isInCampus((a.x+b.x)/2,(a.z+b.z)/2))continue;if(!best||e.len>best.l)best={l:e.len,a:[a.x,a.z],b:[b.x,b.z],w:e.width}}
 const {a,b}=best,u=[(b[0]-a[0])/best.l,(b[1]-a[1])/best.l],yaw=Math.atan2(u[0],u[1]);
 const car=G.spawnVehicle(window.KIND,a[0]+u[0]*4-u[1]*2,a[1]+u[1]*4+u[0]*2,yaw)??G.vehicles[G.vehicles.length-1];car.body.setTranslation({x:a[0]+u[0]*4+u[1]*-2,y:0.8,z:a[1]+u[1]*4+u[0]*2},true);car.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw),true);
 G.world.foliage.update(0,new THREE.Vector3(a[0],2,a[1]),true);window.car=car;car.driver='ai';
 const f=new THREE.Vector3(u[0],0,u[1]),follow=()=>{const m=car.root.position;G.cam.photo={pos:m.clone().addScaledVector(f,-7.5).add(new THREE.Vector3(u[1]*-2.8,1.7,u[0]*2.8)),look:m.clone().addScaledVector(f,2).add(new THREE.Vector3(0,0.5,0)),fov:46}};
 const log=[];for(let i=0;i<220;i++){follow();car.input={throttle:1,brake:0,steer:0,handbrake:false};G.frame(1/40);if(i%40===39)log.push(Math.round(car.speed*3.6))}
 follow();
 car.input={throttle:1,brake:0,steer:0,handbrake:false};window.draw=true;G.frame(0.02);window.draw=false;return JSON.stringify({kind:car.spec.kind,log,puffs:G.tyres.count,lights:car.lightsOn,wet:G.env.air.wet})},[kind,hour]));
await p.screenshot({path:S+pre+'.jpg',type:'jpeg',quality:88});await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
