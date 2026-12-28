import numpy as np, mediapipe as mp, os
from PIL import Image, ImageDraw
from mediapipe.tasks import python as T; from mediapipe.tasks.python import vision as V
U=os.environ['LINEUP']  # the line-up picture; run inside the working folder
det=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=os.path.expanduser('~/.cache/plot/face.task')),output_facial_transformation_matrixes=True,num_faces=1))
I=Image.open(U).convert('RGB'); W=I.width//4; S=Image.new('RGB',(2000,640))
for k,n in enumerate(('oval_classic','heart_shaped','sleek_almond','soft_round')):
    os.makedirs('f/'+n,exist_ok=True); c=I.crop((k*W+(100 if k==0 else 60 if k==1 else 30 if k==2 else 0),220,k*W+(100 if k==0 else 60 if k==1 else 30 if k==2 else 0)+W,1240)); r=det.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.asarray(c).copy())); l=np.array([(p.x*c.width,p.y*c.height,p.z*c.width) for p in r.face_landmarks[0]]); m=np.array(r.facial_transformation_matrixes[0]); ipd=np.linalg.norm(l[468,:2]-l[473,:2]); s=4; c4=c.resize((c.width*s,c.height*s),Image.LANCZOS); c4.save(f'f/{n}/front.png'); np.savez(f'f/{n}/lm.npz',front=l*s,front_M=m); print(n,c.size,'eyes apart %.0f px'%ipd,'yaw %.1f pitch %.1f'%(np.degrees(np.arctan2(m[0,2],m[2,2])),np.degrees(np.arcsin(-m[1,2])))); d=ImageDraw.Draw(c); x0=int(l[1,0]-190); y0=int(l[1,1]-270); 
    a=I.crop((0,0,1,1)); v=c4.crop((x0*s,y0*s,(x0+380)*s,(y0+487)*s)).resize((500,640)); S.paste(v,(k*500,0))
S.save('four.jpg',quality=92); os._exit(0)
