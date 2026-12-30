// every driving view of a vehicle: node views.cjs PORT PREFIX KIND[,KIND] [VIEWS] [JS before the picture] -> shots/PREFIX-KIND-VIEW.jpg
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},170000);const S='shots/';
const [port,pre,kinds,views='near,middle,far,bonnet,driver,film',keys='',gender='male',q='medium',hour='16',weather='clear']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q+'&gender='+gender+'&weather='+weather+'&hour='+hour);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate((process_nohud)=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';for(const id of ['tip','prompt'])document.getElementById(id)?.remove();if(process_nohud)document.head.insertAdjacentHTML('beforeend','<style>#hud,#ui,#subtitle,#subtitles,#minimap,#stats{opacity:0!important}</style>');
 G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z+3),0)},!!process.env.NOHUD);
for(const k of kinds.split(',')){
 console.log(await p.evaluate(async(k)=>{const G=window.game;G.traffic.enabled=false;for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v);
  if(G.player.vehicle){G.player.exitVehicle(G.scene);const v=window.V;for(let i=0;i<30;i++)G.frame(1/60);if(v&&!v.driver)G.removeVehicle(v)}
  G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z+3),0);for(let i=0;i<10;i++)G.frame(1/60);
  const at=G.player.position;const v=G.spawnVehicle(k,at.x+1.9,at.z,0);
  for(let i=0;i<20;i++)G.frame(1/60);G.input.pressed.add('KeyF');for(let i=0;i<60;i++)G.frame(1/60);
  const V=G.player.vehicle;window.V=V;return k+' '+(V?V.spec.kind:'NOT IN')+' view '+G.cam.drive.view},k));
 for(const n of views.split(',')){
  const r=await p.evaluate(([n,keys])=>{const G=window.game;G.cam.drive.set(n);for(const c of keys.split('+').filter(Boolean))G.input.down.add(c);for(let i=0;i<45;i++)G.frame(1/60);window.draw=true;G.frame(1/60);window.draw=false;for(const c of keys.split('+').filter(Boolean))G.input.down.delete(c);
   const c=G.r.camera,V=window.V,e=V.root.worldToLocal(c.position.clone());return n+' '+e.toArray().map(x=>x.toFixed(2)).join(' ')+' fov '+c.fov.toFixed(1)+' near '+c.near+' dot '+(getComputedStyle(document.getElementById('crosshair')).display+'/'+getComputedStyle(document.getElementById('crosshair')).opacity)},[n,keys]);
  console.log('  '+r);await p.screenshot({path:S+pre+'-'+k+'-'+n+'.jpg',type:'jpeg',quality:84})}}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
