const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},100000);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:640,height:360}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));
await p.goto('http://localhost:'+process.argv[2]+'/?autostart&q=low&weather=clear&hour=15');await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(async()=>{const G=window.game,R=G.r.render.bind(G.r);G.r.nextCheck=1e9;G.r.render=()=>{};const run=async s=>{for(let i=0;i<s*60;i++){G.frame(1/60);if(i%20===19)await new Promise(r=>setTimeout(r,0))}};G.traffic.enabled=false;for(const v of [...G.vehicles])if(!v.driver)G.removeVehicle(v);
 const sp=G.world.spawn,v=G.spawnVehicle('suv',sp.x-9,sp.z+3,0,0x7a1f1f);await run(.5);const out=[];
 const o=v.root.localToWorld(new THREE.Vector3(5,.45,.3)),d=new THREE.Vector3(-1,0,0);const h=G.physics.raycast(o,d,20);const at=o.clone().addScaledVector(d,h.toi);
 out.push(['first',h.toi,h.collider.parent()?.handle,v.body.handle,at.toArray(),v.position.toArray(),h.collider.collisionGroups().toString(16)]);
 for(const g of [undefined,0x00020005]){const k=G.physics.raycast(at.clone().addScaledVector(d,-.15),d,.4,g,G.player.body.body);out.push(['again',g,k&&k.toi,k&&k.collider.parent()?.handle,k&&k.collider.collisionGroups().toString(16)])}
 out.push(['veh',v.body.numColliders(),[...Array(v.body.numColliders()).keys()].map(i=>v.body.collider(i).collisionGroups().toString(16)),G.player.body.body.collider(0).collisionGroups().toString(16)]);
 out.push(['strike',G.strikeVehicle(at,d,'shot'),v.health]);return JSON.stringify(out)}));await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
