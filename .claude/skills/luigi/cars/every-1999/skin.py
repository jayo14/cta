# The van's skin as one sheet: s runs from the nose round the left side to the tail, v is height up to the roof edge ZE and then climbs over the roof to the centre line.
import json,numpy as np; from scipy.interpolate import PchipInterpolator as PC
ZE=1.66; KR=.62; SF,SM,SR=.86,2.55,.80; LEN=SF+SM+SR                     # sheet lengths of nose corner, side, tail corner; KR: sheet height of the roof
ZF=[.30,.62,.76,.86,.96,1.06,1.16,1.30,1.48,1.66]; ZB=[.30,.55,.75,.95,1.15,1.35,1.52,1.66]; ZW=[.30,.55,.90,1.05,1.20,1.36,1.52,1.66]; ZC=[.62,1.0,1.35,1.66]
P0=dict(xf=[1.56,1.60,1.60,1.57,1.48,1.33,1.17,1.05,.86,.66],xb=[-1.70,-1.76,-1.79,-1.79,-1.76,-1.72,-1.67,-1.60],w=[.70,.71,.71,.705,.685,.655,.61,.56],
  af=[.26,.36,.30,.24],nf=[3.,3.,3.,3.],ab=[.16,.16,.16,.16],nb=[3.,3.,3.,3.],h=[1.87,.0,.03],sp=[.05,-1.25],bow=[.012],wt=[1.,1.2,1.])
KEYS=list(P0)
def pack(p): return np.concatenate([np.ravel(p[k]) for k in KEYS])
def unpack(x):
    o={};i=0
    for k in KEYS: n=len(P0[k]); o[k]=np.array(x[i:i+n]); i+=n
    return o
_ph=np.linspace(0,np.pi/2,400)
def _se(ph,a,w,n):                                                       # superellipse corner: 0 at the centre line, pi/2 on the side
    c,s=np.cos(ph),np.sin(ph); r=(np.abs(c)**n+np.abs(s)**n)**(-1/n); return a*c*r,w*s*r
def _tab(a,w,n): x,y=_se(_ph,a,w,n); l=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]; return l/l[-1]
TF,TB=_tab(.33,.68,3.),_tab(.16,.68,3.)
STEP=((.30,-.006),(.43,.004),(.690,.008),(.712,-.004),(.83,.002),(.90,.0),(2.,0))      # the two creases along the side, metres out
class Skin:
    def __init__(k,p,detail=True): k.p=p; k.xf=PC(ZF,p['xf']); k.xb=PC(ZB,p['xb']); k.w=PC(ZW,p['w']); k.c={q:PC(ZC,p[q]) for q in('af','nf','ab','nb')}; k.detail=detail
    def loop(k,s,z):
        s=np.asarray(s,float); z=np.asarray(z,float); q=np.clip(z,.62,ZE); xf,xb,w=k.xf(z),k.xb(z),k.w(z); af,nf,ab,nb=(k.c[c](q) for c in('af','nf','ab','nb'))
        if k.detail: w=w+np.interp(z,*zip(*STEP))
        x0,x1=xf-af,xb+ab; X,Y=np.empty_like(s),np.empty_like(s); f=s<SF; b=s>SF+SM; m=~f&~b
        ph=np.interp(s/SF,TF,_ph); a,y=_se(ph,af,w,nf); X[f]=(x0+a)[f]; Y[f]=y[f]
        ph=np.interp((LEN-s)/SR,TB,_ph); a,y=_se(ph,ab,w,nb); X[b]=(x1-a)[b]; Y[b]=y[b]
        t=(s-SF)/SM; X[m]=(x0+(x1-x0)*t)[m]; Y[m]=w[m]
        e=np.clip((X-xb)/(xf-xb),0,1); Y=Y-k.p['bow'][0]*Y/np.maximum(w,.1)*(2*e-1)**4*1.0; return X,Y
    def __call__(k,U):
        U=np.atleast_2d(U).astype(float); s,v=U[:,0],U[:,1]; z=np.minimum(v,ZE); X,Y=k.loop(s,z); P=np.c_[X,Y,z]; r=v>ZE+1e-9
        if r.any():
            t=np.clip((v[r]-ZE)/KR,0,1); S=s[r]; o=0*S+ZE; e=.02; x0,y0=k.loop(S,o); x1,y1=k.loop(S,o-e); T=np.c_[x0-x1,y0-y1]/e          # lean of the body at its top edge
            q=np.clip((S-SF*.55)/(LEN-SF*.55-SR*.55),0,1); q=q*q*(3-2*q)*.25+q*.75; xs=k.p['sp'][0]+(k.p['sp'][1]-k.p['sp'][0])*q; H=k.p['h'][0]+k.p['h'][1]*xs-k.p['h'][2]*(xs+.4)**2
            wf=np.interp(S,[0,SF*.9,SF+.4,SF+SM-.3,LEN-SR*.9,LEN],[k.p['wt'][0]]*2+[k.p['wt'][1]]*2+[k.p['wt'][2]]*2); hc=np.minimum(H,H)-.0; cx,cy=x0+T[:,0]*(hc-ZE),np.maximum(y0+T[:,1]*(hc-ZE),0)
            b0,b1,b2=(1-t)**2,2*t*(1-t)*wf,t*t; d=b0+b1+b2; P[r]=np.c_[(b0*x0+b1*cx+b2*xs)/d,(b0*y0+b1*cy)/d,(b0*ZE+(b1+b2)*hc)/d]
        return P
def load(): return Skin({k:np.array(v) for k,v in json.load(open('skin.json')).items()})
