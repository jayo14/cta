import json,numpy as np
from cam import rot
CAMS={k:np.array(v) for k,v in json.load(open('cams.json')).items()}; SIDE={k:v['side'] for k,v in json.load(open('photos.json'))['photos'].items()}
def ray(uv,view='front'):
    """Line of sight through a pixel. A photo that shows the car's right side is flipped, so everything lands on the left half that gets modelled. '-tail' reads the other half of a photo."""
    v=view.lstrip('-'); c=CAMS[v]; q=np.array([(uv[0]-c[7])/c[6],-(uv[1]-c[8])/c[6]]); u=q
    for _ in range(12 if len(c)>9 else 0): u=q/(1+c[9]*(u@u))                # straighten what the lens bent
    d=np.array([*u,1.])@rot(*c[3:6]); d/=np.linalg.norm(d); m=np.array([1,-1 if (SIDE[v]<0)!=(view[0]=='-') else 1,1]); return c[:3]*m,d*m
def on(uv,axis,val,view='front'): o,d=ray(uv,view); t=(val-o[axis])/d[axis]; return o+t*d
