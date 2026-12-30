// what is under a pixel of the driver's view: node hit.cjs PORT KIND x,y x,y ...
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},110000);
const [port,kind,...px]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));
await p.goto('http://localhost:'+port+'/?autostart&q=low&gender=male&weather=clear&hour=16');await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(([k,px])=>{const G=window.game;window.G=G;const R=G.r.render.bind(G.r);G.r.render=()=>{};G.traffic.enabled=false;
 G.player.teleport(new THREE.Vector3(G.world.spawn.x+9,0.3,G.world.spawn.z+3),0);for(let i=0;i<10;i++)G.frame(1/60);const at=G.player.position;const v=G.spawnVehicle(k,at.x+1.9,at.z,0);
 for(let i=0;i<20;i++)G.frame(1/60);G.input.pressed.add('KeyF');for(let i=0;i<60;i++)G.frame(1/60);G.cam.drive.set('driver');for(let i=0;i<40;i++)G.frame(1/60);
 const c=G.r.camera;c.updateMatrixWorld();v.root.updateMatrixWorld(true);const out=[];
 for(const s of px){const [x,y]=s.split(',').map(Number);const r=new THREE.Raycaster();r.setFromCamera(new THREE.Vector2(x/480-1,1-y/270),c);r.near=0.05;
  const hits=r.intersectObject(v.root,true).slice(0,6).map(h=>{const m=h.object.material,l=v.root.worldToLocal(h.point.clone());return (m.name||m.type)+(h.object.parent?.name?'/'+h.object.parent.name:'')+' #'+(m.color?.getHexString?.()??'')+' side'+m.side+' ['+l.toArray().map(n=>n.toFixed(3)).join(' ')+'] f'+(h.face?h.face.normal.toArray().map(n=>n.toFixed(1)).join(','):'')});
  out.push(s+'\n   '+hits.join('\n   '))}
 return out.join('\n')},[kind,px]));
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
