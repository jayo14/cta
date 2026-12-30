FOLLOW=1 W=1600 H=900 JS='JSON.stringify(G.vehicles.map(v=>[v.spec.kind,Math.round(v.position.x),Math.round(v.position.z)]).slice(0,14))+" bikes "+JSON.stringify(W.vendorPosts?.filter(p=>p.kind=="okada").slice(0,2))' node spotf.cjs $PORT ga high '[[-1096,2.2,-646,-1072,0.9,-622,50,10]]' &
E=$!
wait
