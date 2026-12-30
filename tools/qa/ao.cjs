// is the picture there with all passes on? node ao.cjs PORT QUALITY PREFIX  (pictures with and without ambient occlusion)
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},115000);const S='shots/';
const [port,q,pre]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:900,height:506}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:'+port+'/?autostart&weather=clear&hour=11&q='+q);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.R=R;window.draw=false;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';const q=G.player.position;window.eye=new THREE.Vector3(q.x,q.y+1.6,q.z)});
const views=[[[-0.9,-0.02,0.2],50],[[0.9,-0.02,-0.3],55]];
for(const mode of ['all','noao','nobloom'])for(const [i,[look,fov]] of views.entries()){
 console.log(mode+i,await p.evaluate(([look,fov,mode])=>{const G=window.game;if(G.r.ao)G.r.ao.enabled=mode!=='noao';const e=window.eye;G.cam.photo={pos:e.clone(),look:e.clone().add(new THREE.Vector3(...look)),fov};if(mode==='nobloom'&&G.r.fx.bloom)G.r.fx.bloom.intensity=0;for(let i=0;i<2;i++)G.frame(0.02);G.r.nextCheck=1e9;window.draw=true;const t=performance.now();G.frame(0.02);G.frame(0.02);const gl=G.r.renderer.getContext(),px=new Uint8Array(4);let sum=0;for(let i=1;i<=4;i++)for(let j=1;j<=3;j++){gl.readPixels(gl.drawingBufferWidth*i/5|0,gl.drawingBufferHeight*j/4|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);sum+=px[0]+px[1]+px[2]}const ms=(performance.now()-t)/2;window.draw=false;return JSON.stringify({sum,ms:Math.round(ms),ao:!!G.r.ao,bloom:G.r.hasBloom})},[look,fov,mode]));
 await p.screenshot({path:S+pre+mode+i+'.jpg',type:'jpeg',quality:88})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
