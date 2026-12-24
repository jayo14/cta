# Solve where the camera stood, from known car dimensions + left/right symmetry. x forward, y left, z up; metres; origin mid-wheelbase on the ground.
import numpy as np, json
from scipy.optimize import least_squares
W,H=2416,1196; WB=2.72
R=.323; YR=.87; PPY=150
YF=.7725+.0825      # wheel-cover face = half the track + half the rim width (1.545 m track, 6.5 in rim)
def rot(yaw,pitch,roll):
    f=np.array([np.cos(pitch)*np.cos(yaw),np.cos(pitch)*np.sin(yaw),np.sin(pitch)]); r=np.cross(f,[0,0,1.]); r/=np.linalg.norm(r); u=np.cross(r,f)
    c,s=np.cos(roll),np.sin(roll); return np.array([c*r+s*u,-s*r+c*u,f])
def proj(cam,P):
    P=np.atleast_2d(P); q=(P-cam[:3])@rot(*cam[3:6]).T; return np.c_[cam[7]+cam[6]*q[:,0]/q[:,2], cam[8]-cam[6]*q[:,1]/q[:,2]]
def ring(cx,y,r,z=R): a=np.radians([90,-90]); return [[cx,y,z+r],[cx,y,z-r]]
sym={'screen_top':((1405,214),(990,186)),'cowl':((1187,450),(675,387)),'grille':((415,670),(186,607)),'lamp_tip':((361,742),(137,675))}
guess={'screen_top':(.35,.55,1.38),'cowl':(1.0,.7,.98),'grille':(2.2,.42,.68),'lamp_tip':(2.25,.5,.55)}
S=list(sym)
def unpack(p):
    cam=p[:9]; yf,rr=p[9:11]; pts={k:p[11+3*i:14+3*i] for i,k in enumerate(S)}; return cam,yf,rr,pts
def res(p):
    cam,yf,rr,pts=unpack(p); e=[]
    def add(P,uv,w=1): e.extend((w*(proj(cam,P)[0]-uv)).tolist())
    for cx,hub,t,b,l,r in ((WB/2,(1006,932),(1016,797.6),(990,1064),(890,944),(1114,912)),(-WB/2,(2077.6,726),(2082,628),(2072,833.6),(2013.6,732),(2140,712))):
        add([cx,yf,R],hub,1)
        q=proj(cam,np.array([[cx+rr*np.cos(a),yf-.01,R+rr*np.sin(a)] for a in np.linspace(0,2*np.pi,73)]))
        e+= [q[:,1].min()-t[1], q[:,1].max()-b[1], q[:,0].min()-l[0], q[:,0].max()-r[0]]
    for k in S:
        P=pts[k]; add(P,sym[k][0]); add(P*[1,-1,1],sym[k][1])
    add([2.30,0,.0]+np.array([0,0,p[-1]]),(241,657))
    C=rot(*cam[3:6]).T                              # each wheel opening is centred on its wheel (edges traced at two heights)
    for cx,yb,prs in ((WB/2,.90,(((850,805),(1170,770)),((822,890),(1193,850)))),(-WB/2,YR,(((1975,690),(2185,630)),))):
        for pr in prs:
            v=[C@np.array([(q[0]-cam[7])/cam[6],-(q[1]-cam[8])/cam[6],1.]) for q in pr]; e.append(((sum(cam[0]+w[0]*(yb-cam[1])/w[1] for w in v))/2-cx)*200)
    for x,uv in ((WB/2,1118),(-WB/2,881)): e.append(.5*(proj(cam,[x,yf-.02,0])[0][1]-uv))
    e.append(proj(cam,[-.25,.12,1.475])[0][1]-133)
    e+=[ (yf-YF)/.003, (rr-.2035)/.0015, (cam[7]-W/2)/60, (cam[8]-H/2)/PPY, cam[5]/.01, (p[-1]-.66)/.05 ]
    return np.array(e)
p0=np.r_[[5.5,3.6,1.6],np.radians([213,-6,0]),2400,W/2,H/2,.80,.205,np.ravel([guess[k] for k in S]),.66]
if __name__=='__main__':
  best=min((least_squares(res,np.r_[[a,b,1.6],np.radians([np.degrees(np.arctan2(-b,-a))%360,-6,0]),f,p0[7:]],x_scale=np.maximum(np.abs(p0),.05),max_nfev=600) for a,b,f in ((5.5,3.6,2400),(7,4.5,3000),(4.5,4,2000),(9,6,4000))),key=lambda r:r.cost)
  cam,yf,rr,pts=unpack(best.x); r=best.fun
  print('cost',best.cost,'max px',np.abs(r[:-6]).max(),'rms px',np.sqrt((r[:-6]**2).mean()))
  print('cam pos',cam[:3].round(3),'ang',np.degrees(cam[3:6]).round(2),'f',cam[6].round(),'pp',cam[7:].round(1),'yf',yf.round(3),'rr',rr.round(3)); [print(k,v.round(3)) for k,v in pts.items()]
  json.dump(list(cam),open('cam_fit.json','w'))
