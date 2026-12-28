# Bend the body until it agrees with its outline in every photo at once, with the landmarks cam.py placed in space, and with the measured size.
import json,sys,time,numpy as np,cam as K; from scipy.optimize import least_squares; from scipy.spatial import cKDTree
import carbody as _cb; from shape import S as SH; SRC=compile(open(_cb.__file__).read(),'carbody','exec'); C=json.load(open('cams.json')); PT=json.load(open('points.json')); CAR=json.load(open('car.json')); LM=np.array([PT[k] for k in CAR['on_skin']]); SIZE=CAR['size']
OUTL=[]                                                                                    # (camera, points, outward direction, along)
for k,segs in json.load(open('outline.json')).items():
    P=np.concatenate([np.array(s,float) for s in segs]); T=np.concatenate([np.gradient(np.array(s,float),axis=0) for s in segs]); T/=np.linalg.norm(T,axis=1,keepdims=True); N=np.stack([T[:,1],-T[:,0]],-1); mid=K.proj(np.array(C[k]),[0,0,.85])[0]
    N*=np.sign(((P-mid)*N).sum(1,keepdims=True)); OUTL.append((k,np.array(C[k]),P,N,T,.0025*C[k][6]/np.linalg.norm(C[k][:2])))       # last: px for 2.5 mm, to weigh near and far shots alike
def grid(f,u,v): U,V=np.meshgrid(u,v,indexing='ij'); return f(U.ravel(),V.ravel()).reshape(len(u),len(v),3)
def surf(adj):
    g={'ADJ':adj,'__name__':'carbody'}; exec(SRC,g); L=g['LEN']; low=grid(g['lower'],np.linspace(0,L,190),np.linspace(0,1,22)); gls=grid(g['glass'],np.linspace(0,g['GN'],80),np.linspace(0,1,10))
    dk=lambda x,k:np.stack([x,k*g['YE'](x),g['deck'](x,k*g['YE'](x))],-1); rf=lambda x,k:np.stack([x,k*g['RY'](x),g['roof'](x,k*g['RY'](x))],-1)
    return g,[low,gls,grid(dk,np.linspace(*g['LOOPX'],70),np.linspace(0,1,10)),grid(rf,np.linspace(*g['ROOFX'],40),np.linspace(0,1,10))]
CS=np.r_[[.04]*3,np.radians([.35,.35,.25]),.012,0,0]                                    # how far a camera may be nudged: metres, degrees, zoom
def nudge(c,d): d=d*CS[:7]; return np.r_[c[:6]+d[:6],c[6]*(1+d[6]),c[7:]]
def outline(P,D):
    P=np.r_[P,P*[1,-1,1]]; R=[]
    for (k,c,O,N,T,u),dc in zip(OUTL,D):
        c=nudge(c,dc); q=K.proj(c,P); d=q[None]-O[:,None]; m=np.abs((d*T[:,None]).sum(2))<20*u; h=np.where(m,(d*N[:,None]).sum(2),-1e3).max(1); R.append(np.where(h<-60,-60,h)/u*2.5)     # millimetres, roughly
    return R
def skin(S):
    P=[];N=[]
    for s in S[:2]: n=np.cross(np.gradient(s,axis=0),np.gradient(s,axis=1)); P.append(s.reshape(-1,3)); N.append(n.reshape(-1,3))
    P=np.concatenate(P); N=np.concatenate(N); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12; i=cKDTree(P).query(LM)[1]; return ((LM-P[i])*N[i]).sum(1)*1000
g0,_=surf({}); KEYS=[(k,len(v)) for k,v in g0['START'].items()]; SG=dict(PLAN=.03,Dside=.015,Dfrt=.03,Drear=.03,ZTOP=.03,ZBOT=.03,ZC=.03,BASE=.04,TOPL=.03,TOPZ=.02,ZR=.02)
def unpack(v):
    o={};i=0
    for k,n in KEYS: o[k]=v[i:i+n]*SG[k]; i+=n
    return o
NC=7*len(OUTL)
HUBS=[(i,np.array([[(1 if w=='f' else -1)*CAR['axle'],(CAR['track'][w!='f']+CAR['face']-.015)*p['side'],CAR['radius']]]),np.array(q['hub'])) for i,(k,*_) in enumerate(OUTL) for p in[json.load(open('photos.json'))['photos'][k]] for w,q in p.get('wheels',{}).items()]      # a camera may only move as far as the wheels it sees allow
def res(v,parts=False):
    D=v[-NC:].reshape(-1,7); v=v[:-NC]; adj=unpack(v); g,S=surf(adj); P=np.concatenate([s.reshape(-1,3) for s in S]); o=outline(P,D); l=skin(S); e=[]
    for loop in(g['plan'](np.linspace(0,g['LEN'],100)),g['_sh'][::20,:2]):                    # the outline and shoulder may not fold back or kink
        dl=np.diff(loop,axis=0); ln=np.linalg.norm(dl,axis=1)+1e-6; e.append(np.minimum(dl[:,0]/ln-.002,0)*6); da=np.diff(np.unwrap(np.arctan2(dl[:,1],dl[:,0]))); e+=[np.maximum(da,0)*6,np.maximum(-da-.13,0)*10]
    for w in('Dfrt','Drear'): q=g['START'][w][:,1]; e.append(np.maximum(-np.diff(q)[SH['lean_from']:],0)*300)   # above the bumper the skin only leans in
    yy=np.array([0,.15,.3,.45,.58]); sh=g['_sh'][:600]; bs=g['_b'](np.linspace(0,3.2,60)); e.append((np.interp(yy,bs[:,1],bs[:,0])-np.interp(yy,sh[:,1],sh[:,0])-SH['ledge'])*25)      # the tailgate runs on into the window with no shelf
    b=g['_b'](np.linspace(3.2,8,40)); m=g['YE'](b[:,0])-b[:,1]; e+=[np.maximum(.014-m,0)*250,np.diff(m,2)*60]                # the window stands inside the shoulder, by a steady ledge
    e+=[np.maximum(np.array([z for _,z in SH['clear']])-g['ZTOP'](np.array([x for x,_ in SH['clear']])),0)*300]                # the edge clears the tops of the tail lamps, the head lamps and the grille
    for w in('TOPL','BASE'): q=g['START'][w]; e+=[np.maximum(np.abs(q[0,0]-q[1,0]+.006)-.010,0)*np.array([200.]),np.maximum(np.abs(q[-1,0]-q[-2,0]-.012)-.014,0)*np.array([200.])]      # no peak on the centre line: a side photo only sees the furthest point
    e.append(np.maximum(g['Dside'](SH['sill']+np.array([0,.03,.06,.10,.14]))-np.array([.060,.050,.040,.030,.022]),0)*250)              # the sill tucks under a little, not a lot
    q=g['START']['TOPL'][:,2]; e.append(np.array([np.minimum(q[0]-q[1]-.001,0),np.maximum(q[0]-q[1]-.014,0),np.minimum(q[-1]-q[-2]-.001,0),np.maximum(q[-1]-q[-2]-.014,0),np.minimum(q[1]-q[2]-.002,0)])*300)      # the roof's ends arch up gently in the middle
    q=g['Dside'](np.linspace(*SH['lean'],30)); e+=[np.minimum(np.diff(q),0)*600,np.minimum(np.diff(q,2)+.0002,0)*1500]          # from the moulding up the doors lean in, ever faster: no groove under the windows
    zt=g['ZTOP'](np.linspace(*SH['doors'],24)); e.append(np.diff(zt,3)*900)                                                       # and their top edge runs without a wave
    zc=g['ZC'](np.linspace(*SH['bonnet'],21)); e.append(np.maximum(np.diff(zc,2),-.0003)*400)      # the bonnet only ever curves down
    zt=g['ZTOP'](np.linspace(SH['doors'][1]-.5,SH['bonnet'][1]+.1,18)); e+=[np.maximum(np.diff(zt)+.002,0)*150,np.diff(zt,2)*60]                        # the wing falls steadily to the lamp
    fr,re=P[:,0].max(),P[:,0].min(); size=([(fr-re-SIZE['length'])/.004,(fr-SIZE['front'])/.03] if 'length' in SIZE else [(fr-SIZE['front'])/.004,(re-SIZE['rear'])/.004])+[(P[:,1].max()-SIZE['half_width'])/.003]
    e.append(np.concatenate([(K.proj(nudge(OUTL[i][1],D[i]),W)[0]-h)/9 for i,W,h in HUBS]) if HUBS else np.zeros(1))
    curl=np.concatenate([np.diff(a/SG[k],2)*.9 for k,a in adj.items()])
    if parts: return o,l,size
    s=lambda x,c:np.sign(x)*np.minimum(np.abs(x),c)
    return np.r_[s(np.concatenate(o),140)/9,s(l,60)/10,size,v*.3,curl*.6,np.concatenate(e)*3,D.ravel()]
def jac(v):
    from multiprocessing import Pool
    r0=res(v); h=.02
    with Pool(4) as p: R=p.map(res,[v+h*np.eye(len(v))[i] for i in range(len(v))],chunksize=4)
    return (np.array(R)-r0).T/h
if __name__=='__main__':
    v=np.zeros(sum(n for _,n in KEYS)+NC); T=time.time()
    if 'on' in sys.argv: a=json.load(open('adj.json')); v=np.concatenate([np.array(a[k])/SG[k] for k,_ in KEYS]+[np.zeros(NC)])      # carry on from the last result
    r=least_squares(res,v,jac=jac,x_scale=1.,max_nfev=int(sys.argv[1]) if len(sys.argv)>1 else 12); o,l,z=res(r.x,True)
    print('%.0f s, %d numbers fitted'%(time.time()-T,len(v))); [print('  %-6s outline mm: mean %.0f, worst %.0f '%(k[0],np.abs(q).mean(),np.abs(q).max()),q.round().astype(int).tolist()) for k,q in zip(OUTL,o)]
    print('  landmarks off the skin, mm:',{k:int(round(x)) for k,x in zip(CAR['on_skin'],l)}); print('  size error',np.round(z,1).tolist())
    new={k:nudge(c,d).tolist() for (k,c,*_),d in zip(OUTL,r.x[-NC:].reshape(-1,7))}; print('  cameras nudged',r.x[-NC:].reshape(-1,7).round(1).tolist()); json.dump({**C,**new},open('cams.json','w')); json.dump(new['front'],open('cam_fit.json','w'))
    json.dump({k:np.round(a,4).tolist() for k,a in unpack(r.x).items()},open('adj.json','w'))
