// backpacks on every kind of body in the lab: node pack.cjs PORT PREFIX CLIP [ANGLE] [BAG]
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},115000);const S='shots/';
const [port,pre,clip='Idle_Loop',angle='150',bagArg='']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1500,height:760}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:'+port+'/zz-lab.html');await p.waitForFunction(()=>window.lab?.ready,null,{timeout:60000});
console.log(await p.evaluate(async([clip,angle,bagArg])=>{const L=window.lab,T=window.THREE;const {Humanoid}=await import('/src/actors/Humanoid.ts');const ph=await L.physics();
 const only=bagArg==='leads';const M=only?[]:['man_Casual','man_Casual2','man_Worker','man_Punk','man_Beach','man_Farmer','man_Suit'],F=only?[]:['woman_Casual','woman_Formal','woman_Worker','woman_Punk','woman_Adventurer','woman_Suit'];
 const all=only?['L:male','L:female','L:male','L:female','L:male','L:female','L:male','L:female']:[...M,...F],kinds=['slim','campus','cargo','leather'],out=[];
 for(let i=0;i<all.length;i++){const h=new Humanoid(ph);const lead=all[i].startsWith('L:')?all[i].slice(2):null,f=all[i].startsWith('w')||lead==='female';if(lead){const {MOVES}=await import('/src/anim/MoveSets.ts');await h.init('/assets/characters/protagonist/'+lead+'.glb',f?1.68:1.78,undefined,undefined,false,MOVES?.[lead])}else await h.init('/assets/characters/npc/'+all[i]+'.glb',f?1.66:1.76,new T.Color(0x9fb8d8),new T.Color(1,1,1),true);L.scene.add(h.root);
  const kind=lead?kinds[i>>1]:bagArg||kinds[i%4];await h.carry(kind,[0x2a4a7a,0x7a2a2a,0x3a5a3a,0x9a6a3a][kinds.indexOf(kind)%4],!lead,null);
  const per=only?8:7;h.root.position.set((i%per-(per-1)/2)*0.86+(i>=per?0.43:0),i>=per?-0:0,i>=per?0:0);if(i>=per)h.root.position.y=-2.05;h.yaw=+angle*Math.PI/180;h.play(clip,0);h.mixer.setTime(0.35);h.update(0.001);h.root.updateMatrixWorld(true);
  const w=h.worn;if(!w){out.push(all[i]+' NO BAG');continue}
  // where the bag is against the shoulders and the head joint, in the figure's own frame
  const m=w.mesh,v=new T.Vector3(),pos=m.geometry.attributes.position;const inv=h.root.matrixWorld.clone().invert();const si=m.geometry.attributes.skinIndex;const last=m.skeleton.bones.length-1;let lo=9,hi=-9;
  for(let k=0;k<pos.count;k++){if(si.getX(k)!==last)continue;v.fromBufferAttribute(pos,k);m.applyBoneTransform(k,v);v.applyMatrix4(m.matrixWorld).applyMatrix4(inv);lo=Math.min(lo,v.y);hi=Math.max(hi,v.y)}
  const y=b=>+h.root.worldToLocal(b.getWorldPosition(new T.Vector3())).y.toFixed(3);
  out.push(all[i]+' '+kind+' bag '+lo.toFixed(2)+'..'+hi.toFixed(2)+' arm joint '+y(h.map.upperarmL)+' neck '+y(h.map.neck)+' head '+y(h.map.head)+' hips '+y(h.map.hips))}
 L.floor.visible=false;L.key.shadow.bias=-0.0006;L.key.shadow.normalBias=0.03;L.key.shadow.mapSize.set(2048,2048);L.key.position.set(2,5,6);L.render([0,only?0.95:-0.1,only?7:7.6],[0,only?0.95:-0.1,0],only?26:32);return out.join('\n')},[clip,angle,bagArg]));
await p.screenshot({path:S+pre+'.jpg',type:'jpeg',quality:88});await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
