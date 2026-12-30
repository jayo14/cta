// loudness (RMS, dB) of each layer of the soundscape, rendered offline: node sound.cjs
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},80000);
const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,300))});
await p.goto('http://localhost:5173/zz-lab.html').catch(()=>{});
const out=await p.evaluate(async()=>{
 const {Soundscape}=await import('/src/core/Soundscape.ts');const rows=[];
 const db=x=>(20*Math.log10(Math.max(1e-6,x))).toFixed(1);
 async function run(name,secs,hour,crowd,gen,weather,after){
  const real=new OfflineAudioContext(2,44100*secs,44100);const ctx=new Proxy(real,{get(t,k){if(k==='state')return 'running';const v=t[k];return typeof v==='function'?v.bind(t):v}});
  const s=new Soundscape({ctx,bus:{ambience:real.destination}});s.start();Object.assign(s.weather,weather);s.update(0.25,hour,crowd,gen,0);
  // gains reach their targets over a second or so: measured from 3 s on
  after?.(s);const buf=await real.startRendering(),L=buf.getChannelData(0);let q=0,n=0,z=0,pk=0;const a=Math.floor(44100*Math.min(3,secs-1));for(let i=a;i<L.length;i++){q+=L[i]*L[i];n++;pk=Math.max(pk,Math.abs(L[i]));if((L[i]>0)!==(L[i-1]>0))z++}
  rows.push(name.padEnd(26)+' rms '+db(Math.sqrt(q/n))+' dB  peak '+pk.toFixed(2)+'  crossings/s '+Math.round(z/(n/44100)));
 }
 await run('noon, empty',6,12,0,null,{});await run('noon, crowd 12',6,12,12,null,{});await run('night crickets',6,23,0,null,{});await run('generator at 8 m',6,12,0,[8,0],{});
 for(const [n,w] of [['drizzle',{rain:.25,wind:.2,wet:1}],['rain',{rain:.6,wind:.35,wet:1}],['storm',{rain:1,wind:1,wet:1}],['storm in a room',{rain:1,wind:1,wet:1,roof:1}],['storm in a car',{rain:1,wind:1,wet:1,roof:.6}],['wind only',{rain:0,wind:1}]])await run(n,6,12,0,null,w);
 await run('night after rain',6,23,0,null,{wet:1});
 const line=(from,to)=>{const at=[];for(let i=0;i<=300;i++)at.push((Math.random()-.5)*40,700+(Math.random()-.5)*40,from+(to-from)*i/300);return [{at,power:1}]};
 for(const [n,a,z] of [['thunder 0.6 km',300,2500],['thunder 2 km',1900,4000],['thunder 4 km',3900,6000]])await run(n,20,12,0,null,{},s=>s.thunder(line(a,z)));
 const mod=await import('/src/core/Soundscape.ts');for(const [n,a,z] of [['near',300,2500],['2 km',1900,4000],['4 km',3900,6000]]){const {sound,wait}=mod.thunder(22050,line(a,z));const e=[];
  for(const [f0,f1] of [[20,45],[45,90],[90,180],[180,400],[400,1000],[1000,4000],[4000,10000]]){const o=new OfflineAudioContext(1,sound[0].length,22050),bf=o.createBuffer(1,sound[0].length,22050);bf.copyToChannel(sound[0],0);const s=o.createBufferSource();s.buffer=bf;let x=s;for(const [t,f] of [['highpass',f0],['highpass',f0],['lowpass',f1],['lowpass',f1]]){const q=o.createBiquadFilter();q.type=t;q.frequency.value=f;x=x.connect(q)}x.connect(o.destination);s.start();const r=(await o.startRendering()).getChannelData(0);let q=0;for(const v of r)q+=v*v;e.push(f0+'-'+f1+':'+db(Math.sqrt(q/r.length)))}
  const L=sound[0],sec=[];for(let k=0;k+22050<=L.length;k+=22050){let q=0;for(let i=k;i<k+22050;i++)q+=L[i]*L[i];sec.push(db(Math.sqrt(q/22050)))}rows.push('thunder '+n+' wait '+wait.toFixed(1)+' s  bands '+e.join('  ')+'\n    second by second '+sec.join(' '))}
 return rows.join('\n')});console.log(out);await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
