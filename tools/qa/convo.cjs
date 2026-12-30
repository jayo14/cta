// convo.cjs LEAD ENDING(1|2|3) CHEF(1|2) : plays the convocation in the real game and takes one picture for every line
const {chromium}=require('playwright');(async()=>{const [g,end='1',chef='1']=process.argv.slice(2),T0=Date.now(),S='shots/cg/';const sec=()=>((Date.now()-T0)/1000).toFixed(0);
setTimeout(()=>{console.log('HARD STOP');process.exit(1)},(+process.env.MAX||230)*1000);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+process.env.W||960,height:+process.env.H||540}});
p.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,200))});
await p.goto('http://localhost:5173/?autostart&q='+(process.env.Q||'low')+'&gender='+g);await p.waitForFunction(()=>window.game?.frames>4&&window.game.story,null,{timeout:90000});console.log('loaded',sec());
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.render=d=>{if(window.draw)R(d)};window.said=[];const sub=G.hud.subtitle.bind(G.hud);G.hud.subtitle=(w,t,ms)=>{said.push([w,t,ms]);sub(w,t,ms)};const card=G.hud.missionCard.bind(G.hud);G.hud.missionCard=(...a)=>{said.push(['CARD',a.join(' / '),4000]);card(...a)};
 const ids=G.story.missions.map(m=>m.id),i=ids.indexOf('convocation');G.doneMissions=ids.slice(0,i);G.savedStory={mission:'convocation',step:2,flags:['housed','student','saw-ch2','saw-ch3','saw-ch4','lucas-trust','ally-muna','bright-trust','friend-trust','ally-femi'],tips:0};G.day=300;G.env.time=9;G.setupStory();
 const q=G.place('MULTIPURPOSE HALL').spot;G.player.teleport(new THREE.Vector3(q.x,0.3,q.z),q.yaw);});
await p.waitForFunction(()=>window.game.convocation&&!window.game.setBusy,null,{timeout:60000,polling:200});console.log('in the hall',sec());
let n=0;const shot=async(name)=>{await p.evaluate(()=>{window.draw=true;window.game.frame(0.001);window.draw=false});await p.screenshot({path:S+`${g}-${end}-${String(n).padStart(2,'0')}-${name}.jpg`,quality:80,type:'jpeg'});n++};
const run=(secs)=>p.evaluate(s=>{for(let i=0;i<s*15;i++)window.game.frame(1/15)},secs);
for(let k=0;k<60;k++){const st=await p.evaluate(()=>{const G=window.game;return {menu:G.roomMenu?.title,items:G.roomMenu?.items.map(i=>i.label+(i.right?' ['+i.right+']':'')),phase:G.tale.phase,flow:G.flow,step:G.tale.step?.do,said:said.splice(0),h:G.env.hourString,day:G.day,busy:G.setBusy}});
 for(const [w,t,ms] of st.said)console.log(`[${sec()}] ${w??'-'}: ${t} (${ms})`);
 if(st.said.length&&st.flow==='set'){await run(Math.min(2.6,(st.said.at(-1)[2]||3000)/1700));await shot(st.said.at(-1)[1].slice(0,14).replace(/[^a-z]/gi,''));await p.evaluate(()=>window.game.tale.hurry());await run(0.2);continue}
 if(st.menu){await run(2);await shot('menu');console.log('MENU',st.menu,st.items.join(' | '));const pick=st.menu==='Chef'?chef:end;await p.evaluate(k=>{window.game.input.pressed.add('Digit'+k);},pick);await run(0.2);continue}
 if(st.flow==='play'&&!st.busy){await run(st.said.length?2.5:1);if(st.said.length){await shot('out')}console.log('OUT',st.h,'day',st.day,st.step??'(finished)');if(!st.step||k>56)break;await p.evaluate(()=>window.game.tale.hurry());continue}
 await run(0.3)}
await run(1);console.log(await p.evaluate(()=>JSON.stringify({flags:[...window.game.story.flags].filter(f=>/^(end|chef)/.test(f)),done:window.game.story.finished,flow:window.game.flow,world:window.game.world.group.visible,sun:window.game.env.tune.sun,cls:document.body.className,mem:window.game.r.renderer.info.memory})));
console.log('done',sec());await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,1500));process.exit(1)})
