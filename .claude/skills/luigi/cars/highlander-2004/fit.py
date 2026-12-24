import json,sys,time,numpy as np; from scipy.optimize import least_squares; import cam as K
SRC=compile(open('carbody.py').read(),'carbody','exec'); O=np.array(json.load(open('outline.json')),float); W,H=2416,1196
t=np.roll(O,-1,0)-np.roll(O,1,0); t/=np.linalg.norm(t,axis=1,keepdims=True); nrm=np.stack([t[:,1],-t[:,0]],-1)      # outward for a clockwise-on-screen outline
if ((O-O.mean(0))*nrm).sum(1).mean()<0: nrm=-nrm
def pts(adj):
    g={'ADJ':adj,'__name__':'carbody'}; exec(SRC,g); L=g['LEN']; S,T=np.meshgrid(np.linspace(0,L,150),np.linspace(0,1,24),indexing='ij'); a=g['lower'](S.ravel(),T.ravel())
    G,T=np.meshgrid(np.linspace(0,g['GN'],90),np.linspace(0,1,12),indexing='ij'); b=g['glass'](G.ravel(),T.ravel()); X=np.repeat(np.linspace(*g['LOOPX'],110),14); Y=np.tile(np.linspace(0,1,14),110)*g['YE'](X); c=np.stack([X,Y,g['deck'](X,Y)],-1)
    X=np.repeat(np.linspace(-1.98,.36,60),12); Y=np.tile(np.linspace(0,1,12),40)*g['RY'](X); d=np.stack([X,Y,g['roof'](X,Y)],-1); P=np.r_[a,b,c,d]
    # shape rules: the outline and the shoulder may not fold back, and must turn steadily rather than kink
    global RULE; e=[]
    for loop in(g['plan'](np.linspace(0,L,120)),g['_sh'][::16,:2]):
        dl=np.diff(loop,axis=0); ln=np.linalg.norm(dl,axis=1)+1e-6; e.append(np.minimum(dl[:,0]/ln-.004,0)*6); an=np.unwrap(np.arctan2(dl[:,1],dl[:,0])); da=np.diff(an); e.append(np.maximum(da,0)*8); e.append(np.maximum(-da-.11,0)*12)
    RULE=np.concatenate(e); return np.r_[P,P*[1,-1,1]]
KN=['fx0','fx1','fx2','fy1','fy2','rx0','rx1','ry1','botF','botM','botR','topF','topM','topR','nose','hood','cowl','boot','roof','hdrF','hdrR','baseR','wid','wr']; SG=np.array([.015,.015,.015,.012,.02,.01,.008,.008,.04,.02,.015,.02,.006,.012,.03,.03,.02,.015,.012,.02,.02,.02,.005,.01])
def outl(cam,P):
    q=K.proj(cam,P); r=[]
    for p,n,tt in zip(O,nrm,t):
        d=q-p; m=np.abs(d@tt)<16; r.append((d[m]@n).max() if m.any() else 60.)
    return np.array(r)
nc=12+3*len(K.S)
def res(v):
    p=v[:nc]; k=v[nc:]*SG; e=K.res(p); e=np.r_[e[:-6],e[-6:]*[1,1,1,2.5,1,1]]                 # K.res already ends with its priors
    o=outl(p[:9],pts(dict(zip(KN,k)))); o=np.sign(o)*np.minimum(np.abs(o),40)
    return np.r_[e,.55*o,1.0*v[nc:],RULE*3]
if __name__=='__main__':
    p0=np.r_[[5.38,5.65,1.848],np.radians([230.74,-9.25,.15]),4179,W/2,H/2,K.YF,.2035,np.ravel([K.guess[k] for k in K.S]),.66]; s=least_squares(K.res,p0,x_scale=np.maximum(np.abs(p0),.05),max_nfev=200)
    v0=np.r_[s.x,np.zeros(len(KN))]; T=time.time(); r=least_squares(res,v0,x_scale=np.r_[np.maximum(np.abs(p0)*.1,.02),np.ones(len(KN))],diff_step=1e-4 and None,max_nfev=int(sys.argv[1]) if len(sys.argv)>1 else 12)
    adj=dict(zip(KN,(r.x[nc:]*SG).round(4).tolist())); o=outl(r.x[:9],pts(adj)); c=K.res(r.x[:nc])[:-6]
    print('rules broken',int((np.abs(RULE)>.05).sum())); print('s',round(time.time()-T),'outline px mean %.1f max %.1f'%(np.abs(o).mean(),np.abs(o).max()),'| calib rms %.1f max %.1f'%(np.sqrt((c**2).mean()),np.abs(c).max())); print('cam',r.x[:9].round(3).tolist()); print({k:v for k,v in adj.items() if abs(v)>.002}); print(o.round().tolist())
    json.dump(adj,open('adj.json','w')); json.dump(r.x[:9].tolist(),open('cam_fit.json','w'))
