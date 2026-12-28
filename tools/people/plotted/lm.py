import numpy as np, mediapipe as mp, os, sys
from PIL import Image, ImageDraw
from mediapipe.tasks import python as T; from mediapipe.tasks.python import vision as V
R=os.environ.get("PICTURES",".")+"/"; O=os.environ.get("PLOT",".")+"/f/reference/"
det=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=os.path.expanduser('~/.cache/plot/face.task')),output_facial_transformation_matrixes=True,num_faces=1))
c=Image.open(R+'c.png'); out={}
crops={'front':c.crop((0,0,1288,1449)),'quarter':c.crop((1288,0,2576,1449))}
for n,im in crops.items():
    im.save(O+n+'.png'); r=det.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.asarray(im))); l=np.array([(p.x*im.width,p.y*im.height,p.z*im.width) for p in r.face_landmarks[0]]); out[n]=l; out[n+'_M']=np.array(r.facial_transformation_matrixes[0]); print(n,l.shape,np.round(out[n+'_M'][:3,:3],2).tolist()); d=ImageDraw.Draw(im)
    for x,y,_ in l: d.ellipse((x-2.5,y-2.5,x+2.5,y+2.5),fill=(0,255,80))
    im.save(O+n+'_dots.jpg')
np.savez(O+'lm.npz',**out); a,b=(Image.open(O+f'{n}_dots.jpg') for n in crops); W=Image.new('RGB',(2576,1449)); W.paste(a,(0,0)); W.paste(b,(1288,0)); W.resize((1800,1012)).save(O+'dots.jpg',quality=90)
