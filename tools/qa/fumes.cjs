// smoke, fire and an explosion in the lab: node fumes.cjs PORT PREFIX [day|night] CASE[,CASE] -> shots/PREFIX-CASE-T.jpg
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},100000);const S='shots/';
const [port,pre,when='day',cases='haze,soot,fire,blast']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:800,height:500}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('CON',m.text().slice(0,900))});
await p.goto('http://localhost:'+port+'/zz-lab.html');await p.waitForFunction(()=>window.lab?.ready,null,{timeout:60000});if(when==='night')await p.evaluate(()=>lab.night());
for(const c of cases.split(',')){await p.evaluate(()=>{lab.fumes.clear();lab.t=0;lab.box.visible=true});
 for(const t of c==='blast'?[0.034,0.1,0.25,0.5,1,2,3.5]:[3]){
  const n=await p.evaluate(([c,t])=>{const F=lab.fumes,H=1/60,e={x:0,y:1.25,z:1.7};F.wind.set(1.2,.4);
   while(lab.t<t){const f=lab.t;
    if(c==='haze')F.give('haze',e,H*11,{about:.25});
    if(c==='soot')F.give('soot',e,H*20,{about:.3});
    if(c==='fire'){F.give('flame',e,H*46,{about:.42});F.give('flame',{x:0,y:1.3,z:1.2},H*20,{about:.5,grow:.8});F.give('soot',{x:0,y:2,z:1.7},H*22,{about:.4});F.give('ember',e,H*9,{about:.4});F.fire(e,1.6*(.8+.2*Math.random()))}
    if(c==='blast'){if(f===0){lab.boom(F)}else if(f<6)lab.after(F,f,H)}
    lab.step(H);lab.t+=H}
   if(c==='fire')F.fire(e,1.6);if(c==='blast'&&t<6)F.fire({x:0,y:1.6,z:0},t<.6?14*(1-t):2.2);
   lab.shot(c==='blast'?[9,2.2,11]:[4.2,1.7,6],c==='blast'?[0,2.6,0]:[0,1.6,1],c==='blast'?50:45);return F.count},[c,t]);
  await p.screenshot({path:`${S}${pre}-${c}-${t}.jpg`,type:'jpeg',quality:88});console.log(c,t,n)}}
await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
