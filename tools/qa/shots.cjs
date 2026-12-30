const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('HARD STOP');process.exit(1)},400000);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const open=async(q)=>{const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message));
 await p.goto('http://localhost:5173/?autostart&q=low&'+q);await p.waitForFunction(()=>window.game?.frames>30&&window.game.story,null,{timeout:120000});return p};
const what=process.argv[2];
if(what==='opening'){for(const g of ['male','female']){const p=await open('opening&gender='+g);let t=0;
 for(const [i,at] of [2,9,18,27,36].entries()){await p.evaluate(dt=>{const G=game;for(let k=0;k<Math.round(dt*10);k++)G.advance(.1)},at-t);t=at;await p.waitForTimeout(900);await p.screenshot({path:`o-${g}-${i}.jpg`,type:'jpeg',quality:70})}await p.close()}}
else{const p=await open('gender=female');
 const names=['Chidi','Halima','Tega','Muna','Ibk','Captain','Aisha','Femi','Mr. Lucas','Dr. Cole','Caretaker','Bright'];
 const refs=await p.evaluate(()=>{const G=game,E='COLLEGE OF ENGINEERING & TECHNOLOGY';return {Chidi:E+'#1',Halima:'COLLEGE OF APPLIED SOCIAL SCIENCES',Tega:'ART & INDUSTRIAL DESIGN STUDIOS',Muna:'library#2',Ibk:'ICT CENTRE#1',Captain:'COLLEGE OF ENVIRONMENTAL DESIGN & TECH',Aisha:'COLLEGE OF AGRICULTURE',Femi:'MULTIPURPOSE HALL#2','Mr. Lucas':'library','Dr. Cole':'BURSARY & ADMIN#2',Caretaker:'room',Bright:'cafeteria#1'}});
 for(const [i,n] of names.entries()){const info=await p.evaluate(async([n,ref])=>{const G=game,at=G.place(ref);if(!at)return 'NO PLACE '+ref;const s=at.spot,f={x:Math.sin(s.yaw),z:Math.cos(s.yaw)};
   G.player.teleport(new THREE.Vector3(s.x+f.x*5+f.z*2,0.3,s.z+f.z*5-f.x*2),0);G.env.time=14;await G.stage.stand(n,at,ref);
   G.cam.photo={pos:new THREE.Vector3(s.x+f.x*5,1.8,s.z+f.z*5),look:new THREE.Vector3(s.x,1.2,s.z),fov:50};for(let k=0;k<12;k++)G.advance(.1);return at.name+' grid '+G.world.grid.get(s.x,s.z)},[n,refs[n]]);
  console.log(n,'@',info);await p.waitForTimeout(700);await p.screenshot({path:`p-${String(i).padStart(2,'0')}.jpg`,type:'jpeg',quality:70})}
 await p.evaluate(()=>{game.cam.photo=null;const G=game;G.player.teleport(G.world.spawn,0);G.advance(.3);G.input.pressed.add('KeyM');G.advance(1/60);G.advance(.2)});await p.waitForTimeout(900);await p.screenshot({path:'map.jpg',type:'jpeg',quality:80})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,500));process.exit(1)});
