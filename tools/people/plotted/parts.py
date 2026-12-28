# ear, lashes, braids and a plain tee: all plotted or drawn by rule, nothing borrowed
import os, numpy as np, bpy; from scipy.spatial.transform import Rotation as Ro; from scipy.interpolate import RBFInterpolator, PchipInterpolator as PC, RegularGridInterpolator as RG; from scipy.spatial import Delaunay, cKDTree; from matplotlib.path import Path
S=os.environ.get('PLOT','.')+'/'; sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1)); AXV=lambda v:-76.0-28*sm(-72,-116,v); K=78.0
P=np.load(S+'face3d.npz'); mm=float(P['mm']); D=float(P['D']); Rq=Ro.from_rotvec(P['rq']).as_matrix()
def spl(q,n=8,closed=False):
    q=np.asarray(q,float); q=q if closed else np.r_[[2*q[0]-q[1]],q,[2*q[-1]-q[-2]]]; o=[]; N=len(q)
    for i in (range(N) if closed else range(1,N-2)):
        a,b,c,d=q[i-1],q[i],q[(i+1)%N],q[(i+2)%N]; t=np.linspace(0,1,n,endpoint=False)[:,None]; o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3))
    o=np.concatenate(o); return o if closed else np.r_[o,q[-2:-1]]
def ray(px): # a line of sight of the three-quarter picture, in the head's own space
    px=np.asarray(px,float); a=(px[:,0]*mm+0-P['cq'][0])/P['sq']; b=(-px[:,1]*mm-P['cq'][1])/P['sq']; o=np.array([0,0,D]); d=np.stack([a,b,np.full(len(a),-D)],1); T=np.array([P['tq'][0],P['tq'][1],0]); return (np.tile(o,(len(a),1))-T)@Rq,d@Rq/D
def ear():
    out=spl([(868,574),(880,562),(895,552),(912,546),(930,545),(945,551),(956,563),(960,580),(961,600),(957,622),(952,645),(946,665),(938,685),(927,705),(912,722),(898,738),(882,751),(866,757),(850,753),(840,745),(836,735),(840,715),(845,695),(850,675),(855,655),(856,635),(856,615),(860,592)],6,True)
    H=[(p,3.5) for p in [(868,576),(880,566),(898,556),(914,551),(930,550),(944,556),(953,567),(956,583),(957,601),(953,622),(948,645),(942,665),(934,684),(922,702)]]+[(p,1.0) for p in [(892,580),(905,568),(922,564),(936,574),(942,592),(942,615),(938,640),(931,664),(921,684)]]+[(p,4.4) for p in [(893,596),(908,592),(921,606),(928,625),(928,645),(921,664),(908,680),(894,690),(880,694)]]+[(p,-4.0) for p in [(880,622),(893,628),(903,645),(898,664),(884,676),(872,676),(870,655),(874,636)]]+[(p,3.0) for p in [(860,630),(863,645),(864,660)]]+[(p,-1.5) for p in [(884,606),(874,614)]]+[(p,1.8) for p in [(905,715),(885,725),(865,730),(850,730),(890,708),(870,712)]]+[(tuple(p),.4) for p in out[::9]]
    q=np.array([h[0] for h in H],float); h=RBFInterpolator(q,np.array([h[1] for h in H],float),smoothing=60,kernel='thin_plate_spline'); a,b=np.meshgrid(np.arange(834,964,2.4),np.arange(543,760,2.4)); g=np.stack([a,b],-1).reshape(-1,2); po=Path(out); g=g[po.contains_points(g,radius=-1.2)|po.contains_points(g,radius=1.2)]; g=g[po.contains_points(g)&(cKDTree(out).query(g)[0]>1.6)]; U=np.r_[out,g]; T=Delaunay(U).simplices; T=T[po.contains_points(U[T].mean(1))]
    o,d=ray(U); P0=np.array([70.0,-14,-63.]); back=np.array([.27,0,-.963]); n=np.cross([.05,1,0],back); n/=np.linalg.norm(n); n=n*np.sign(n[0]); t=((P0-o)@n)/(d@n); V=o+d*t[:,None]; fr=np.array([(545,905),(562,880),(574,868),(592,860),(615,856),(655,855),(675,850),(695,845),(715,840),(735,836),(757,866)],float); z=h(U)-4.2*(1-sm(0,9,U[:,0]-np.interp(U[:,1],fr[:,0],fr[:,1])))*sm(742,690,U[:,1]); V=V+n*z[:,None]
    uv=np.stack([U[:,0]/1288,1-U[:,1]/1449],1); m=len(out); B=V[:m]-n*2.6-back*1.0+0; W=np.r_[V,B]; e=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])@n; T[e<0]=T[e<0][:,::-1]; F=T.tolist(); k=len(V)
    for i in range(m): j=(i+1)%m; F+=[[i,k+i,k+j],[i,k+j,j]]
    T2=Delaunay(out).simplices; T2=T2[po.contains_points(out[T2].mean(1),radius=0)]; F+=[[k+a_ for a_ in t] for t in T2]; return W,F,np.r_[uv,uv[:m]]
def blades(C,w):
    n,m=C.shape[:2]; t=np.gradient(C,axis=1); s=np.linspace(0,1,m); side=np.cross(t,[0,.3,1.0]); side/=np.linalg.norm(side,axis=2,keepdims=True)+1e-9; W=w*(1-s**1.7*.95); V=np.stack([C-side*W[None,:,None],C+side*W[None,:,None]],2).reshape(-1,3); q=np.array([k for a in range(m-1) for k in([2*a,2*a+1,2*a+3],[2*a,2*a+3,2*a+2])]); return V,(q[None]+(np.arange(n)*2*m)[:,None,None]).reshape(-1,3)
def lashes(M):
    out=[]; rng=np.random.default_rng(3)
    for s,rim in((1,M['rims'][0]),(-1,M['rims'][1])):
        q=M['V'][rim]; x=q[:,0]*s; lo,hi=q[np.argmin(x)],q[np.argmax(x)]; ln=lo[1]+(hi[1]-lo[1])*(x-lo[0]*s)/((hi[0]-lo[0])*s)
        for low in(0,1):
            p=q[(q[:,1]<ln) if low else (q[:,1]>=ln)]; p=p[np.argsort(p[:,0]*s)]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; n=26 if low else 70; f=np.clip(np.linspace(.25 if low else .08,.985,n)+rng.normal(0,.004,n),0,1); r=np.stack([np.interp(f*L[-1],L,p[:,k]) for k in range(3)],1); a=np.linspace(0,1,7)
            if low: l=2.6*(.5+.5*f)*rng.uniform(.75,1.1,n); d=np.stack([s*((f-.45)*.9+rng.normal(0,.08,n)),-.8+0*f,.6+0*f],1); up=-.1+0*f; w=.055
            else: l=7.6*(.48+.52*sm(.05,.75,f))*rng.uniform(.85,1.08,n); d=np.stack([s*((f-.42)*1.2+rng.normal(0,.06,n)),-.05+0*f,1+0*f],1); up=.75+0*f; w=.085
            d/=np.linalg.norm(d,axis=1,keepdims=True); C=r[:,None]+d[:,None]*(l[:,None]*(a-.2*a**3))[...,None]+np.array([0,1.,0])*(l*up)[:,None,None]*(a**2.1)[None,:,None]; out.append(blades(C,w))
    V=np.concatenate([o[0] for o in out]); k=np.cumsum([0]+[len(o[0]) for o in out]); return V,np.concatenate([o[1]+k[i] for i,o in enumerate(out)])
def tube(C,r,sides=8,uv=False):
    C=np.asarray(C,float); n=len(C); t=np.gradient(C,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; u=np.cross(t,[.3,.2,1.]); u/=np.linalg.norm(u,axis=1,keepdims=True); w=np.cross(t,u); a=np.arange(sides+1)/sides*2*np.pi; r=np.broadcast_to(r,n); V=C[:,None]+(np.cos(a)[None,:,None]*u[:,None]+np.sin(a)[None,:,None]*w[:,None])*r[:,None,None]; m=sides+1; F=[x for i in range(n-1) for j in range(sides) for x in([i*m+j,i*m+j+1,i*m+m+j+1],[i*m+j,i*m+m+j+1,i*m+m+j])]
    L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; T=np.stack(np.broadcast_arrays(a[None]/(2*np.pi),L[:,None]/60),-1).reshape(-1,2); return (V.reshape(-1,3),F,T) if uv else (V.reshape(-1,3),F)
def plait(C,up,R,pitch):
    """A real three-strand plait along C. `up`: away from the head; R: half its width."""
    C=np.asarray(C,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; n=int(L[-1]/(pitch/9)); s=np.linspace(0,L[-1],n); I=lambda A:np.stack([np.interp(s,L,A[:,k]) for k in range(3)],1); c,u=I(C),I(np.asarray(up,float)); t=np.gradient(c,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; u-=t*(u*t).sum(1,keepdims=True); u/=np.linalg.norm(u,axis=1,keepdims=True)+1e-9; w=np.cross(t,u); k=np.interp(s,[0,12,max(13,L[-1]-60),L[-1]],[.45,1,1,.55])*R; V=[];F=[];Q=[];b=0
    for j in range(3): p=2*np.pi*(s/pitch+j/3); v,f,q_=tube(c+w*(np.sin(p)*k*.58)[:,None]+u*(np.sin(2*p)*k*.34)[:,None],k*.50,8,True); V.append(v); Q.append(q_+[j*.31+R%.7,j*.4]); F+= [[q+b for q in x] for x in f]; b+=len(v)
    return np.concatenate(V),F,np.concatenate(Q)
MID=np.array([0,18.,-80.])
def shoot(f,d): # from the middle of the head out to its surface, along each direction
    d=d/np.linalg.norm(d,axis=1,keepdims=True); t=np.linspace(20,130,441); X=MID+d[:,None]*t[None,:,None]; g=np.hypot(X[...,0],X[...,2]-AXV(X[...,1]))-f(np.stack([np.arctan2(X[...,0],X[...,2]-AXV(X[...,1]))*K,np.clip(X[...,1],-170,98)],-1)); out=(g>0)|(X[...,1]>98); k=np.argmax(out,1); k[~out.any(1)]=440; k=np.maximum(k,1); a=np.take_along_axis(g,k[:,None]-1,1)[:,0]; b=np.take_along_axis(g,k[:,None],1)[:,0]; w=np.clip(-a/np.where(b-a>1e-6,b-a,1),0,1); return MID+d*(t[k-1]+w*(t[1]-t[0]))[:,None],d
def teeback(x,y): # how far back the shirt reaches at this place
    yy=np.array([-114,-119,-124,-132,-143,-151,-160,-175,-200,-262.])[::-1]; w=PC(yy,np.array([47,53,62,80,113,141,162,176,181,180.])[::-1])(np.clip(y,-262,-114)); b=PC(yy,np.array([46,50,55,63,74,80,84,88,90,90.])[::-1])(np.clip(y,-262,-114)); q=np.clip(np.abs(x)/w,0,.98); return -102-b*(1-q**2.3)**(1/2.3)
def braids(B):
    gu,gv,r=B['gu'],B['gv'],B['r']; f=RG((gu,gv),r,bounds_error=False,fill_value=None); pos=lambda u,v:(lambda a,R:np.array([R*np.sin(a),v,float(AXV(v))+R*np.cos(a)]))(float(u)/K,float(f([[float(u),float(v)]])[0]))
    V=[];F=[];T_=[];b=0; rng=np.random.default_rng(1); R=5.5
    def add(c,u,R=R,p=17.5):
        nonlocal b; v,x,q_=plait(c,u,R,p); V.append(v); T_.append(q_+rng.uniform(0,1,2)); F.extend([[q+b for q in t] for t in x]); b+=len(v)
    rows=[]; n=12
    # nine a side from the parting down behind the ear, then three short ones from the temple
    for j in range(n):
        t=j/(n-1); th=np.radians(46+t*115); top=np.array([2.2/90,np.sin(th),np.cos(th)]); m=pos(np.interp(t,[0,1],[97,236]),np.interp(t,[0,.3,1],[48,55,34])); e=pos(np.interp(t,[0,1],[163,239]),np.interp(t,[0,1],[-24,-54])); W=[MID+top*90]
        if j==0: W+=[pos(28,87),pos(54,79),pos(80,64)]
        W+=[m,(pos(np.interp(t,[0,1],[138,238]),np.interp(t,[0,1],[22,-8]))),e]; rows.append(np.array(W))
    for q in(((82,46),(106,36),(130,27),(150,4),(158,-22)),((93,27),(110,21),(130,15.5),(146,-6),(152,-26))): rows.append(np.array([pos(*k) for k in q]))
    for W in rows:
        d=spl(W-MID,14); d=d/np.linalg.norm(d,axis=1,keepdims=True); d=np.stack([np.convolve(np.pad(d[:,k],4,mode='edge'),np.ones(9)/9,'valid') for k in range(3)],1); p,d=shoot(f,d); g_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; p=p+d*(-3.2+6.6*sm(0,16,g_))[:,None]; h=p[-1]; m=40; y=np.linspace(0,1,m)[1:]; ln=250+rng.uniform(-14,14); yy=h[1]-ln*y; x=h[0]*(1+.10*sm(0,.8,y))+rng.normal(0,1.2)*y; z0=h[2]-6*sm(0,.12,y)-rng.uniform(0,3); z=np.minimum(z0,np.where(yy<-100,teeback(x,yy)-8-rng.uniform(0,3),0)); z=np.r_[z[:1],z]; z=np.convolve(np.pad(z,5,mode='edge'),np.ones(11)/11,'valid')[1:]; z[:3]=np.minimum(z[:3],h[2]-1); hang=np.stack([x,yy,z],1); c=np.r_[p,hang]; c=np.r_[c[:1],np.stack([np.convolve(c[:,k],[.25,.5,.25],'valid') for k in range(3)],1),c[-1:]]; o=np.r_[d,np.tile([h[0]*.012,0,-1.],(m-1,1))]
        for s in(1,-1): add(c*[s,1,1],o*[s,1,1])
    for x,z in((44,-128),(30,-136),(16,-140),(0,-141),(37,-120),(23,-128),(8,-131)): # a second layer from the nape, so no light shows through
        for s in((1,-1) if x else(1,)):
            y=np.linspace(0,1,40); yy=-46-225*y; X=np.full(40,x*1.0)*(1+.15*y); zz=np.minimum(z-10*sm(0,.15,y),np.where(yy<-100,teeback(X,yy)-6,0)); zz=np.convolve(np.pad(zz,5,mode='edge'),np.ones(11)/11,'valid'); add(np.stack([s*X,yy,zz],1),np.tile([0,0,-1.],(40,1)))
    return np.concatenate(V),F,np.concatenate(T_)
def tee():
    yk=np.array([-112,-117,-124,-132,-143,-151,-160,-175,-200,-262.]); W_=PC(yk[::-1],np.array([44,51,63,81,113,141,162,176,181,180.])[::-1]); FZ=PC(yk[::-1],np.array([30,42,54,64,76,84,91,101,112,123.])[::-1]); BZ=PC(yk[::-1],np.array([43,48,55,63,74,80,84,88,90,90.])[::-1]); a=np.linspace(0,2*np.pi,241)
    def at(a,v,o=0.): # lower in front, where the throat is, than on the shoulders
        c,s_=np.cos(a),np.sin(a); f=sm(-.1,1,c); n=2.3; r_=1/((np.abs(s_)/W_(v))**n+(np.abs(c)/np.where(c>0,FZ(v),BZ(v)))**n)**(1/n)+o; return np.stack([r_*s_,v-20*f*sm(-215,-125,v),-102+r_*c],-1)
    vs=np.r_[np.linspace(-112,-168,64),np.linspace(-170,-262,26)]; A,Y_=np.meshgrid(a,vs); m=len(a); F=lambda ok:[t for i in range(len(vs)-1) for j in range(m-1) if ok[i,j] and ok[i+1,j] and ok[i,j+1] and ok[i+1,j+1] for q in[i*m+j] for t in([q,q+m,q+m+1],[q,q+m+1,q+1])]
    neck=-121-3*np.clip(np.cos(a),0,1)**1.4; cut=np.maximum(np.minimum(Y_,neck[None]),-262); cut=np.where(Y_>neck[None],neck[None],Y_); return at(A,Y_,-1.3).reshape(-1,3),F(np.ones(A.shape,bool)),at(A,cut,.9).reshape(-1,3),F(np.ones(A.shape,bool)),at(a,neck,.9)
def build(mesh,mat,M,B,mode):
    clay=mode=='clay'; O=[]; g=(.42,.42,.43); W,F,uv=ear(); m=mat('ear',g,.5) if clay else mat('ear',r=.5,img='quarter_soft.png',sss=.12)
    for s in(1,-1): O.append(mesh('ear',W*[s,1,1]/100,[f if s>0 else f[::-1] for f in F],m,uv))
    V,F=lashes(M); O.append(mesh('lash',V/100,F,mat('lash',(.004,.003,.003),.5)))
    dark=mat('hair',r=.52,img='strand.png',bump='strand.png',spec=.24) if not clay else mat('hair',(.25,.25,.26),.5); V,F,T=braids(B); O.append(mesh('braids',V/100,F,dark,T)); print('braids',len(F),'triangles') 
    Vs,Fs,Vc,Fc,C=tee(); tone=tuple(np.load(S+'tone.npy')); O.append(mesh('chest',Vs/100,Fs,mat('chest',tone if not clay else g,.5,sss=.12))); cl=mat('tee',(.62,.57,.49) if not clay else (.5,.5,.5),.9,spec=.15); O.append(mesh('tee',Vc/100,Fc,cl)); V,F=tube(C,2.6,10); O.append(mesh('collar',V/100,F,cl)); return O
