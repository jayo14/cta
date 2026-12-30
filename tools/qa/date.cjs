// the clock, the date on the screen, a night's sleep, and the story moving on to a later date
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},110000);const S='shots/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:620}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});
await p.goto('http://localhost:5173/?autostart&q=low&gender=male');await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';window.run=(s)=>{for(let i=0;i<s*20;i++)G.frame(0.05)};window.st=()=>JSON.stringify({day:G.day,h:G.env.hourString,shown:document.querySelector('#date').textContent+' '+document.querySelector('#time').textContent,m:G.story.mission?.id,si:G.story.si,do:G.story.step?.do,passing:G.passing,fade:document.querySelector('#fade').textContent})});
const say=async(l)=>console.log(l,await p.evaluate(()=>window.st()));const shot=async(n)=>{await p.evaluate(()=>{window.draw=true;window.game.frame(0.02);window.game.frame(0.02);window.draw=false});await p.screenshot({path:S+n+'.jpg',type:'jpeg',quality:86})};
await say('start');await shot('d0');
await p.evaluate(()=>{const G=window.game;G.env.time=23.98;window.run(4)});await say('past midnight');
await p.evaluate(()=>{const G=window.game;G.passTime(6);});await p.waitForTimeout(1700);await p.evaluate(()=>window.run(1));await say('six hours on');
await p.evaluate(()=>{const G=window.game;G.passTime(20);});await p.waitForTimeout(1700);await p.evaluate(()=>window.run(1));await say('twenty more (past midnight)');
// into the first bag: the date step
await p.evaluate(()=>{const G=window.game,S=G.story.constructor;const list=G.story.missions;G.story.mi=2;G.story.si=0;G.story.flags.add('housed');G.story.enter();window.run(7)});await say('asked for');
await p.waitForTimeout(1500);await p.screenshot({path:S+'d1.jpg',type:'jpeg',quality:86});await say('in the dark');
await p.waitForTimeout(3000);await p.evaluate(()=>window.run(6));await say('after');await shot('d2');
await p.evaluate(()=>window.run(8));await say('later');await p.evaluate(()=>window.game.toggleBook());await shot('d3');
console.log(await p.evaluate(()=>JSON.stringify(window.game.save())+' '+localStorage.length+' '+Object.keys(localStorage).map(k=>{try{const d=JSON.parse(localStorage[k]);return k+':'+d.day+'/'+d.time}catch{return k}}).join(' ')));
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
