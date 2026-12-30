// smoke, fire, explosion and wreck in the real game: node blow.cjs PORT PREFIX KIND[,KIND] [SHOTS] [HOUR] [QUALITY] [WEATHER] [CAM x,y,z] -> shots/PREFIX-KIND-SHOT.jpg
// SHOTS: light dark fire (seconds after the blast:) 0.05 0.3 0.8 2 12 60
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},170000);const S='shots/';
const [port,pre,kinds,shots='light,dark,fire,0.05,0.3,0.8,2,12',hour='15',q='medium',weather='clear',cam='']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,600))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q+'&weather='+weather+'&hour='+hour);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';document.head.insertAdjacentHTML('beforeend','<style>#hud,#ui,#subtitle,#subtitles,#minimap,#stats,#tip,#prompt{opacity:0!important}</style>');
 G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z-6),0);G.traffic.enabled=false;for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v)});
for(const k of kinds.split(',')){
 await p.evaluate(k=>{const G=window.game;if(window.V)G.removeVehicle(V);const at=G.player.position;window.V=G.spawnVehicle(k,at.x-18,at.z+3,0.5,0xc9ccd0);window.V.fuse=2.4;window.boom=0;for(let i=0;i<40;i++)G.frame(1/60)},k);
 for(const s of shots.split(',')){
  const out=await p.evaluate(([s,cam])=>{const G=window.game,v=window.V,run=n=>{for(let i=0;i<n;i++)G.frame(1/60)};const T=performance.now();
   if(s==='light'){v.health=520;run(150)}else if(s==='dark'){v.health=290;run(170)}else if(s==='fire'){v.health=100;v.burning=0;run(100)}
   else{const t=+s;if(!window.boom){v.health=100;v.fuse=0.01;run(2);window.boom=1;window.bt=0;window.bn=0}while(window.bt<t){run(1);window.bt+=1/60}}
   const p=v.root.position,c=cam?cam.split(',').map(Number):(+s>0.1&&+s<9)?[10,2.4,12]:[4.6,1.8,6.4],f=new THREE.Vector3(p.x+c[0],c[1],p.z+c[2]);G.cam.photo={pos:f,look:new THREE.Vector3(p.x,(+s>0.1&&+s<9)?2.8:1.3,p.z),fov:(+s>0.1&&+s<9)?52:46};
   window.draw=true;const t0=performance.now();G.frame(1/60);const d=performance.now()-t0;window.draw=false;return `${s}: health ${v.health.toFixed(0)} puffs ${G.havoc.fumes.count} parts ${G.havoc.debris.parts.length} y ${p.y.toFixed(2)} player ${G.player.health.toFixed(0)} ${G.player.state}, ${(t0-T).toFixed(0)} ms, draw ${d.toFixed(0)}`},[s,cam]);
  console.log(k,out);await p.screenshot({path:S+pre+'-'+k+'-'+s+'.jpg',type:'jpeg',quality:86})}}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
