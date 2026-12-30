// the map later in the story: node mapst.cjs PORT PREFIX GENDER 'flags,comma' DAY HOUR
const {chromium}=require('playwright');(async()=>{const [PORT,PREFIX,GENDER,FLAGS,DAY,HOUR]=process.argv.slice(2);setTimeout(()=>{console.log('STOP');process.exit(1)},110000);const S='shots/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1280,height:720}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));
await p.goto(`http://localhost:${PORT}/?autostart&q=low&gender=${GENDER}`);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(([F,D,H])=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';
const s=G.story;for(const f of F.split(','))s.flags.add(f);s.mi=null;G.school.since=0;G.day=+D;G.env.time=+H;G.fogMap();G.job.set(null);for(let i=0;i<30;i++)G.frame(0.05);return JSON.stringify({housed:G.housed,day:G.day,h:G.env.time,signs:G.signs.map(q=>q.kind+':'+q.name+' | '+q.about),closed:[...G.closed]})},[FLAGS,DAY,HOUR]));
await p.keyboard.press('m');await p.waitForTimeout(1200);await p.screenshot({path:S+PREFIX+'0.png'});
const at=await p.evaluate(()=>{const G=window.game,q=G.signs.find(s=>s.kind==='person');if(!q)return null;const v=G.map.view;return [v.w/2+(q.x-v.x)*v.s,v.h/2+(q.z-v.z)*v.s]});if(at){await p.mouse.move(...at);await p.waitForTimeout(500);await p.screenshot({path:S+PREFIX+'1.png'})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
