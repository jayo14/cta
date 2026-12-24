# Highlander XU20 (2004-07) body as four smooth sheets: a two-box SUV, so the glasshouse runs back to an upright tailgate. Left half only (y>=0); mirrored later.
import numpy as np
from scipy.interpolate import PchipInterpolator as PC, Akima1DInterpolator as AK
import json,os
KNOBS=['fx0','fx1','fx2','fy1','fy2','rx0','rx1','ry1','botF','botM','botR','topF','topM','topR','nose','hood','cowl','boot','roof','hdrF','hdrR','baseR','wid','wr']
if 'ADJ' not in globals(): ADJ=json.load(open('adj.json')) if os.path.exists('adj.json') else {}
A=lambda k:ADJ.get(k,0.)
def _bump(k,d):                            # add offsets given at x stations, blended between them, to a profile
    f=PC(*zip(*sorted(d))); return [(x,v+float(f(np.clip(x,min(d)[0],max(d)[0])))) for x,v in k]
class F:                                   # smooth 1-D profile from (x, value) pairs
    def __init__(s,*k): k=np.array(sorted(k)); s.f=PC(k[:,0],k[:,1]); s.a,s.b=k[0,0],k[-1,0]
    def __call__(s,x): return s.f(np.clip(x,s.a,s.b))
# ---- plan outline at its widest, rear centre -> along the left side -> front centre
PLAN=np.array([(-2.42,0),(-2.415,.30),(-2.39,.57),(-2.32,.75),(-2.17,.845),(-1.85,.888),(-1.3575,.906),(-.7,.912),(0,.913),(.7,.911),(1.3575,.903),(1.66,.878),(1.90,.838),(2.07,.755),(2.185,.60),(2.25,.32),(2.27,0)])
PLAN=PLAN*[1,1+A('wid')]; PLAN[:,1]*=1+A('wr')*np.clip((-.5-PLAN[:,0])/.7,0,1); PLAN[-1,0]+=A('fx0'); PLAN[-2,0]+=A('fx0'); PLAN[-3]+=[A('fx1'),A('fy1')]; PLAN[-4]+=[A('fx2'),A('fy2')]; PLAN[0,0]+=A('rx0'); PLAN[1,0]+=A('rx0'); PLAN[2,0]+=A('rx1'); PLAN[3]+=[A('rx1'),A('ry1')]
_d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(PLAN,axis=0),axis=1))]; LEN=_d[-1]
_m=lambda k:np.r_[k[1:4][::-1]*[1,-1],k,k[-4:-1][::-1]*[1,-1]]      # mirror ends so the outline is square to the centre line
_dd=np.r_[-_d[1:4][::-1],_d,2*LEN-_d[-4:-1][::-1]]; _pl=AK(_dd,_m(PLAN)); _dp=_pl.derivative()
def plan(s): return _pl(s)
_ns=np.linspace(-.8,LEN+.8,900); _nt=_dp(np.abs(_ns)-2*np.maximum(np.abs(_ns)-LEN,0)); _nt=_nt*np.where((_ns<0)|(_ns>LEN),-1,1)[:,None]*np.array([-1,1])**0
_nn=np.stack([-_nt[:,1],_nt[:,0]],-1); _nn[(_ns<0)|(_ns>LEN)]*=[-1,1]; _nn/=np.linalg.norm(_nn,axis=1,keepdims=True)
_w=np.exp(-(np.arange(-150,151)*(_ns[1]-_ns[0])/.17)**2/2); _w/=_w.sum()                     # directions averaged round tight corners so the inset never folds over itself
_ne=np.stack([np.convolve(np.pad(_nn[:,i],150,mode='edge'),_w,'valid') for i in(0,1)],-1); _ne/=np.linalg.norm(_ne,axis=1,keepdims=True)
def normal(s): n=np.stack([np.interp(s,_ns,_ne[:,i]) for i in(0,1)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
_ss=np.linspace(0,LEN,2000); _xs=plan(_ss)[:,0]
def s_of_x(x): return np.interp(x,_xs,_ss)
# ---- how far the skin sits inside that outline at each height
Dside=F((.26,.06),(.30,.036),(.35,.020),(.42,.010),(.60,.0),(.80,.003),(.92,.010),(1.00,.022),(1.07,.040),(1.12,.058),(1.18,.09))
Dfrt=F((.26,.07),(.31,.035),(.37,.016),(.45,.004),(.55,.0),(.65,.006),(.72,.026),(.80,.052),(.87,.080),(.93,.125),(.97,.18),(1.01,.25))
Drear=F((.30,.08),(.36,.035),(.43,.010),(.53,.0),(.64,.002),(.685,.012),(.72,.050),(.80,.058),(.95,.066),(1.08,.085),(1.13,.105),(1.18,.14))
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def weights(x): f=smooth(1.55,2.22,x); r=smooth(-1.75,-2.32,x); return f,r
def inset(x,z): f,r=weights(x); return (1-f-r)*Dside(z)+f*Dfrt(z)+r*Drear(z)
ZTOP=F(*_bump([(-2.42,1.135),(-2.2,1.137),(-1.8,1.135),(-1.0,1.115),(-.5,1.10),(0,1.09),(.5,1.08),(1.0,1.075),(1.3,1.06),(1.6,1.03),(1.9,.985),(2.1,.945),(2.2,.925),(2.27,.915)],[(-2.4,A('topR')),(-.5,A('topM')),(.9,A('topM')),(2.2,A('topF'))]))
ZBOT=F(*_bump([(-2.42,.40),(-2.2,.37),(-1.8,.34),(-1.3,.30),(0,.29),(1.06,.29),(1.4,.28),(1.8,.265),(2.27,.27)],[(-2.4,A('botR')),(-1.2,A('botM')),(1.2,A('botM')),(2.0,A('botF'))]))
def lower(s,t):                            # s along outline (m), t 0 bottom .. 1 shoulder
    p=plan(s); x=p[...,0]; z=ZBOT(x)+(ZTOP(x)-ZBOT(x))*t; q=p-normal(s)*inset(x,z)[...,None]
    y=np.maximum(q[...,1],0); return np.stack([q[...,0],y,z],-1)
# ---- bonnet / shelf / boot: height over the plan, inside the shoulder loop
_sh=lower(_ss,np.ones_like(_ss)); LOOPX=(_sh[0,0],_sh[-1,0])
_o=np.argsort(_sh[:,0]); _ux,_ui=np.unique(_sh[_o,0],return_index=True); YE=lambda x:np.interp(x,_ux,_sh[_o,1][_ui]); ZE=lambda x:np.interp(x,_ux,_sh[_o,2][_ui])
ZC=F(*_bump([(-2.34,1.137),(-2.2,1.15),(-1.5,1.15),(-.5,1.14),(.6,1.145),(.95,1.15),(1.15,1.135),(1.4,1.107),(1.7,1.063),(1.9,1.02),(2.02,.98),(2.12,.94)],[(-2.2,A('boot')),(-1.5,A('boot')),(1.05,A('cowl')),(1.6,A('hood')),(2.05,A('nose'))]))
def deck(x,y):
    ye=np.maximum(YE(x),1e-3); k=np.clip(np.abs(y)/ye,0,1); c=ZE(x)+np.maximum(ZC(x)-ZE(x),0)*smooth(0,.38,YE(x)); return c-(c-ZE(x))*k**2.6
# ---- glasshouse: base loop on the deck -> roof loop
BASE=np.array([(-2.275,0),(-2.27,.30),(-2.245,.55),(-2.16,.715),(-1.85,.80),(-1.1,.825),(-.3,.833),(.35,.828),(.80,.80),(.965,.70),(1.06,.50),(1.115,.25),(1.13,0)])
TOPL=np.array([(-2.04,0,1.585),(-2.035,.24,1.582),(-2.01,.44,1.572),(-1.93,.555,1.562),(-1.65,.612,1.575),(-1.1,.64,1.600),(-.5,.652,1.610),(-.05,.648,1.603),(.17,.620,1.588),(.300,.545,1.570),(.352,.38,1.583),(.378,.19,1.594),(.385,0,1.598)])
TOPL[:,2]+=A('roof'); TOPL[:4,0]+=A('hdrR'); TOPL[-4:,0]+=A('hdrF'); BASE[:4,0]+=A('baseR')
G=np.arange(len(BASE),dtype=float); GN=G[-1]
def _loop(k): m=np.ones(k.shape[1]); m[1]=-1; e=np.r_[k[1:4][::-1]*m,k,k[-4:-1][::-1]*m]; return AK(np.arange(-3,len(k)+3),e)
_b,_t=_loop(BASE),_loop(TOPL); _gz=None
BULGE=F((0,.018),(2.5,.02),(4,.03),(8,.035),(9.5,.025),(12,.03))
def glass(g,t):
    b=_b(g); T=_t(g); bz=deck(b[...,0],b[...,1])-.004; B=np.concatenate([b,bz[...,None]],-1)
    P=B+(T-B)*t[...,None]; d=T-B; tang=_b.derivative()(g); n=np.stack([-tang[...,1],tang[...,0]],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    bl=BULGE(g)*4*t*(1-t); P[...,0]+=n[...,0]*bl; P[...,1]=np.maximum(P[...,1]+n[...,1]*bl,0); P[...,2]+=bl*.35; return P
_tt=_t(np.linspace(0,GN,900)); _to=np.argsort(_tt[:,0]); RY=lambda x:np.interp(x,_tt[_to,0],_tt[_to,1]); RZ=lambda x:np.interp(x,_tt[_to,0],_tt[_to,2])
ZR=F(*_bump([(-2.04+A('hdrR'),1.585),(-1.7,1.628),(-1.2,1.655),(-.6,1.667),(-.2,1.662),(.15,1.635),(.385+A('hdrF'),1.598)],[(-1.4,A('roof')),(.0,A('roof'))]))
def roof(x,y):
    k=np.clip(np.abs(y)/np.maximum(RY(x),1e-3),0,1); c=np.maximum(ZR(x),RZ(x)); return c-(c-RZ(x))*k**2.4
