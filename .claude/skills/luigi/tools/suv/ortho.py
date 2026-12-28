# Flatten the photos onto the fitted body: true-scale pictures with rulers in metres, to read a car's panels off directly.
# usage: ortho.py side|nose|tail|top PHOTO OUT.png A0 A1 B0 B1 [px per metre] [step]     side: x,z   nose/tail: y,z   top: x,y.   PHOTO is a name in photos.json; '-name' takes the car's other side
import sys,json,numpy as np; from PIL import Image,ImageDraw; from scipy.ndimage import map_coordinates; from scipy.interpolate import griddata
import cam as K; from carbody import *
what,ph,out=sys.argv[1:4]; a0,a1,b0,b1=map(float,sys.argv[4:8]); S_=float(sys.argv[8]) if len(sys.argv)>8 else 600; step=float(sys.argv[9]) if len(sys.argv)>9 else .1
flip=ph[0]=='-'; ph=ph.lstrip('-'); info=json.load(open('photos.json'))['photos'][ph]; c=np.array(json.load(open('cams.json'))[ph]); im=np.asarray(Image.open(info['file']).convert('RGB'),float)
def grid(f,u,v): U,V=np.meshgrid(u,v,indexing='ij'); return f(U.ravel(),V.ravel())
P=[grid(lower,np.linspace(0,LEN,700),np.linspace(0,1,120)),grid(glass,np.linspace(0,GN,500),np.linspace(0,1,60))]
x=np.linspace(*LOOPX,400); k=np.linspace(0,1,70); X,Kk=[q.ravel() for q in np.meshgrid(x,k,indexing='ij')]; bm=np.stack([X,Kk*YE(X),deck(X,Kk*YE(X))],-1); keep=(X>.6)|(what=='top'); P.append(bm[keep])
x=np.linspace(*ROOFX,300); X,Kk=[q.ravel() for q in np.meshgrid(x,k,indexing='ij')]; P.append(np.stack([X,Kk*RY(X),roof(X,Kk*RY(X))],-1)); P=np.concatenate(P)
ax=dict(side=(0,2,1),nose=(1,2,0),tail=(1,2,0),top=(0,1,2))[what]; sg=-1 if what=='tail' else 1
if what in('nose','tail','top'): P=np.r_[P,P*[1,-1,1]] if what!='top' else P
if what in('nose','tail'): P=P[(P[:,0]>.3) if what=='nose' else (P[:,0]<-1.2)]
W,H=int((a1-a0)*S_),int((b1-b0)*S_); ij=np.stack([((P[:,ax[0]]-a0)*S_).astype(int),((b1-P[:,ax[1]])*S_).astype(int)],-1); d=P[:,ax[2]]*sg                      # nearest surface to the viewer, on a coarse grid, then smoothed over
q=4; gw,gh=W//q+1,H//q+1; D=np.full((gh,gw),-1e9); g=ij//q; ok=(g[:,0]>=0)&(g[:,0]<gw)&(g[:,1]>=0)&(g[:,1]<gh); np.maximum.at(D,(g[ok,1],g[ok,0]),d[ok]); v=D>-1e8; yy,xx=np.nonzero(v)
YY,XX=np.mgrid[0:H,0:W]; F=griddata(np.c_[xx,yy]*q+q/2,D[v],(XX,YY),'linear'); A=a0+XX/S_; B=b1-YY/S_; Q=np.zeros((H,W,3)); Q[...,ax[0]]=A; Q[...,ax[1]]=B; Q[...,ax[2]]=np.nan_to_num(F)*sg
side=info['side']*(-1 if flip else 1); R=Q.reshape(-1,3)*([1,side,1] if what in('side','top') else [1,1,1]); uv=K.proj(c,R); I=np.stack([map_coordinates(im[...,i],[uv[:,1],uv[:,0]],order=1,cval=0) for i in range(3)],-1).reshape(H,W,3); I[np.isnan(F)]=(40,40,60)
if what in('nose','tail'): pass
o=Image.fromarray(I.astype('uint8')); dr=ImageDraw.Draw(o)
for a in np.arange(np.ceil(a0/step)*step,a1,step): X=(a-a0)*S_; dr.line((X,0,X,H),fill=(255,0,120) if abs(a/.1-round(a/.1))<.02 else (255,150,190)); dr.text((X+2,1),f'{a:.2f}',fill=(0,255,255))
for b in np.arange(np.ceil(b0/step)*step,b1,step): Y=(b1-b)*S_; dr.line((0,Y,W,Y),fill=(255,0,120) if abs(b/.1-round(b/.1))<.02 else (255,150,190)); dr.text((1,Y+1),f'{b:.2f}',fill=(0,255,255))
o.save(out); print(out,o.size)
