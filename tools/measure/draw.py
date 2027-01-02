"""Every building of the game's map, drawn over a frame: what has no outline is missing."""
import sys,json
from cam import *
ROOT=__import__('pathlib').Path(__file__).resolve().parents[2]
from PIL import Image,ImageDraw
D=str(ROOT/'apps/client/public/data')+'/'; o=json.load(open(D+'campus-osm.json')); u=json.load(open(D+'campus-2026.json')); ob=json.load(open(D+'campus-openbuildings.json')); pl=json.load(open(D+'campus-places.json'))
names={}
def walk(x):
    if isinstance(x,dict):
        for k,v in x.items():
            if isinstance(v,dict) and 'name' in v: names[k]=v['name']
            walk(v)
walk(pl)
gone=set(map(str,u['remove'] if isinstance(u['remove'],list) else []))
B=[]
for f in o['features']+(ob.get('features') or ob.get('buildings') or []):
    if f.get('pts') and len(f['pts'])>3 and (f.get('t')=='building' or 'building' in f.get('tags',{})): B.append((str(f['id']),u['reshape'].get(str(f['id']),f['pts'])))
B+= [(b['id'],b['pts']) for b in u['buildings'] if 'pts' in b]
def draw(frame,p,out,far=420,H=7):
    im=Image.open(frame).convert('RGB'); g=ImageDraw.Draw(im); M=R(p[1:4]); n=0
    for i,pts in B:
        P=np.array(pts,float)[:,:2]; c=P.mean(0)
        if np.hypot(*(c-p[[4,6]]))>far: continue
        q=[(M@(np.array([x,y,z])-p[4:7])) for y in (0,H) for x,z in P]
        if min(v[2] for v in q)<3: continue
        xy=[(CX+p[0]*v[0]/v[2],CY+p[0]*v[1]/v[2]) for v in q]; m=len(P)
        if max(a[0] for a in xy)<0 or min(a[0] for a in xy)>1920 or min(a[1] for a in xy)>1080: continue
        col='red' if i in gone else 'yellow'; g.line(xy[:m]+[xy[0]],fill=col,width=3); g.line(xy[m:]+[xy[m]],fill='cyan' if i not in gone else 'red',width=1); mx=np.mean(xy[:m],0); g.text(mx,(names.get(i) or i)[:26],fill='white',stroke_fill='black',stroke_width=2,font_size=17); n+=1
    im.save(out,quality=85); print(out,n)
