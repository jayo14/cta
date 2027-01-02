"""Camera of one video frame from a known footprint, then measurements on its walls. Building metres: x along the front, y up, z out of it."""
import numpy as np
from scipy.optimize import least_squares
CX,CY=960,540
def R(r):
    yaw,pitch,roll=r; cy,sy,cp,sp,cr,sr=np.cos(yaw),np.sin(yaw),np.cos(pitch),np.sin(pitch),np.cos(roll),np.sin(roll)
    f=np.array([sy*cp,sp,cy*cp]); rt=np.array([-cy,0,sy]); up=np.cross(rt,f)
    return np.array([cr*rt+sr*up, -(-sr*rt+cr*up), f])
def proj(P,p):
    q=R(p[1:4])@(np.asarray(P,float)-p[4:7]); return np.array([CX+p[0]*q[0]/q[2],CY+p[0]*q[1]/q[2]])
GUESS=None
def solve(obs,start,extra,prior=None):
    """obs: (function of extras -> xyz, pixel, sigma)"""
    def res(p):
        e=p[7:]; r=np.concatenate([(proj(f(e),p)-np.array(px))/s for f,px,s in obs]); return np.concatenate([r,prior(p)]) if prior else r
    if GUESS is not None: return least_squares(res,np.r_[GUESS,extra],x_scale=np.r_[300,.3,.2,.1,20,20,20,np.ones(len(extra))*3],loss='soft_l1',max_nfev=200)
    best=None
    for yaw in np.linspace(0,2*np.pi,8,endpoint=False):
        for F in (1300,1700):
            d=np.array([np.sin(yaw),0,np.cos(yaw)]); c=np.array(start,float)-d*60+[0,25,0]; 
            try: s=least_squares(res,np.r_[F,yaw,-.35,0,c,extra],x_scale=np.r_[300,.3,.2,.1,20,20,20,np.ones(len(extra))*3],loss='soft_l1',max_nfev=400)
            except Exception: continue
            q=R(s.x[1:4])@(np.array(start)-s.x[4:7])
            if s.x[0]>300 and q[2]>0 and (best is None or s.cost<best.cost): best=s
    return best
def ray(px,p): d=R(p[1:4]).T@np.array([(px[0]-CX)/p[0],(px[1]-CY)/p[0],1]); return p[4:7],d
def on(px,p,axis,val): c,d=ray(px,p); return c+d*(val-c[axis])/d[axis]
def err(s): J=s.jac; n=max(1,len(s.fun)-len(s.x)); return np.sqrt(np.diag(np.linalg.pinv(J.T@J))*max(1,2*s.cost/n))
def report(name,obs,start,ex,prior=None):
    s=solve(obs,start,ex,prior); p=s.x; e=err(s); r=[np.round(proj(f(p[7:]),p)-px,1).tolist() for f,px,_ in obs]
    print(f'== {name}: f {p[0]:.0f}±{e[0]:.0f} cam {p[4:7].round(1)} roll {np.degrees(p[3]):.1f} extras',[f'{a:.2f}±{b:.2f}' for a,b in zip(p[7:],e[7:])],'\n   miss px',r)
    c=p[4:7]; d=R(p[1:4])[2]; print('   LOOK',[*c.round(2).tolist(),*(c+d*40).round(2).tolist(),round(float(np.degrees(2*np.arctan(540/p[0]))),2)]); return p
def tall(top,foot,p):
    g=on(foot,p,1,0); c,d=ray(top,p); return round(float((c+d*(((g-c)[[0,2]]@d[[0,2]])/(d[[0,2]]@d[[0,2]])))[1]),2)
