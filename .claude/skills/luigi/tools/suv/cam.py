# Solve where every photo was taken from, all at once: known wheels, and landmarks seen in several photos (or on both sides of the car) being the same point.
# x forward, y left, z up; metres; origin mid-wheelbase on the ground. photos.json holds what was read off each photo, in pixels.
import numpy as np, json
from scipy.optimize import least_squares
CAR=json.load(open('car.json')); AX=CAR['axle']; TR=CAR['track']; R=CAR['radius']; RIM=CAR['rim']; FACE=CAR['face']   # rim: radius of the bright rim edge; face: how far it stands outside the track line
PH=json.load(open('photos.json')); W,H=PH['photos']['front']['size']; NAMES=list(PH['photos']); PTS=PH['points']; PN=list(PTS)
def rot(yaw,pitch,roll):
    f=np.array([np.cos(pitch)*np.cos(yaw),np.cos(pitch)*np.sin(yaw),np.sin(pitch)]); r=np.cross(f,[0,0,1.]); r/=np.linalg.norm(r); u=np.cross(r,f)
    c,s=np.cos(roll),np.sin(roll); return np.array([c*r+s*u,-s*r+c*u,f])
def proj(cam,P):
    P=np.atleast_2d(P); q=(P-cam[:3])@rot(*cam[3:6]).T; u=q[:,:2]/q[:,2:]; u=u*(1+cam[9]*(u**2).sum(1,keepdims=True)) if len(cam)>9 else u; return np.c_[cam[7]+cam[6]*u[:,0], cam[8]-cam[6]*u[:,1]]      # cam[9]: how much the lens bends straight lines
A=np.linspace(0,2*np.pi,73)
def wheels(cam,ph,rr,face):
    e=[]; sd=ph['side']
    for k,w in ph.get('wheels',{}).items():
        cx,y=(AX,TR[0]) if k=='f' else (-AX,TR[1]); y=(y+face)*sd; q=proj(cam,np.c_[cx+rr*np.cos(A),0*A+y,R+rr*np.sin(A)])
        e+=[np.min(q[:,1])-w['t'],np.max(q[:,1])-w['b'],np.min(q[:,0])-w['l'],np.max(q[:,0])-w['r']]; e+=(proj(cam,[cx,y-.015*sd,R])[0]-w['hub']).tolist(); e.append(.4*(proj(cam,[cx,y-.03*sd,.005])[0][1]-w['ground']))
    return e
OB=[[(j,s,uv,PTS[m].get('w',1)) for j,m in enumerate(PN) for s,uv in PTS[m].get('px',{}).get(k,{}).items()] for k in NAMES]; IX=[(np.array([o[0] for o in q]),np.array([[1,1 if o[1]=='L' else -1,1] for o in q]),np.array([o[2] for o in q],float),np.array([[o[3]] for o in q])) for q in OB]
G0=np.array([PTS[m]['at'] for m in PN]); MID=np.array([PH['photos'][k]['size'] for k in NAMES])/2; ZOOM=[(NAMES.index(a),NAMES.index(b)) for a,b in PH.get('same_zoom',[])]
def errs(p,tell=None):
    n=len(NAMES); C=np.c_[p[:9*n].reshape(n,9),np.full(n,p[-1])]; rr,face=p[9*n:9*n+2]; P=p[9*n+2:-1].reshape(-1,3); e=[]
    for i,k in enumerate(NAMES):
        q=wheels(C[i],PH['photos'][k],rr,face); j,sg,uv,w=IX[i]; d=(proj(C[i],P[j]*sg)-uv)*w; e+=[q,d.ravel()]
        if tell is not None: tell.append((k,'wheels',np.round(q,1).tolist())); tell+=[(k,PN[o[0]]+o[1],x.round(1).tolist()) for o,x in zip(OB[i],d)]
    return np.concatenate(e)
def res(p):
    n=len(NAMES); C=p[:9*n].reshape(n,9); P=p[9*n+2:-1].reshape(-1,3)
    return np.r_[errs(p),((C[:,7:9]-MID)/PH.get('centre',20)).ravel(),C[:,5]/.03,[np.log(C[a,6]/C[b,6])/.02 for a,b in ZOOM],((P-G0)/.15).ravel(),(p[9*n]-RIM)/.003,(p[9*n+1]-FACE)/.004,p[-1]/PH.get('bend',.1)]
def solve():
    p=[]
    for k in NAMES: ph=PH['photos'][k]; W,H=ph['size']; x,y,z,f,tx,ty=ph['start']; p+=[x,y,z,np.arctan2(ty-y,tx-x),np.arctan2(.8-z,np.hypot(tx-x,ty-y)),0,f,W/2,H/2]
    p=np.r_[p,RIM,FACE,np.ravel([PTS[m]['at'] for m in PN]),0]; r=least_squares(res,p,x_scale='jac',loss='soft_l1',f_scale=6,max_nfev=60); return r.x
if __name__=='__main__':
    p=solve(); n=len(NAMES); C=np.c_[p[:9*n].reshape(n,9),np.full(n,p[-1])]; t=[]; e=errs(p,t); print('rms %.1f max %.1f px over %d numbers'%(np.sqrt((e**2).mean()),np.abs(e).max(),len(e)),'rim %.3f face %.3f'%tuple(p[9*n:9*n+2]),'lens %.3f'%p[-1])
    for k,c in zip(NAMES,C): print(k,'at',c[:3].round(2),'turn',np.degrees(c[3:6]).round(1),'f',round(c[6]),'centre',c[7:9].round())
    for x in t:
        if x[1]=='wheels' or max(map(abs,x[2]))>7: print('  ',*x)
    pts={m:q.round(4).tolist() for m,q in zip(PN,p[9*n+2:-1].reshape(-1,3))}; [print('  ',m,np.round(q,3).tolist()) for m,q in pts.items()]
    json.dump({k:c.tolist() for k,c in zip(NAMES,C)},open('cams.json','w')); json.dump(C[NAMES.index('front')].tolist(),open('cam_fit.json','w')); json.dump(pts,open('points.json','w'))
