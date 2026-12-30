// the same shots in the real game with several strengths of face light and room light
const {chromium}=require('playwright');(async()=>{setTimeout(()=>process.exit(1),110000);const S='shots/cg/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:800,height:450}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));
await p.goto('http://localhost:5173/?autostart&q=low&gender=female');await p.waitForFunction(()=>window.game?.frames>4&&window.game.story,null,{timeout:90000});
await p.evaluate(()=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.render=d=>{if(window.draw)R(d)};G.wantSet={scene:'convocation'};document.querySelector('#clicktoplay').style.visibility='hidden'});
await p.waitForFunction(()=>window.game.convocation&&!window.game.setBusy,null,{timeout:60000,polling:200});
const cues=process.argv[2].split(','),sets=[[1,1,.12],[1.7,1,.12],[1.7,1.35,.3]];
for(const c of cues)for(const [i,[f,h,ibl]] of sets.entries()){await p.evaluate(([c,f,h,ibl])=>{const G=window.game,C=G.convocation;C.cut(c);G.env.tune.ibl=ibl;C.hall.group.traverse(o=>{if(o.isHemisphereLight){o.userData.i??=o.intensity;o.intensity=o.userData.i*h}});
 for(let i=0;i<20;i++)G.frame(1/15);C.fill.intensity*=f;window.draw=true;const I=C.fill.intensity;G.frame(0.001);C.fill.intensity=I;G.frame(0.001);window.draw=false},[c,f,h,ibl]);await p.screenshot({path:S+`f-${c}-${i}.jpg`,type:'jpeg',quality:85})}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
