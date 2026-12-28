# A head built from nothing but the plotted points and the pictures. Surface = distance from an upright axis through the middle of the head, for every direction and height.
import numpy as np, scipy.ndimage as nd; from scipy.interpolate import RBFInterpolator, PchipInterpolator as PC, RegularGridInterpolator as RG; from scipy.spatial import Delaunay, cKDTree; from scipy.spatial.transform import Rotation as Ro; from PIL import Image; from matplotlib.path import Path
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
P=np.load('face3d.npz'); X=P['X']; AXV=lambda v:-76.0-28*sm(-72,-116,v); K=78.0                       # axis at z=-76; K turns an angle into millimetres
LE=[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]; RE=[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246]
LO=[61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185]; LI=[78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191]
def spline(q,n=12): # closed Catmull-Rom
    q=np.asarray(q,float); o=[]
    for i in range(len(q)):
        a,b,c,d=q[i-1],q[i],q[(i+1)%len(q)],q[(i+2)%len(q)]; t=np.linspace(0,1,n,endpoint=False)[:,None]; o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3))
    return np.concatenate(o)
cyl=lambda p:np.stack([np.arctan2(p[...,0],p[...,2]-AXV(p[...,1]))*K,p[...,1],np.hypot(p[...,0],p[...,2]-AXV(p[...,1]))],-1)
def back(u,v,r): a=u/K; return np.stack([r*np.sin(a),v,AXV(v)+r*np.cos(a)],-1)
# eyes: middle of each ball from the plotted iris, and lids laid on it
R=12.0; BALL={}
Y=X.copy()
for sgn,ring,ir in((1,LE,473),(-1,RE,468)):
    rim=X[ring]; c=np.array([X[ir,0],X[ir,1],0]); d=np.hypot(rim[:,0]-c[0],rim[:,1]-c[1]); near=d<9; c[2]=np.mean(rim[near,2]-np.sqrt((R+.7)**2-d[near]**2)); BALL[sgn]=c; k=d/(R+.7); z=c[2]+(R+.7)*np.where(k<.78,np.sqrt(np.clip(1-k*k,0,1)),np.sqrt(1-.78**2)-(k-.78)*.95); Y[ring,2]=.35*rim[:,2]+.65*z
print('eyeballs',{k:v.round(1).tolist() for k,v in BALL.items()})
# the skull, the nape and the neck, where no point was plotted: half width and depth by height
yy=np.array([99.5,98.5,95,87,74,55,32,8,-18,-42,-66,-88,-108,-125,-150,-175]); wid=np.array([2,14,28,44,57,67,71,72,69.5,63,54.5,47.5,44,43.5,47,52]); bk=np.array([2,18,38,59,76,88,95,95,88,74,61,48,44,44,46,50]); fr=np.array([2,18,36,54,72,88,93,93,90,86,84,60,41,41,42,44])
W,B,Fz=(PC(yy[::-1],a[::-1]) for a in(wid,bk,fr))
def skull(u,v):
    a=u/K; s,c=np.sin(a),np.cos(a); w=W(v); d=np.where(c<0,B(v),Fz(v)); n=2.15; return 1/((np.abs(s)/w)**n+(np.abs(c)/d)**n)**(1/n)
C=cyl(Y); keep=np.ones(len(C),bool); keep[468:]=False
EDGE=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
oval=C[EDGE]; pts=[C[keep]]; g=np.stack(np.meshgrid(np.arange(-245,246,14.),np.arange(-172,99,11.)),-1).reshape(-1,2); po=Path(np.c_[oval[:,0]*1.0,oval[:,1]]); far=cKDTree(spline(oval[:,:2],6)).query(g)[0]; out=~po.contains_points(g)&(far>17)
# the forehead goes on over the skull as plotted; under the jaw the neck starts well behind the chin
g=g[out]; pts.append(np.c_[g,skull(g[:,0],g[:,1])]); jaw=C[[361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132]]; rn=skull(jaw[:,0],jaw[:,1]-13)
for dy,k in((-3.5,.80),(-7,.42),(-11.5,.10)): pts.append(np.c_[jaw[:,0]*(1-.0*k),jaw[:,1]+dy,rn+(jaw[:,2]-rn)*k])
q=pts[1]; far2=cKDTree(np.r_[jaw[:,:2]-[0,6],jaw[:,:2]]).query(q[:,:2])[0]; pts[1]=q[far2>10]
D=np.concatenate(pts); f=RBFInterpolator(D[:,:2],D[:,2],neighbors=90,smoothing=.06,kernel='thin_plate_spline')
gu=np.linspace(-np.pi*K,np.pi*K,820); gv=np.linspace(-172,99,460); G=np.stack(np.meshgrid(gu,gv,indexing='ij'),-1).reshape(-1,2); r=np.concatenate([f(q) for q in np.array_split(G,60)]).reshape(820,460); r=np.clip(r,1,130)
# the line between the lips
li=C[LI][:,:2]; rgt,lft=C[308,:2],C[78,:2]; up=[78,191,80,81,82,13,312,311,310,415,308]; lo=[78,95,88,178,87,14,317,402,318,324,308]; line=(C[up,:2]+C[lo,:2])/2; L=np.stack([np.interp(np.linspace(0,1,200),np.linspace(0,1,11),line[:,k]) for k in(0,1)],1); d=cKDTree(L).query(G)[0].reshape(820,460); r-=1.5*np.exp(-(d/.9)**2)
rb=nd.gaussian_filter(r,(5,6)); kb=sm(-101,-107,gv)[None]; r=r*(1-kb)+rb*kb
np.savez('surf.npz',gu=gu,gv=gv,r=r,BL=BALL[1],BR=BALL[-1],R=R); rad=RG((gu,gv),r,bounds_error=False,fill_value=None)
# points: rings round the eyes, fine on the features, coarser behind
eye={s:spline(cyl(Y[q])[:,:2]) for s,q in((1,LE),(-1,RE))}; pt=[]; rim=[]
def ring(q,o): t=np.roll(q,-1,0)-np.roll(q,1,0); n=np.stack([t[:,1],-t[:,0]],1); n/=np.linalg.norm(n,axis=1,keepdims=True); n*=np.sign((n*(q-q.mean(0))).sum(1).mean()); return q+n*o
for s in(1,-1): pt+=[eye[s],ring(eye[s],.5),ring(eye[s],1.1),ring(eye[s],1.9)]
Ls=np.stack([np.interp(np.linspace(0,1,78),np.linspace(0,1,200),L[:,k]) for k in(0,1)],1); lipl=[Ls+[0,o] for o in(-1.6,-.75,0,.75,1.6)]; pt+=lipl; lk=cKDTree(np.concatenate(lipl)); nose=C[1,:2]; feat=np.r_[C[LO,:2],C[LE+RE,:2],C[[1,2,98,327,4,5,195,48,278,64,294],:2]]; ft=cKDTree(feat)
for step,lo_,hi_ in((.75,0,13),(1.3,13,40),(2.4,40,85),(4.2,85,999)):
    a,b=np.meshgrid(np.arange(-np.pi*K,np.pi*K+step,step),np.arange(-171,98.6,step)); a[::2]+=step/2; q=np.stack([a,b],-1).reshape(-1,2); dd=ft.query(q)[0]; q=q[(dd>=lo_)&(dd<hi_)&(np.abs(q[:,0])<=np.pi*K)]; ed=np.min([cKDTree(ring(eye[s],1.9)).query(q)[0] for s in(1,-1)],0); ins=np.any([Path(ring(eye[s],2.4)).contains_points(q) for s in(1,-1)],0); pt.append(q[(ed>step*.55)&~ins&(lk.query(q)[0]>.55)])
seam=np.arange(-171,98.6,3.); pt+=[np.c_[np.full(len(seam),s*np.pi*K),seam] for s in(1,-1)]
U=np.concatenate(pt); T=Delaunay(U).simplices; cen=U[T].mean(1); T=T[~np.any([Path(eye[s]).contains_points(cen) for s in(1,-1)],0)]; V=back(U[:,0],U[:,1],rad(U))
e=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); o=V[T].mean(1); o[:,2]-=AXV(o[:,1]); o[:,1]=0; bad=(e*o).sum(1)<0; T[bad]=T[bad][:,::-1]
nr=len(eye[1]); np.savez('mesh.npz',V=V,T=T,U=U,rims=np.array([np.arange(nr),np.arange(nr)+nr*4])); print('mesh',len(V),'points',len(T),'triangles')
