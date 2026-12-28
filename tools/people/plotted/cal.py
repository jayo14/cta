# make the lit skin in the render the same colour as in the picture: measured on forehead, cheeks and chin, not guessed
import numpy as np, os, json; from PIL import Image
P=np.load('face3d.npz'); lm=np.load('lm.npz')['front']; f=(np.asarray(Image.open('front.png').convert('RGB'),float)/255)**2.2; r=(np.asarray(Image.open('s0.png').convert('RGB'),float)/255)**2.2
import mediapipe as mp; from mediapipe.tasks import python as T; from mediapipe.tasks.python import vision as V
d=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=os.path.expanduser('~/.cache/plot/face.task')))); im=Image.open('s0.png').convert('RGB'); q=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.asarray(im).copy())); l=np.array([(p.x*im.width,p.y*im.height) for p in q.face_landmarks[0]])
a=np.linalg.norm(lm[468,:2]-lm[473,:2]); b=np.linalg.norm(l[468]-l[473]); ks=[151,9,50,280,205,425,187,411,199,200,118,347]; g=lambda I,p,h:np.median(I[int(p[1]-h):int(p[1]+h),int(p[0]-h):int(p[0]+h)].reshape(-1,3),0)
A=np.array([g(f,lm[k],a*.05) for k in ks]); B=np.array([g(r,l[k],b*.05) for k in ks]); k=np.median(A/B,0); print('picture / render, by channel',k.round(2)); old=np.array(open('gain.txt').read().split(),float) if os.path.exists('gain.txt') else np.ones(3); open('gain.txt','w').write(' '.join(map(str,np.clip(old*k,.3,4))))
n=lambda L:(L-(L[468]+L[473])/2)/np.linalg.norm(L[468]-L[473])*63; e=np.linalg.norm(n(lm[:,:2])-n(l),axis=1); print('plotted points, render against picture: median %.1f mm, 90%% under %.1f mm'%(np.median(e),np.percentile(e,90)))
os._exit(0)
