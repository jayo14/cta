# How far the finished model's outline is from outlines traced in the photos. Points are readings of the ruler sheets (zoom k, offset o).
import bpy,sys,json,numpy as np; sys.path.insert(0,'.'); from cam import project,SIZE; from PIL import Image,ImageDraw; from scipy.ndimage import distance_transform_edt as D
T={'left':(1.1,0,[(362,135),(425,105),(470,97),(700,70),(920,45),(1130,33),(1345,22),(1565,28),(1685,100),(1745,183),(1770,360),(1795,550),(1815,750),(1830,880),(1912,935),(1912,1000),(1815,1040),(1160,1078),(700,1090),(200,515),(172,545),(150,655),(165,740),(205,800),(40,967),(90,915),(150,885),(380,1085),(430,1125),(30,1120),(172,1258),(1717,1140),(1565,1288),(1240,1078)]),
 'front':(1.25,60,[(240,22),(500,-2),(750,-6),(1000,-2),(1255,20),(212,330),(192,560),(190,900),(200,1080),(225,1300),(245,1390),(1285,400),(1306,590),(1305,900),(1290,1080),(1270,1300),(1240,1390),(38,300),(60,135),(190,140),(1300,125),(1425,120),(1455,290),(752,1765),(690,1700),(822,1700)]),
 'rear':(1.25,0,[(90,805),(120,600),(145,400),(150,300),(165,180),(200,100),(260,55),(345,40),(750,37),(1110,42),(1250,70),(1325,150),(1335,250),(1335,400),(1355,600),(1383,797),(92,1000),(38,1362),(1428,1360),(1390,1200),(40,1690),(160,1805),(1325,1805)]),
 'fl':(1.4,0,[(250,215),(420,110),(560,72),(700,48),(940,40),(1170,115),(1180,280),(1240,220),(1400,350),(1495,470),(1525,600),(1553,920),(1575,1180),(1605,1280),(1540,1625),(1050,1440),(700,1472),(48,470),(65,325),(45,760),(100,975),(150,560),(95,1220),(270,1728)])}
bpy.ops.wm.open_mainfile(filepath='out/car.blend'); K=json.load(open('cams.json'))['cam']; O=[]
for n,at in(('body',[(0,0,0,1)]),('fork',[(.995,0,.205,1)]),('wheel',[(.995,0,.205,1),(-.995,.575,.205,1),(-.995,-.575,.205,-1)])):
    o=bpy.data.objects[n]; V=np.array([v.co for v in o.data.vertices]); F=[p.vertices[:] for p in o.data.polygons]; O+=[(V*[1,s,1]+[x,y,z],F) for x,y,z,s in at]
S=[]
for v,(k,oy,p) in T.items():
    c=np.array(K[v]); im=Image.open(f'photo_{v}.png').convert('RGB'); m=Image.new('1',im.size); d=ImageDraw.Draw(m)
    for V,F in O: uv=project(c,V); [d.polygon([tuple(uv[i]) for i in f],fill=1) for f in F]
    M=np.array(m); q=np.where(M,D(M),D(~M)); p=np.array(p)/k+[0,oy]; e=np.array([q[min(max(int(y),0),M.shape[0]-1),min(max(int(x),0),M.shape[1]-1)] for x,y in p]); mm=np.linalg.norm(c[:3]-[0,0,.9])/c[6]*1000*e
    print('%-5s %2d points  mean %.0f mm  max %.0f mm'%(v,len(p),mm.mean(),mm.max()),' worst (ruler x,y):',[(T[v][2][i],round(mm[i])) for i in np.argsort(-mm)[:4]])
    E=M^np.roll(M,2,0)|M^np.roll(M,2,1); a=np.array(im); a[E]=(255,0,200); im=Image.fromarray(a); d=ImageDraw.Draw(im); [d.ellipse((x-6,y-6,x+6,y+6),outline=(0,90,255),width=3) for x,y in p]; S.append(im.resize((int(900*im.width/im.height),900)))
W=Image.new('RGB',(sum(i.width for i in S),900)); x=0
for i in S: W.paste(i,(x,0)); x+=i.width
W.save('out/check.jpg',quality=88)
