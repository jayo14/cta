# how far the built model's outline is from the outline traced in the photo
import sys,json,bpy,numpy as np; from cam import proj; from PIL import Image,ImageDraw; from scipy.ndimage import distance_transform_edt as D
blend,cj,photo,out=sys.argv[1:5]; cam=np.array(json.load(open(cj))); im=Image.open(photo).convert('RGB'); bpy.ops.wm.open_mainfile(filepath=blend); m=Image.new('1',im.size); d=ImageDraw.Draw(m)
for n in('body','trimparts'):
    me=bpy.data.objects[n].data; uv=proj(cam,np.array([v.co for v in me.vertices]))
    for p in me.polygons: d.polygon([tuple(uv[i]) for i in p.vertices],fill=1)
M=np.array(m); dist=np.where(M,D(M),D(~M)); pts=json.load(open('outline.json')); px=np.array([dist[int(y),int(x)] for x,y in pts]); 
mm=[np.linalg.norm(cam[:3]-c)/cam[6]*1000 for c in([2.2,.5,.6],[-2.3,.5,.8])]; k=np.mean(mm)
print('outline points',len(px),'mean px %.1f  max %.1f  = mean %.0f mm, max %.0f mm on the real car'%(px.mean(),px.max(),px.mean()*k,px.max()*k)); print(px.round(1).tolist())
e=M^np.roll(M,3,0)|M^np.roll(M,3,1); a=np.array(im); a[e]=(255,0,90); im=Image.fromarray(a); d=ImageDraw.Draw(im); [d.ellipse((x-7,y-7,x+7,y+7),outline=(0,90,255),width=4) for x,y in pts]; im.resize((1500,int(1500*im.height/im.width))).save(out)
