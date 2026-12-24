# Highlander XU20 (2004-07) body as four smooth sheets: a two-box SUV, so the glasshouse runs back to an upright tailgate. Left half only (y>=0); mirrored later.
# Every number here is a starting value; fit.py finds small offsets (adj.json) that make the shape agree with the photos and the measured size.
import numpy as np
from scipy.interpolate import PchipInterpolator as PC, Akima1DInterpolator as AK
import json,os
if 'ADJ' not in globals(): ADJ=json.load(open('adj.json')) if os.path.exists('adj.json') else {}
A=lambda k,n:np.asarray(ADJ.get(k,np.zeros(n)),float)
class F:                                   # smooth 1-D profile from (x, value) pairs
    def __init__(s,*k): k=np.array(k,float); k=k[np.argsort(k[:,0])]; s.f=PC(k[:,0],k[:,1]); s.a,s.b=k[0,0],k[-1,0]
    def __call__(s,x): return s.f(np.clip(x,s.a,s.b))
def prof(name,*k): k=np.array(k,float); k[:,1]+=A(name,len(k)); START[name]=k; return F(*k)
START={}
def push(name,K):                          # move points of a loop square to it; the two on the centre line move along x
    K=np.array(K,float); t=np.gradient(K[:,:2],axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); n=np.stack([-t[:,1],t[:,0]],-1); n[0]=[-1,0]; n[-1]=[1,0]; K[:,:2]+=n*A(name,len(K))[:,None]; START[name]=K; return K
# ---- plan outline at its widest, rear centre -> along the left side -> front centre
PLAN=push('PLAN',[(-2.405,0),(-2.40,.30),(-2.37,.55),(-2.29,.73),(-2.14,.845),(-1.85,.892),(-1.3575,.908),(-.7,.912),(0,.913),(.7,.911),(1.3575,.905),(1.66,.888),(1.90,.850),(2.07,.765),(2.19,.60),(2.262,.32),(2.2825,0)])
_d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(PLAN,axis=0),axis=1))]; LEN=_d[-1]
_m=lambda k:np.r_[k[1:4][::-1]*[1,-1],k,k[-4:-1][::-1]*[1,-1]]      # mirror ends so the outline is square to the centre line
_dd=np.r_[-_d[1:4][::-1],_d,2*LEN-_d[-4:-1][::-1]]; _pl=AK(_dd,_m(PLAN)); _dp=_pl.derivative()
def plan(s): return _pl(s)
_ns=np.linspace(-.8,LEN+.8,900); _nt=_dp(np.abs(_ns)-2*np.maximum(np.abs(_ns)-LEN,0)); _nt=_nt*np.where((_ns<0)|(_ns>LEN),-1,1)[:,None]*np.array([-1,1])**0
_nn=np.stack([-_nt[:,1],_nt[:,0]],-1); _nn[(_ns<0)|(_ns>LEN)]*=[-1,1]; _nn/=np.linalg.norm(_nn,axis=1,keepdims=True)
_w=np.exp(-(np.arange(-150,151)*(_ns[1]-_ns[0])/.09)**2/2); _w/=_w.sum()                     # directions averaged round tight corners so the inset never folds over itself
_ne=np.stack([np.convolve(np.pad(_nn[:,i],150,mode='edge'),_w,'valid') for i in(0,1)],-1); _ne/=np.linalg.norm(_ne,axis=1,keepdims=True)
def normal(s): n=np.stack([np.interp(s,_ns,_ne[:,i]) for i in(0,1)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
_ss=np.linspace(0,LEN,2000); _xs=plan(_ss)[:,0]
def s_of_x(x): return np.interp(x,_xs,_ss)
# ---- how far the skin sits inside that outline at each height
Dside=prof('Dside',(.26,.06),(.32,.040),(.40,.024),(.50,.010),(.62,.0),(.78,.0),(.90,.004),(.99,.014),(1.06,.034),(1.12,.058),(1.18,.09))
Dfrt=prof('Dfrt',(.26,.10),(.31,.055),(.38,.025),(.47,.004),(.56,.0),(.65,.004),(.70,.020),(.735,.095),(.78,.130),(.85,.155),(.92,.195),(.97,.24),(1.01,.30))     # bumper stands out past lamps and grille
Drear=prof('Drear',(.30,.10),(.36,.045),(.43,.012),(.53,.0),(.63,.002),(.675,.015),(.705,.080),(.735,.165),(.85,.178),(.98,.185),(1.08,.200),(1.13,.215),(1.18,.24))
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def inset(s,z):                            # sideways by the door profile, lengthways by the nose or tail profile: a bumper stands out along the car, not across it
    n=normal(s); d=np.where(n[...,0]>0,Dfrt(z),Drear(z)); return np.stack([n[...,0]*d,n[...,1]*Dside(z)],-1)
ZTOP=prof('ZTOP',(-2.42,1.120),(-2.2,1.122),(-1.8,1.125),(-1.0,1.115),(-.5,1.105),(0,1.09),(.5,1.075),(1.0,1.06),(1.3,1.045),(1.6,1.015),(1.9,.975),(2.1,.940),(2.29,.915))
ZBOT=prof('ZBOT',(-2.42,.44),(-2.2,.42),(-1.85,.34),(-1.3,.285),(0,.286),(1.06,.273),(1.4,.27),(1.8,.300),(2.1,.345),(2.29,.355))
def lower(s,t):                            # s along outline (m), t 0 bottom .. 1 shoulder
    p=plan(s); x=p[...,0]; z=ZBOT(x)+(ZTOP(x)-ZBOT(x))*t; q=p-inset(s,z)
    y=np.maximum(q[...,1],0); return np.stack([q[...,0],y,z],-1)
# ---- bonnet / shelf / boot: height over the plan, inside the shoulder loop
_sh=lower(_ss,np.ones_like(_ss)); LOOPX=(_sh[0,0],_sh[-1,0])
_o=np.argsort(_sh[:,0]); _ux,_ui=np.unique(_sh[_o,0],return_index=True); YE=lambda x:np.interp(x,_ux,_sh[_o,1][_ui]); ZE=lambda x:np.interp(x,_ux,_sh[_o,2][_ui])
ZC=prof('ZC',(-2.25,1.125),(-1.5,1.14),(-.5,1.14),(.6,1.145),(.95,1.15),(1.15,1.135),(1.4,1.107),(1.7,1.063),(1.9,1.02),(2.02,.98),(2.12,.94))
from scipy.spatial import cKDTree
_sn=normal(_ss)[:,1]; _mir=lambda a:np.r_[a,a]; _exy=np.r_[_sh[:,:2],_sh[:,:2]*[1,-1]]; _et=cKDTree(_exy); _ez=_mir(_sh[:,2]); _el=.30+.36*_mir(_sn)
_cs=slice(None,None,8); _cx=_exy[_cs]; _cz=_ez[_cs]; _cl=_el[_cs]; _cw=np.linalg.norm(np.gradient(_exy[:len(_sh)],axis=0),axis=1); _cw=_mir(_cw)[_cs]*8
def deck(x,y):                             # rises from the shoulder to the middle. Every bit of the edge counts by 1/distance^3, so there is no line where the nearest edge switches
    x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float)); q=np.stack([x.ravel(),y.ravel()],-1); d,i=_et.query(q,k=4)
    w=1/(d+1e-4); w/=w.sum(1,keepdims=True); zn=(_ez[i]*w).sum(1); ln=(_el[i]*w).sum(1)
    r2=((q[:,None]-_cx[None])**2).sum(-1); W=_cw/np.maximum(r2,1e-6)**1.5; I=W.sum(1); zf=W@_cz/I; lf=W@_cl/I; df=np.sqrt(2/I)
    f=smooth(.03,.12,d[:,0]); ze=zn+(zf-zn)*f; L=ln+(lf-ln)*f; D=d[:,0]+(df-d[:,0])*f
    k=1-np.clip(D/L,0,1); u=ZC(q[:,0])-ze; c=ze+.012*np.logaddexp(0,u/.012); return (c-(c-ze)*k**2.6).reshape(x.shape)
# ---- glasshouse: base loop on the deck -> roof loop
BASE=push('BASE',[(-2.160,0),(-2.150,.30),(-2.125,.54),(-2.055,.695),(-1.80,.785),(-1.1,.820),(-.3,.828),(.35,.822),(.78,.79),(.95,.70),(1.06,.50),(1.115,.25),(1.13,0)])
TOPL=push('TOPL',[(-1.985,0,1.595),(-1.975,.24,1.592),(-1.950,.43,1.585),(-1.885,.560,1.580),(-1.6,.622,1.590),(-1.1,.640,1.603),(-.5,.650,1.610),(-.05,.645,1.603),(.17,.620,1.588),(.300,.560,1.570),(.352,.38,1.583),(.378,.19,1.594),(.385,0,1.598)])
TOPL[:,2]+=A('TOPZ',len(TOPL)); START['TOPZ']=TOPL[:,[0,2]]
G=np.arange(len(BASE),dtype=float); GN=G[-1]
def _loop(k): m=np.ones(k.shape[1]); m[1]=-1; e=np.r_[k[1:4][::-1]*m,k,k[-4:-1][::-1]*m]; return AK(np.arange(-3,len(k)+3),e)
_b,_t=_loop(BASE),_loop(TOPL); _gz=None
BULGE=F((0,.022),(2.5,.02),(4,.025),(8,.030),(9.5,.025),(12,.03))
def glass(g,t):
    b=_b(g); T=_t(g); bz=deck(b[...,0],b[...,1])-.004; B=np.concatenate([b,bz[...,None]],-1)
    P=B+(T-B)*t[...,None]; tang=_b.derivative()(g); n=np.stack([-tang[...,1],tang[...,0]],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    bl=BULGE(g)*4*t*(1-t); P[...,0]+=n[...,0]*bl; P[...,1]=np.maximum(P[...,1]+n[...,1]*bl,0); P[...,2]+=bl*.35; return P
_tt=_t(np.linspace(0,GN,900)); _to=np.argsort(_tt[:,0]); RY=lambda x:np.interp(x,_tt[_to,0],_tt[_to,1]); RZ=lambda x:np.interp(x,_tt[_to,0],_tt[_to,2]); ROOFX=(_tt[_to[0],0],_tt[_to[-1],0])
ZR=prof('ZR',(ROOFX[0],TOPL[0,2]),(-1.7,1.625),(-1.2,1.645),(-.6,1.655),(-.2,1.650),(.15,1.628),(ROOFX[1],TOPL[-1,2]))
def roof(x,y):
    k=np.clip(np.abs(y)/np.maximum(RY(x),1e-3),0,1); c=RZ(x)+np.maximum(ZR(x)-RZ(x),0)*smooth(0,.42,RY(x)); return c-(c-RZ(x))*k**2.4
