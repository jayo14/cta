# true 3D places of the plotted points: the same face seen from two sides, left and right alike
import numpy as np; from scipy.optimize import least_squares; from scipy.optimize import linear_sum_assignment; from scipy.spatial.transform import Rotation as Ro; from scipy.spatial.distance import cdist
Z=np.load('lm.npz'); F,Q=Z['front'],Z['quarter']; n=len(F); ipd=np.linalg.norm(F[468,:2]-F[473,:2]); mm=63.0/ipd
A=np.stack([F[:,0],-F[:,1],-F[:,2]],1)*mm; c=(A[468]+A[473])/2; A-=c; ax=A[473]-A[468]; roll=np.arctan2(ax[1],ax[0]); print('roll',np.degrees(roll))
M=A*[-1,1,1]; i,j=linear_sum_assignment(cdist(A,M)); tw=j; print('mirror gap mm',np.round(np.percentile(np.linalg.norm(A-M[tw],axis=1),[50,95]),2)); assert (tw[tw]==np.arange(n)).mean()>.95
D=1400.0   # camera distance, mm: a portrait lens
def proj(X,r,t,s): Y=Ro.from_rotvec(r).apply(X)+[t[0],t[1],0]; k=D/(D-Y[:,2]); return Y[:,:2]*k[:,None]*s
qf=np.stack([F[:,0],-F[:,1]],1)*mm-c[:2]; qq=np.stack([Q[:,0],-Q[:,1]],1)*mm; cq=(qq[468]+qq[473])/2; qq-=cq
MR=[Z['front_M'][:3,:3],Z['quarter_M'][:3,:3]]; yaw=np.arctan2(MR[1][0,2],MR[1][2,2]); print('yaw guess',np.degrees(yaw))
r0=np.array([0,yaw,0]); X0=(A+A[tw]*[-1,1,1])/2
wq=np.ones(n); 
def unpack(v): return v[:3*n].reshape(-1,3),v[3*n:3*n+3],v[3*n+3:3*n+5],v[3*n+5],v[3*n+6:3*n+9],v[3*n+9:3*n+11],v[3*n+11]
def res(v):
    X,rf,tf,sf,rq,tq,sq=unpack(v); S=X[tw]*[-1,1,1]; vis=np.clip((Ro.from_rotvec(rq).apply(NR)[:,2]+.15)/.5,.03,1)
    return np.concatenate([((proj(X,rf,tf,sf)-qf)*1.6).ravel(),((proj(X,rq,tq,sq)-qq)*vis[:,None]*1.0).ravel(),((X-S)*1.2).ravel(),((X[:,2]-X0[:,2])*.10),[(sf-1)*200,rf[0]*30,rf[2]*30]])
# rough outward normals: from the middle of the head
NR=X0-np.array([0,-15,-75.]); NR/=np.linalg.norm(NR,axis=1,keepdims=True)
from scipy.sparse import lil_matrix
v0=np.r_[X0.ravel(),0,0,0,0,0,1,r0,0,0,1]; m=len(res(v0)); J=lil_matrix((m,len(v0)),dtype=int)
for k in range(n):
    for a in (2*k,2*k+1,2*n+2*k,2*n+2*k+1): J[a,3*k:3*k+3]=1
    for a in range(3): J[4*n+3*k+a,3*k+a]=1; J[4*n+3*k+a,3*tw[k]+a]=1
    J[7*n+k,3*k+2]=1
J[:,3*n:]=1; r=least_squares(res,v0,jac_sparsity=J,loss='soft_l1',f_scale=1.5,max_nfev=80); X,rf,tf,sf,rq,tq,sq=unpack(r.x)
print('front tilt',np.degrees(rf).round(1),'quarter',np.degrees(rq).round(1),'scale',round(sq,3)); ef=np.linalg.norm(proj(X,rf,tf,sf)-qf,axis=1); eq=np.linalg.norm(proj(X,rq,tq,sq)-qq,axis=1); print('error mm: front median %.2f, quarter median %.2f, 90%% %.2f'%(np.median(ef),np.median(eq),np.percentile(eq,90)))
X=(X+X[tw]*[-1,1,1])/2; print('nose tip',X[1].round(1),'chin',X[152].round(1),'forehead',X[10].round(1),'ear side',X[454].round(1),X[234].round(1),'outer eye',X[263].round(1),'inner',X[362].round(1),'lip up',X[0].round(1),'low',X[17].round(1))
np.savez('face3d.npz',X=X,tw=tw,rf=rf,tf=tf,sf=sf,rq=rq,tq=tq,sq=sq,D=D,mm=mm,c=c,cq=cq)
