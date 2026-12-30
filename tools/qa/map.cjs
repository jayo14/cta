// pictures of the map: node map.cjs PORT PREFIX 'JSON steps' [GENDER] [W] [H]; a step: {js?, mouse?:[x,y], click?:[x,y], wheel?:n, key?, wait?, shot?:name}
const {chromium}=require('playwright');(async()=>{const [PORT,PREFIX,STEPS,GENDER='male',W='1280',H='720']=process.argv.slice(2);setTimeout(()=>{console.log('STOP');process.exit(1)},140000);const S='shots/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+W,height:+H}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))console.log('CON',m.text().slice(0,300))});
await p.goto(`http://localhost:${PORT}/?autostart&q=low&gender=${GENDER}`);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';for(let i=0;i<20;i++)G.frame(0.05)});
for(const s of JSON.parse(STEPS)){if(s.js){const r=await p.evaluate(s.js);if(r!==undefined&&r!==null)console.log(s.shot??'',JSON.stringify(r))}
if(s.mouse)await p.mouse.move(...s.mouse);if(s.click){await p.mouse.move(...s.click);await p.mouse.down();await p.mouse.up()}if(s.right){await p.mouse.move(...s.right);await p.mouse.down({button:'right'});await p.mouse.up({button:'right'})}
if(s.drag){await p.mouse.move(s.drag[0],s.drag[1]);await p.mouse.down();await p.mouse.move((s.drag[0]+s.drag[2])/2,(s.drag[1]+s.drag[3])/2);await p.mouse.move(s.drag[2],s.drag[3]);await p.mouse.up()}
if(s.wheel)for(let i=0;i<Math.abs(s.wheel);i++){await p.mouse.wheel(0,s.wheel>0?-100:100);await p.waitForTimeout(40)}if(s.key)await p.keyboard.press(s.key);
await p.waitForTimeout(s.wait??500);if(s.shot)await p.screenshot({path:S+PREFIX+s.shot+'.png'})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
