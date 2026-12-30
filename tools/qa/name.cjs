// what is on the screen on getting into a vehicle: node name.cjs PORT KIND…
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},110000);const S='shots/';
const [port,...kinds]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1280,height:720}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,300))});
await p.goto('http://localhost:'+port+'/?autostart&q=medium&gender=male&weather=clear&hour=16');await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';G.traffic.enabled=false;for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v)});
let n=0;for(const k of kinds){n++;
 await p.evaluate(([k,n])=>{const G=window.game;if(G.player.vehicle){window.V.health=1000;G.player.exitVehicle(G.scene)}G.player.teleport(new THREE.Vector3(G.world.spawn.x+9+n*7,0.3,G.world.spawn.z+3),0);const at=G.player.position;const v=G.spawnVehicle(k,at.x+1.9,at.z,0);window.V=v;for(let i=0;i<20;i++)G.frame(1/60);G.input.pressed.add('KeyF');for(let i=0;i<8;i++)G.frame(1/60)},[k,n]);
 const t0=Date.now();const read=()=>p.evaluate(()=>{const r=document.querySelector('#ride');return [r.className,+getComputedStyle(r).opacity,r.innerText.replace(/\n/g,' | ')]});
 const seen=[];for(const at of [400,2600,3300,4100]){await p.waitForTimeout(Math.max(0,at-(Date.now()-t0)));seen.push([Date.now()-t0,...await read()]);if(at===400){await p.evaluate(()=>{const G=window.game;for(let i=0;i<30;i++)G.frame(1/60);window.draw=true;G.frame(1/60);window.draw=false});await p.screenshot({path:S+'nm-'+k+'.jpg',type:'jpeg',quality:86})}}
 console.log(k,JSON.stringify(seen))}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
