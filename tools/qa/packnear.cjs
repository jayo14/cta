// close look at a pack: node packnear.cjs PORT PREFIX CLIP TIME BAG who,who,who (L:male or npc file name) -> one picture per person: back, back-quarter, side, front
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},115000);const S='shots/';
const [port,pre,clip,time,bag,who]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1500,height:760}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:'+port+'/zz-lab.html');await p.waitForFunction(()=>window.lab?.ready,null,{timeout:60000});
for(const w of who.split(',')){
await p.evaluate(async([clip,time,bag,w])=>{const L=window.lab,T=window.THREE;const {Humanoid}=await import('/src/actors/Humanoid.ts');const {MOVE_SETS}=await import('/src/anim/MoveSets.ts');const ph=L.ph??=await L.physics();for(const h of L.hs??[])h.root.removeFromParent();L.hs=[];
 const lead=w.startsWith('L:')?w.slice(2):null,f=/^w|female/.test(lead??w);
 for(let i=0;i<4;i++){const h=new Humanoid(ph);if(lead)await h.init('/assets/characters/protagonist/'+lead+'.glb',f?1.68:1.78,undefined,undefined,false,MOVE_SETS[lead]);else await h.init('/assets/characters/npc/'+w+'.glb',f?1.66:1.76,new T.Color(0x9fb8d8),new T.Color(1,1,1),true);L.scene.add(h.root);L.hs.push(h);
  await h.carry(bag,{slim:0x2a4a7a,campus:0x7a2a2a,cargo:0x3a5a3a,leather:0x9a6a3a,tote:0x7a5230}[bag],!lead,null);h.root.position.set((i-1.5)*0.95,0,0);h.yaw=[Math.PI,Math.PI*0.78,Math.PI*0.5,0.12][i];h.play(clip,0);h.mixer.setTime(+time);h.update(0.001);h.root.updateMatrixWorld(true)}
 L.floor.visible=false;L.key.shadow.bias=-0.0006;L.key.shadow.normalBias=0.03;L.key.shadow.mapSize.set(2048,2048);L.key.position.set(2,5,6);L.render([0,1.2,6],[0,1.2,0],19)},[clip,time,bag,w]);
await p.screenshot({path:S+pre+'-'+w.replace(':','')+'.jpg',type:'jpeg',quality:88})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
