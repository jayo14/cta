# The van's skin: a side, front, rear and roof panel, each nearly flat, met by rounded corners of set radius. Two sheets lie on it:
# wall(s,z): s runs from the nose round the left side to the tail, up to height ZE; roof(x,y): everything above.
import json,numpy as np; from scipy.interpolate import PchipInterpolator as PC
ZE=1.745; SF,SM,SR=.86,2.55,.80; LEN=SF+SM+SR                             # lengths of the wall sheet: nose corner, side, tail corner
ZF=[.30,.62,.76,.86,.96,1.06,1.16,1.30,1.48,1.62,1.72]; ZB=[.30,.55,.75,.95,1.15,1.35,1.52,1.70]; ZW=[.30,.55,.90,1.05,1.20,1.36,1.52,1.70]; XH=[-1.65,-1.1,-.4,.2,.75]
P0=dict(xf=[1.56,1.60,1.60,1.57,1.48,1.33,1.17,1.02,.84,.66,.52],xb=[-1.70,-1.76,-1.79,-1.79,-1.76,-1.72,-1.67,-1.60],w=[.70,.71,.71,.705,.685,.655,.61,.56],cf=[.07,.10,.10],cb=[.05,.05],
  rf=[.16,.20,.12],rb=[.10,.10],h=[1.83,1.86,1.87,1.86,1.80],cr=[.03],rr=[.16,.10,.20],bow=[.02,.02])
KEYS=list(P0); STEP=((.30,-.006),(.43,.004),(.690,.008),(.712,-.004),(.83,.002),(.90,.0),(2.,0))      # the crease along the side, metres out
def pack(p): return np.concatenate([np.ravel(p[k]) for k in KEYS])
def unpack(x):
    o={};i=0
    for k in KEYS: n=len(P0[k]); o[k]=np.array(x[i:i+n]); i+=n
    return o
_ph=np.linspace(0,np.pi/2,400)
def _se(ph,a,w,n): c,s=np.cos(ph),np.sin(ph); r=(np.abs(c)**n+np.abs(s)**n)**(-1/n); return a*c*r,w*s*r
def _tab(a,w,n): x,y=_se(_ph,a,w,n); l=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]; return l/l[-1]
AF,AB=.26,.16; TF,TB=_tab(AF,.68,3.),_tab(AB,.68,3.)
def both(a,b,r): return np.minimum(-r,np.maximum(a,b))+np.hypot(np.maximum(r+a,0),np.maximum(r+b,0))        # inside both, corner of radius r
class Skin:
    def __init__(k,p,detail=True):
        k.p=p; I=lambda x,y:PC(x,y,extrapolate=True); k.F=I(ZF,p['xf']); k.B=I(ZB,p['xb']); k.W=I(ZW,p['w']); k.H=I(XH,p['h']); k.dF=k.F.derivative(); k.dB=k.B.derivative(); k.detail=detail
    def d(k,x,y,z):
        """Distance outside the body (negative inside)."""
        p=k.p; y=np.sqrt(y*y+1e-8); w=k.W(z)-p['bow'][0]*np.maximum(x-.4,0)**2-p['bow'][1]*np.maximum(-.9-x,0)**2
        if k.detail: w=w+np.interp(z,*zip(*STEP))
        a=y-w; I=lambda v,q,n:np.interp(v,q,p[n]); b=(x-k.F(z)+I(z,(.7,1.15,1.6),'cf')*(y/.65)**2)/np.sqrt(1+k.dF(z)**2); c=(k.B(z)+I(z,(.8,1.5),'cb')*(y/.65)**2-x)/np.sqrt(1+k.dB(z)**2)
        g=z-k.H(x)+p['cr'][0]*(y/.6)**2; sm=np.clip((x+1.5)/.4,0,1); sn=np.clip((x-.2)/.5,0,1); sm=sm*sm*(3-2*sm); sn=sn*sn*(3-2*sn); rr=p['rr'][0]*(1-sm)+p['rr'][1]*sm*(1-sn)+p['rr'][2]*sn
        return both(both(both(a,b,I(z,(.7,1.15,1.6),'rf')),c,I(z,(.8,1.5),'rb')),g,rr)
    def grad(k,P,e=1e-4): x,y,z=P.T; return np.c_[k.d(x+e,y,z)-k.d(x-e,y,z),k.d(x,y+e,z)-k.d(x,y-e,z),k.d(x,y,z+e)-k.d(x,y,z-e)]/(2*e)
    def nominal(k,s,z):
        xf,xb,w=k.F(z),k.B(z),k.W(z); x0,x1=xf-AF,xb+AB; X,Y=np.empty_like(s),np.empty_like(s); f=s<SF; b=s>SF+SM; m=~f&~b
        a,y=_se(np.interp(s/SF,TF,_ph),AF,w,3.); X[f]=(x0+a)[f]; Y[f]=y[f]; a,y=_se(np.interp((LEN-s)/SR,TB,_ph),AB,w,3.); X[b]=(x1-a)[b]; Y[b]=y[b]
        t=(s-SF)/SM; X[m]=(x0+(x1-x0)*t)[m]; Y[m]=w[m]; return X,Y
    def wall(k,U,n=6):
        U=np.atleast_2d(U).astype(float); s,z=U.T; X,Y=k.nominal(s,z)
        for _ in range(n):
            e=1e-4; d=k.d(X,Y,z); gx=(k.d(X+e,Y,z)-d)/e; gy=np.where(Y>1e-6,(k.d(X,Y+e,z)-d)/e,0); q=np.maximum(gx*gx+gy*gy,.04); X=X-np.clip(d*gx/q,-.08,.08); Y=np.maximum(Y-np.clip(d*gy/q,-.08,.08),0)
        return np.c_[X,Y,z]
    def roof(k,U,n=6):
        U=np.atleast_2d(U).astype(float); x,y=U.T; z=k.H(x)-k.p['cr'][0]*(y/.6)**2
        for _ in range(n): d=k.d(x,y,z); g=(k.d(x,y,z+1e-4)-d)/1e-4; z=z-np.clip(d/np.maximum(g,.15),-.08,.08)
        return np.c_[x,y,z]
    def edge(k,s): return k.wall(np.c_[s,0*np.asarray(s,float)+ZE])
def load(fn='skin.json'): return Skin({k:np.array(v) for k,v in json.load(open(fn)).items()})
