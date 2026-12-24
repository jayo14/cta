# Solve where each camera stood, from known car dimensions + left/right symmetry. x forward, y left, z up; metres; origin mid-wheelbase on the ground.
# photos.json holds what was read off each photo (pixels); every photo gets its own camera, and points named the same in two photos are the same point on the car.
import numpy as np, json, os
from scipy.optimize import least_squares
CAR=json.load(open('car.json')); AX=CAR['axle']; TR=CAR['track']; R=CAR['radius']; RIM=CAR['rim']; FACE=CAR['face']   # rim: radius of the bright rim edge; face: how far it stands outside the track line
PH=json.load(open('photos.json')); W,H=PH['front']['size']
def rot(yaw,pitch,roll):
    f=np.array([np.cos(pitch)*np.cos(yaw),np.cos(pitch)*np.sin(yaw),np.sin(pitch)]); r=np.cross(f,[0,0,1.]); r/=np.linalg.norm(r); u=np.cross(r,f)
    c,s=np.cos(roll),np.sin(roll); return np.array([c*r+s*u,-s*r+c*u,f])
def proj(cam,P):
    P=np.atleast_2d(P); q=(P-cam[:3])@rot(*cam[3:6]).T; return np.c_[cam[7]+cam[6]*q[:,0]/q[:,2], cam[8]-cam[6]*q[:,1]/q[:,2]]
A=np.linspace(0,2*np.pi,73)
def wheels(cam,ph,rr,face):
    e=[]; sd=ph.get('side',1)
    for k,w in ph['wheels'].items():
        cx,y=(AX,TR[0]) if k=='f' else (-AX,TR[1]); y=(y+face)*sd
        q=proj(cam,np.c_[cx+rr*np.cos(A),0*A+y,R+rr*np.sin(A)]); 
        for i,(name,fn) in enumerate((('t',np.min),('b',np.max),('l',np.min),('r',np.max))):
            if name in w: e.append(fn(q[:,1 if i<2 else 0])-w[name])
        if 'hub' in w: e+=(proj(cam,[cx,y-.012*sd,R])[0]-w['hub']).tolist()
        if 'ground' in w: e.append(.5*(proj(cam,[cx,y-.02*sd,0])[0][1]-w['ground']))
    return e
def solve(name,starts):
    ph=PH[name]; W,H=ph['size']; S=list(ph['pairs'])
    def res(p):
        cam=p[:9]; e=wheels(cam,ph,p[9],p[10])
        for i,k in enumerate(S):
            P=p[11+3*i:14+3*i]; a,b=ph['pairs'][k]                      # a: car's left, b: its right
            e+=(proj(cam,P)[0]-a).tolist()+(proj(cam,P*[1,-1,1])[0]-b).tolist()
        for P,uv,w in ph.get('known',[]):                               # points whose place is known (null = not known, skipped by weight on that pixel axis)
            q=proj(cam,P)[0]; e+=[w*(a-b) for a,b in zip(q,uv) if b is not None]
        for i,k in enumerate(S): e+=((p[11+3*i:14+3*i]-ph['guess'][k])/.12).tolist()
        return np.array(e+[(p[9]-RIM)/.003,(p[10]-FACE)/.01,(cam[7]-W/2)/60,(cam[8]-H/2)/100,cam[5]/.012])
    G=np.ravel([ph['guess'][k] for k in S]); best=None
    for x,y,z,f in starts:
        yaw=np.degrees(np.arctan2(-y,-x)); p0=np.r_[[x,y,z],np.radians([yaw,-4,0]),f,W/2,H/2,RIM,FACE,G]
        r=least_squares(res,p0,x_scale=np.maximum(np.abs(p0),.05),max_nfev=400); best=r if best is None or r.cost<best.cost else best
    p=best.x; n=len(best.fun)-5-3*len(S); e=best.fun[:n]
    print(name,'rms %.1f max %.1f px'%(np.sqrt((e**2).mean()),np.abs(e).max()),'at',p[:3].round(2),'turn',np.degrees(p[3:6]).round(1),'f',round(p[6]),'centre',p[7:9].round(),'rim',p[9].round(3),'face',p[10].round(3)); print('   ',e.round(1).tolist())
    for i,k in enumerate(S): print('   ',k,p[11+3*i:14+3*i].round(3))
    return p[:9].tolist()
if __name__=='__main__':
    out={}
    for n,ph in PH.items(): out[n]=solve(n,ph['starts'])
    json.dump(out['front'],open('cam_fit.json','w')); json.dump(out,open('cams.json','w'))
