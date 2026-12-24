# Camry XV30 ("Big Daddy") body as four smooth sheets. Left half only (y>=0); mirrored later.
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
PLAN=np.array([(-2.44,0),(-2.432,.25),(-2.40,.50),(-2.30,.69),(-2.09,.815),(-1.8,.872),(-1.36,.896),(-.7,.905),(0,.907),(.7,.904),(1.36,.893),(1.66,.868),(1.93,.838),(2.13,.765),(2.275,.60),(2.35,.32),(2.375,0)])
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
Dside=F((.24,.06),(.27,.036),(.31,.022),(.36,.014),(.52,.0),(.70,.004),(.82,.016),(.92,.034),(.98,.054),(1.03,.078),(1.10,.12))
Dfrt=F((.24,.07),(.28,.035),(.33,.018),(.40,.006),(.50,.0),(.585,.012),(.635,.045),(.68,.085),(.74,.125),(.80,.185),(.84,.25))
Drear=F((.32,.08),(.36,.035),(.42,.012),(.50,.0),(.60,.002),(.64,.010),(.68,.030),(.715,.052),(.80,.075),(.95,.088),(1.03,.105),(1.08,.15))
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def weights(x): f=smooth(1.55,2.22,x); r=smooth(-1.75,-2.32,x); return f,r
def inset(x,z): f,r=weights(x); return (1-f-r)*Dside(z)+f*Dfrt(z)+r*Drear(z)
ZTOP=F(*_bump([(-2.44,1.0),(-2.2,1.022),(-1.8,1.05),(-1.4,1.068),(-1.0,1.066),(-.5,1.05),(0,1.036),(.5,1.02),(1.0,1.012),(1.3,.99),(1.6,.948),(1.9,.885),(2.1,.838),(2.24,.812),(2.375,.80)],[(-2.4,A('topR')),(-.5,A('topM')),(.9,A('topM')),(2.2,A('topF'))]))
ZBOT=F(*_bump([(-2.44,.36),(-2.2,.335),(-1.8,.30),(-1.3,.27),(0,.275),(1.06,.272),(1.4,.26),(1.8,.245),(2.375,.25)],[(-2.4,A('botR')),(-1.2,A('botM')),(1.2,A('botM')),(2.0,A('botF'))]))
def lower(s,t):                            # s along outline (m), t 0 bottom .. 1 shoulder
    p=plan(s); x=p[...,0]; z=ZBOT(x)+(ZTOP(x)-ZBOT(x))*t; q=p-normal(s)*inset(x,z)[...,None]*np.where(True,1,1)
    y=np.maximum(q[...,1],0); return np.stack([q[...,0],y,z],-1)
# ---- bonnet / shelf / boot: height over the plan, inside the shoulder loop
_sh=lower(_ss,np.ones_like(_ss)); LOOPX=(_sh[0,0],_sh[-1,0])
_o=np.argsort(_sh[:,0]); _ux,_ui=np.unique(_sh[_o,0],return_index=True); YE=lambda x:np.interp(x,_ux,_sh[_o,1][_ui]); ZE=lambda x:np.interp(x,_ux,_sh[_o,2][_ui])
ZC=F(*_bump([(-2.36,1.03),(-2.3,1.052),(-2.2,1.066),(-1.9,1.082),(-1.5,1.092),(-.5,1.085),(.6,1.085),(1.1,1.083),(1.4,1.048),(1.7,.99),(1.95,.925),(2.09,.87),(2.19,.81)],[(-2.2,A('boot')),(-1.5,A('boot')),(1.05,A('cowl')),(1.6,A('hood')),(2.05,A('nose'))]))
def deck(x,y):
    ye=np.maximum(YE(x),1e-3); k=np.clip(np.abs(y)/ye,0,1); c=ZE(x)+np.maximum(ZC(x)-ZE(x),0)*smooth(0,.38,YE(x)); return c-(c-ZE(x))*k**2.6
# ---- glasshouse: base loop on the deck -> roof loop
BASE=np.array([(-1.76,0),(-1.75,.25),(-1.71,.48),(-1.58,.675),(-1.24,.785),(-.7,.815),(0,.826),(.55,.822),(.93,.80),(1.09,.70),(1.185,.50),(1.24,.25),(1.26,0)])
TOPL=np.array([(-.93,0,1.418),(-.92,.20,1.414),(-.89,.38,1.402),(-.80,.505,1.392),(-.64,.56,1.405),(-.38,.587,1.422),(-.1,.592,1.428),(.12,.588,1.424),(.295,.570,1.411),(.420,.505,1.398),(.462,.36,1.408),(.480,.18,1.4155),(.485,0,1.418)])
TOPL[:,2]+=A('roof'); TOPL[:4,0]+=A('hdrR'); TOPL[-4:,0]+=A('hdrF'); BASE[:4,0]+=A('baseR')
G=np.arange(len(BASE),dtype=float); GN=G[-1]
def _loop(k): m=np.ones(k.shape[1]); m[1]=-1; e=np.r_[k[1:4][::-1]*m,k,k[-4:-1][::-1]*m]; return AK(np.arange(-3,len(k)+3),e)
_b,_t=_loop(BASE),_loop(TOPL); _gz=None
BULGE=F((0,.012),(2.5,.02),(4,.035),(8,.04),(9.5,.025),(12,.03))
def glass(g,t):
    b=_b(g); T=_t(g); bz=deck(b[...,0],b[...,1])-.004; B=np.concatenate([b,bz[...,None]],-1)
    P=B+(T-B)*t[...,None]; d=T-B; tang=_b.derivative()(g); n=np.stack([-tang[...,1],tang[...,0]],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    bl=BULGE(g)*4*t*(1-t); P[...,0]+=n[...,0]*bl; P[...,1]=np.maximum(P[...,1]+n[...,1]*bl,0); P[...,2]+=bl*.35; return P
_tt=_t(np.linspace(0,GN,900)); _to=np.argsort(_tt[:,0]); RY=lambda x:np.interp(x,_tt[_to,0],_tt[_to,1]); RZ=lambda x:np.interp(x,_tt[_to,0],_tt[_to,2])
ZR=F(*_bump([(-.93+A('hdrR'),1.418),(-.6,1.455),(-.25,1.474),(.05,1.468),(.3,1.445),(.485+A('hdrF'),1.418)],[(-.6,A('roof')),(.3,A('roof'))]))
def roof(x,y):
    k=np.clip(np.abs(y)/np.maximum(RY(x),1e-3),0,1); c=np.maximum(ZR(x),RZ(x)); return c-(c-RZ(x))*k**2.4
