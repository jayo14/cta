// students on the campus avenue in some weather: node people.cjs PORT PREFIX QUALITY WEATHER HOUR [DIST] [FOV]
const {chromium}=require('playwright');(async()=>{setTimeout(()=>{console.log('STOP');process.exit(1)},115000);const S='shots/';
const [port,pre,q,kind,hour,dist='7',fov='34']=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:620}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,500)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,700))});
await p.goto('http://localhost:'+port+'/?autostart&q='+q);await p.waitForFunction(()=>window.game?.frames>3&&window.game.story,null,{timeout:90000});
console.log(await p.evaluate(async([kind,hour,dist,fov])=>{const G=window.game,R=G.r.render.bind(G.r);window.draw=false;G.r.nextCheck=1e9;G.r.render=d=>{if(window.draw)R(d)};document.querySelector('#clicktoplay').style.visibility='hidden';
 G.tryWeather(kind);G.env.time=+hour;G.lastHour=+hour;
 let best=null;const W=G.world,g=W.roads;g.edges.forEach((e,i)=>{const a=g.nodes[e.a],b=g.nodes[e.b];if(!W.isInCampus((a.x+b.x)/2,(a.z+b.z)/2))return;if(!best||e.len>best.l)best={i,l:e.len,a:[a.x,a.z],b:[b.x,b.z],w:e.width}});
 const {a,b}=best,u=[(b[0]-a[0])/best.l,(b[1]-a[1])/best.l],yaw=Math.atan2(-u[0],-u[1]);
 for(let k=0;k<40&&G.npcs.filter(n=>n.ready).length<7;k++)await new Promise(r=>setTimeout(r,100));
 const who=G.npcs.filter(n=>n.ready&&!n.post).slice(0,7),side=[u[1],-u[0]];
 // camera on the pavement, people come towards it
 const eye=new THREE.Vector3(a[0]+u[0]*20+side[0]*5.2,1.55,a[1]+u[1]*20+side[1]*5.2);
 G.player.teleport(new THREE.Vector3(eye.x-u[0]*3,0.3,eye.z-u[1]*3),0);G.player.humanoid.root.traverse(o=>{if(o.isMesh)o.visible=false});
 const place=()=>who.forEach((n,i)=>{if(n.state==='gone')return;const d=+dist+1.5+[0,1.4,2.6,4.2,5.2,7,9][i],s=[-0.9,0.7,-0.1,1.1,-1.0,0.3,-0.5][i]+5.2;n.body.teleport(new THREE.Vector3(a[0]+u[0]*(20+d)+side[0]*s,0.25,a[1]+u[1]*(20+d)+side[1]*s));n.humanoid.yaw=yaw;n.state='walk';n.goal=null;n.edge=best.i;n.toNode=g.edges[best.i].a;n.side=1;n.stuck=0;n.leaving=false});
 who.forEach((n,i)=>{n.caught.has=['umbrella','book','umbrella',null,'umbrella','book','umbrella'][i];n.caught.seed=[0.1,0.3,0.6,0.5,0.8,0.7,0.95][i];n.caught.by=0.1});
 G.cam.photo={pos:eye,look:eye.clone().add(new THREE.Vector3(u[0],-0.03,u[1])),fov:+fov};G.world.foliage.update(0,eye,true);
 place();for(let i=0;i<30;i++){G.env.time=+hour;if(i<22)place();G.frame(1/30)}
 G.env.time=+hour;window.draw=true;G.frame(0.02);window.draw=false;return JSON.stringify({n:G.npcs.length,want:G.pedestrians,who:who.map(n=>[n.humanoid.currentName,n.caught.has,n.female?'f':'m'].join(' '))})},[kind,hour,dist,fov]));
await p.screenshot({path:S+pre+'.jpg',type:'jpeg',quality:90});await b.close();process.exit(0)})().catch(e=>{console.log('FAIL',e.message.slice(0,900));process.exit(1)})
