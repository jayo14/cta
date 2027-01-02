// story.cjs gender [pick] [until-mission] : plays the story in the real game with key presses; FRIENDS=1 does the side jobs, CHOICE='{title:n}' picks
const {chromium}=require('playwright');(async()=>{const [g,pick='1',stop='zz',out='']=process.argv.slice(2);const T0=Date.now();
setTimeout(()=>{console.log('HARD STOP');process.exit(1)},(+process.env.MAX||170)*1000+15000);const b=await chromium.launch({args:process.env.GPU?['--use-gl=angle','--use-angle=gl-egl','--ignore-gpu-blocklist','--enable-gpu']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+process.env.W||480,height:+process.env.H||270}});
p.on('pageerror',e=>console.log('ERR',(e.stack||e.message).slice(0,1800)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,160))});
if(process.env.SAVE)await p.addInitScript(()=>0);
const SH='shots/';let sn=0;
const step=async(name,ms=0)=>{if(ms)await p.waitForTimeout(ms);await p.evaluate(()=>{if(window.game){window.draw=true;game.frame(1/60);game.frame(1/60)}}).catch(()=>0);await p.screenshot({path:`${SH}flow${sn}.jpg`,type:'jpeg',quality:88});await p.evaluate(()=>{if(window.game)window.draw=false}).catch(()=>0);console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s] shot${sn} ${name}`);sn++};
await p.goto('http://localhost:5173/?q='+(process.env.Q||'medium'));
await step('loading screen, studio logo',2500);
await p.waitForSelector('.f-start:not([hidden])',{timeout:220000});
console.log('   loaded: '+await p.textContent('#f-step').catch(()=>'')); await step('campus is open');
await p.click('.f-start'); await p.waitForSelector('.f-menu button',{timeout:20000}); await step('title page',700);
await p.click('[data-new],[data-go]'); await p.waitForSelector('[data-g]',{timeout:20000}); await step('pick your student',900);
console.log('   leads: '+(await p.$$eval('[data-g]',e=>e.map(x=>x.querySelector('b')?.textContent+' / '+x.dataset.g).join(' | '))));
await p.click(`[data-g="${g}"]`);
await p.waitForFunction(()=>window.game?.frames>4&&window.game.story,null,{timeout:120000});
for(const [t,label] of [[1500,'opening scene'],[7000,'opening scene'],[7000,'opening scene'],[7000,'opening scene']]) await step(label,t);
await p.evaluate(()=>{const G=window.game;let n=0;while(G.flow==='opening'&&n++<900)G.advance(1/15);return G.flow});
await step('in the game',500);
console.log('   flow after opening: '+await p.evaluate(()=>window.game.flow+' | mission '+(window.game.tale?.mission?.id||'-')));
await p.evaluate(([pick,start,shots,bad,choice,friends])=>{const G=window.game;window.log=[];window.bad=bad;const R=G.r.render.bind(G.r);window.draw=!!shots;G.r.render=d=>{if(window.draw)R(d)};window.press=k=>{G.input.pressed.add(k);G.advance(1/60)};
 window.tp=(x,z,y=0.3)=>{const v=G.player.vehicle;if(v){v.body.setTranslation({x,y:1,z},true);v.body.setLinvel({x:0,y:0,z:0},true);v.body.setAngvel({x:0,y:0,z:0},true);v.body.setRotation({x:0,y:0,z:0,w:1},true)}else G.player.teleport(new THREE.Vector3(x,y,z),0)};
 const M=G.story.missions.findIndex(m=>m.id===start);if(M>0){G.doneMissions=G.story.missions.slice(0,M).map(m=>m.id);G.savedStory={mission:start,step:0,flags:['housed','student','saw-ch2'],tips:0};G.day=1;G.env.time=10;G.money=9000;G.setupStory();G.school.since=1}
 const N=G.hud.notify.bind(G.hud);G.hud.notify=(t,m)=>{log.push('   · '+t.replace(/<[^>]+>/g,''));N(t,m)};
 window.sides=new Set();window.turn=()=>{if(G.side)sides.add(G.sidePerson.id);const s=G.tale,st=s.step,busy=G.hallBusy||G.roomBusy;if(G.story.finished&&!G.side)return 'done';if(G.flow==='busted'||G.flow==='wasted'){G.advance(1);return}
  if(G.wanted.level)G.wanted.clear();G.sapa=Math.max(G.sapa,.5);if(busy){G.advance(.2);return 'wait'}
  if(G.boarding.busy){G.advance(.2);return} // still walking to the door or climbing in: moving them now would undo it
  if(G.flow==='hall'){const h=G.inHall;if(h.exam){if(h.results){log.push('RESULT avg '+h.results.average+' passed '+h.passed);window.bad=false;press('KeyE')}else if(h.intro)press('Enter');else{const q=h.exam.question;press('Digit'+((window.bad?(q.a+1)%4:q.a)+1))}}else if(h.asking&&h.asking.picked===undefined)press('Digit'+(h.asking.a+1));else{G.advance(.5);press('Enter')}return}
  if(s.ringing){press('KeyE');return}
  if(G.roomMenu){const n=G.roomMenu.items.length,c=window.choice[G.roomMenu.title];if(G.roomMenu.story)log.push('   ? '+G.roomMenu.title+': '+G.roomMenu.items.map(i=>i.label+(i.right==='Locked'?' [locked]':'')).join(' | '));press('Digit'+Math.min(c??+pick,n));if(G.roomMenu)press('Digit'+n);if(G.roomMenu)press('Digit2');return}
  if(s.phase!=='lines'&&st){const P=r=>G.place(r);
   const out=()=>{if(G.inRoom){G.leaveRoom();G.advance(.8);return true}};
   if(window.friends&&!G.side&&G.story.free){const w=G.waiting();if(w.length){if(out())return 'wait';const q=P(w[0].at).spot;if(G.player.vehicle)G.player.exitVehicle(G.scene);tp(q.x+1.4,q.z);G.advance(.4);press('KeyE');if(!G.side){window.miss=(window.miss||0)+1;if(window.miss<4)log.push('NO SIDE '+w[0].id+' d='+Math.hypot(G.player.position.x-q.x,G.player.position.z-q.z).toFixed(1)+' '+st?.do)}else return}}
   switch(st.do){case 'go':case 'talk':case 'hand':if(out())return 'wait';if(!G.player.vehicle||st.do!=='talk'){const q=P(st.at).spot;if(G.player.vehicle)G.player.exitVehicle(G.scene);tp(q.x+1.4,q.z)}else G.player.exitVehicle(G.scene);G.advance(.3);if(st.do==='talk')press('KeyE');break;
   case 'use':if(st.at==='room'){if(!G.inRoom){enter();return 'wait'}G.advance(.1);press('KeyE')}else{const q=P(st.at).spot;tp(q.x+1,q.z);G.advance(.2);press('KeyE')}break;
   case 'eat':{const q=P('cafeteria');tp(q.spot.x,q.spot.z);G.advance(.1);const n=G.money;press('KeyE');if(s.step===st){tp(q.spot.x+4,q.spot.z+4);G.advance(.1);press('KeyE')}break}
   case 'enter':enter();return 'wait';
   case 'until':if(!G.inRoom){enter();return 'wait'}if(!G.roomBusy){press('KeyE');press('Digit1');G.advance(2)}break;
   case 'hours':out();G.advance(.1);G.env.time=(G.env.time+1)%24;break;
   case 'lectures':{if(out())return 'wait';const n=G.school.next(G.day,G.env.time);if(n.day>G.day||n.slot.hour-G.env.time>4){G.env.time=(G.env.time+1)%24;break}const q=P(n.slot.at).spot;tp(q.x+1,q.z);G.advance(.1);press('KeyE');return 'wait'}
   case 'drive':{const v=G.freeKeke();if(!v){const q=P(st.at);if(!q){log.push('NO KEKE PLACE')}else{if(G.player.vehicle)G.player.exitVehicle(G.scene);tp(q.road.x,q.road.z)}window.nk=(window.nk||0)+1;if(window.nk%20===0)log.push('NO KEKE x'+window.nk);G.advance(1);break}tp(v.position.x+1.6,v.position.z);G.advance(.1);press('KeyF');G.advance(.3);break}
   case 'drop':{const q=P(s.phase==='ride'?st.to:st.from).road;tp(q.x,q.z);G.advance(1.5);break}
   case 'tail':{const a=G.stage.actor(st.who);if(!a){G.advance(.1);return 'wait'}const r=a.h.root.position,y=a.h.yaw;const T=G.stage.tail;if(T&&T.started&&!T.ff&&T.pause>0){T.ff=1;T.i=T.path.length-1;r.copy(T.path[T.i-1])}if(T&&T.started){tp(r.x-Math.sin(y)*(T.pause>0?-28:14),r.z-Math.cos(y)*(T.pause>0?-28:14))}else tp(r.x+12,r.z+3);G.advance(.25);break}
   case 'exam':{if(out())return 'wait';if(!s.examOpen){G.env.time=(G.env.time+1)%24;break}const q=P('exam').spot;tp(q.x+1,q.z);G.advance(.1);press('KeyE');return 'wait'}
  }}G.advance(.5)};
 window.enter=()=>{const h=G.myHostel(),q=G.place('room').spot;const [x,z]=[q.x,q.z];let best=1e9,bx=x,bz=z;const P=h.pts;for(let i=0;i<P.length;i++){const [ax,az]=P[i],[cx,cz]=P[(i+1)%P.length],dx=cx-ax,dz=cz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));const a=ax+dx*t,b=az+dz*t,d=Math.hypot(x-a,z-b);if(d<best){best=d;bx=a;bz=b}}const d=Math.max(best,.1),k=1.4/d;tp(bx+(x-bx)*k,bz+(z-bz)*k);G.advance(.1);press('KeyE')};
window.choice=choice;window.friends=friends;
},[pick,process.env.START||'',out,!!process.env.BAD,JSON.parse(process.env.CHOICE||'{}'),!!process.env.FRIENDS]);
let last='',lastAt=Date.now(),n=0;for(;n<4000;n++){const r=await p.evaluate(()=>{const G=window.game,t0=performance.now();let r;for(let i=0;i<40&&performance.now()-t0<250;i++){r=turn();if(r)break;if(window.key!==G.tale.si+G.tale.phase){window.key=G.tale.si+G.tale.phase;break}}
 const s=G.tale,st=s.step;return {r,m:s.mission?.id,k:st&&`${s.mission.id} ${s.si} ${st.do} ${s.phase==='ride'?'ride':''}`,money:G.money,day:G.day,h:G.env.hourString,log:log.splice(0),att:G.school.total,tail:G.stage.tail&&{i:G.stage.tail.i,n:G.stage.tail.path.length,len:G.stage.tail.path.reduce((a,p,i,l)=>i?a+p.distanceTo(l[i-1]):0,0)|0,started:G.stage.tail.started,st:JSON.stringify(G.stage.tailState(G.player.position,false)),bad:G.stage.tail.path.filter(p=>[3,4,5].includes(G.world.grid.get(p.x,p.z))).length},t:G.simTime,obj:(G.hud.el.objective.style.display==='none'?'':G.hud.el.objective.innerText.replace(/\n/g,' '))}});
 r.log.forEach(l=>console.log(l));if(r.k!==last){last=r.k;lastAt=Date.now();console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s] ${r.k} ₦${r.money} day${r.day} ${r.h} att${r.att} | ${r.obj}`)}
 if(r.tail&&n%25===0)console.log('T',r.t.toFixed(0),JSON.stringify(r.tail));if(Date.now()-lastAt>120000){console.log('STUCK at '+r.k+' '+await p.evaluate(()=>{const G=game,q=G.player,v=G.freeKeke();return JSON.stringify({flow:G.flow,phase:G.tale.phase,at:q.position.toArray().map(Math.round),state:q.state,riding:q.vehicle?.spec.kind,boarding:G.boarding.stage,menu:G.roomMenu?.title,keke:v&&v.position.toArray().map(Math.round),inRoom:!!G.inRoom,hour:G.env.time})}));break}
 if(r.r==='done'){console.log('ACT DONE',r.money,'day',r.day);break}if(r.m===stop)break;if(Date.now()-T0>(+process.env.MAX||170)*1000){console.log('TIMEOUT');break}if(r.r==='wait')await p.waitForTimeout(120)}
console.log(await p.evaluate(()=>JSON.stringify({res:game.school.results&&{g:game.school.results.gpa,a:game.school.results.average},flags:[...game.story.flags],done:game.story.done?.length,sides:[...sides],tailLeft:!!game.stage.tail,waypoint:!!game.waypoint,save:Object.keys(JSON.parse(localStorage['cta.save.v1']||'{}')).length})));
await step('first mission finished');await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,2600).replace(/http:..localhost:5173./g,''));process.exit(1)})
