// every named place: does its spot stand in the open, clear of walls, and how far is the road?
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},100000);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:640,height:360}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));
await p.goto(`http://localhost:${process.argv[2]}/?autostart&q=low&gender=male`);await p.waitForFunction(()=>window.game?.frames>4&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(async()=>{const G=window.game,W=G.world,R=(await import('/src/physics/Physics.ts')).RAPIER,out=[];
 const refs=['gate','library','cafeteria','senate','room',...W.named.map(b=>b.name)];
 const hit=(x,z)=>{const s=new R.Capsule(0.5,0.3);let n='';G.physics.world.intersectionsWithShape({x,y:1.05,z},{x:0,y:0,z:0,w:1},s,c=>{n=c.shapeType()+'';return false},undefined,undefined);return n};
 for(const r of refs){const q=G.place(r);if(!q){out.push(r+' -> NONE');continue}const s=q.spot,ahead=[1.5,3,5].map(d=>hit(s.x+Math.sin(s.yaw)*d,s.z+Math.cos(s.yaw)*d)||'-').join('');
  out.push([r.slice(0,34).padEnd(34),`${s.x.toFixed(0)},${s.z.toFixed(0)}`.padEnd(10),'wall:'+(hit(s.x,s.z)||'no'),'ahead:'+ahead,'grid:'+W.grid.get(s.x,s.z),'road '+Math.hypot(q.road.x-s.x,q.road.z-s.z).toFixed(0)+' m',W.isInCampus(s.x,s.z)?'':'OUTSIDE'].join(' '))}
 const pl=G.player.position??G.player.pos;out.push('player '+JSON.stringify(W.spawn)+' hit '+hit(W.spawn.x,W.spawn.z));return out.join('\n')}));
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
