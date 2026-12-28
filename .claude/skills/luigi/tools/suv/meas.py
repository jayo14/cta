import json,numpy as np
from cam import rot
CAMS={k:np.array(v) for k,v in json.load(open('cams.json')).items()} if __import__('os').path.exists('cams.json') else {}; SIDE={k:v['side'] for k,v in json.load(open('photos.json'))['photos'].items()}
LEVEL=dict(S=lambda a,b:(np.array([a,6.,b]),np.array([0,-1.,0])),F=lambda a,b:(np.array([8.,a,b]),np.array([-1.,0,0])),B=lambda a,b:(np.array([-8.,a,b]),np.array([1.,0,0])),T=lambda a,b:(np.array([a,b,6.]),np.array([0,0,-1.])))      # side (x,z), front (y,z), back (y,z), top (x,y): metres
def ray(uv,view='front'):
    """Line of sight through a pixel, or, for the views S F B T, a level one through a point given in metres. A photo that shows the car's right side is flipped, so everything lands on the left half that gets modelled. '-tail' reads the other half of a photo."""
    if view in LEVEL: return LEVEL[view](*uv)
    v=view.lstrip('-'); c=CAMS[v]; q=np.array([(uv[0]-c[7])/c[6],-(uv[1]-c[8])/c[6]]); u=q
    for _ in range(12 if len(c)>9 else 0): u=q/(1+c[9]*(u@u))                # straighten what the lens bent
    d=np.array([*u,1.])@rot(*c[3:6]); d/=np.linalg.norm(d); m=np.array([1,-1 if (SIDE[v]<0)!=(view[0]=='-') else 1,1]); return c[:3]*m,d*m
def on(uv,axis,val,view='front'): o,d=ray(uv,view); t=(val-o[axis])/d[axis]; return o+t*d
