# how far the built model's outline is from the outline traced in the photo, or in each photo when outline.json has several
import sys,json,bpy,numpy as np; from cam import proj; from PIL import Image,ImageDraw; from scipy.ndimage import distance_transform_edt as D
blend,cj,photo,out=sys.argv[1:5]; pts=json.load(open('outline.json')); bpy.ops.wm.open_mainfile(filepath=blend)
if isinstance(pts,dict): cams=json.load(open('cams.json')); ph=json.load(open('photos.json'))['photos']; jobs=[(k,ph[k]['file'],cams[k],[p for s in v for p in s]) for k,v in pts.items()]
else: jobs=[('photo',photo,json.load(open(cj)),pts)]
sheets=[]
for name,file,cam,pt in jobs:
    cam=np.array(cam); im=Image.open(file).convert('RGB'); m=Image.new('1',im.size); d=ImageDraw.Draw(m)
    for n in('body','trimparts','spoiler'):
        o=bpy.data.objects.get(n)
        if o is None: continue
        uv=proj(cam,np.array([v.co for v in o.data.vertices]))
        for p in o.data.polygons: d.polygon([tuple(uv[i]) for i in p.vertices],fill=1)
    M=np.array(m); dist=np.where(M,D(M),D(~M)); px=np.array([dist[min(int(y),M.shape[0]-1),min(int(x),M.shape[1]-1)] for x,y in pt])
    k=np.mean([np.linalg.norm(cam[:3]-c)/cam[6]*1000 for c in([2.2,.5,.6],[-2.3,.5,.8])])
    print('%-6s outline points %d mean px %.1f  max %.1f  = mean %.0f mm, max %.0f mm on the real car'%(name,len(px),px.mean(),px.max(),px.mean()*k,px.max()*k))
    e=M^np.roll(M,3,0)|M^np.roll(M,3,1); a=np.array(im); a[e]=(255,0,90); im=Image.fromarray(a); d=ImageDraw.Draw(im); [d.ellipse((x-7,y-7,x+7,y+7),outline=(0,90,255),width=4) for x,y in pt]; sheets.append(im.resize((1000,int(1000*im.height/im.width))))
W=Image.new('RGB',(1000*min(3,len(sheets)),sheets[0].height*((len(sheets)+2)//3))); [W.paste(s,(i%3*1000,i//3*sheets[0].height)) for i,s in enumerate(sheets)]; W.save(out)
