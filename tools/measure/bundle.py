"""Three shots of the drone video solved together with one lens: heights of the library, the auditorium, the workshops and the cream hall.
usage: bundle.py FOLDER, which holds 15.5.png, 20.5.png and 50.5.png: the frames at those seconds"""
import sys, json, draw
from cam import *
F=sys.argv[1]
def hor(p,pts,s):
    out=[]
    for x,y in pts: d=R(p[1:4]).T@np.array([(x-CX)/p[0],(y-CY)/p[0],1.]); out.append(np.arctan2(d[1],np.hypot(d[0],d[2]))*p[0]/s)
    return out
def frame(mid,n,right):
    return lambda x,y,z:(mid[0]+right[0]*x+n[0]*z,y,mid[1]+right[1]*x+n[1]*z)
def box(P,look):  # map metres of a footprint, front = the side facing `look`
    P=np.array(P,float); best=None
    for i in range(4):
        a,b=P[i],P[(i+1)%4]; e=(b-a)/np.linalg.norm(b-a); n=np.array([e[1],-e[0]]); n=n if n@(a-P.mean(0))>0 else -n
        if best is None or n@look>best[0]: best=(n@look,(a+b)/2,n,np.linalg.norm(b-a))
    _,mid,n,w=best; l=-n; r=np.array([-l[1],l[0]]); d=abs((P.mean(0)-mid)@n)*2; return frame(mid,n,r),w,d
J={f['id']:f['pts'][:-1] for f in json.load(open(draw.D+'campus-osm.json'))['features'] if f.get('pts')}
A,aw,ad=box(J[746264217],np.array([.17,-.98])); L,lw,ld=box([[-200.23,185.84],[-164.25,206.83],[-186.04,243.69],[-222.02,222.71]],np.array([-.5,.86])); Hh,hw,hd=box(J[778598794],np.array([.41,-.91]))
ids=[1057390605,1057390604,1057390603,1057390602,1057390596]; WP=np.concatenate([J[i] for i in ids]); u=np.array([.913,.407]); n=np.array([.407,-.913]); a=WP@u; front=np.mean([np.sort(np.array(J[i])@n)[-2:].mean() for i in ids]); bays=np.linspace(a.max(),a.min(),6)
W=lambda k,y,o:((u*np.interp(k,range(6),bays)+n*(front+o))[0],y,(u*np.interp(k,range(6),bays)+n*(front+o))[1])
print('sizes',[round(float(v),1) for v in (aw,ad,lw,ld,hw,hd)])
# unknowns: lens, 3 cameras of 6, then heights
N=dict(aud=0,lib=1,weave=2,wpeak=3,wout=4,hall=5,hridge=6,o=7)
def obs(h):
    e=h; o=.7; O=e[7]
    return [
     [(A(aw/2,e[0],0),(1163,549),3),(A(aw/2,0,0),(1155,838),4),(A(-aw/2,e[0],0),(443,415),3),(A(-aw/2,0,0),(478,630),7),(A(aw/2,e[0],-ad),(1486,355),3)],
     [(L(-lw/2-o,e[1],o),(870,628),3),(L(lw/2+o,e[1],o),(1396,577),3),(L(-lw/2-o,e[1],-ld-o),(811,489),3),(L(-lw/2,0,0),(889,779),4),(L(lw/2,0,0),(1386,714),8)],
     [(W(1,e[2],.35),(667,501),5),(W(2,e[2],.35),(880,507),5),(W(3,e[2],.35),(1103,514),5),(W(4,e[2],.35),(1327,523),5)]+[(W(k+.5,e[3],e[4]),q,5) for k,q in enumerate([(560,467),(770,470),(989,475),(1214,480),(1449,486)])]+[(W(0,0,0),(474,588),8),(W(5,0,0),(1550,606),8)]
      +[(Hh(-hw/2-O,e[5],O),(160,880),5),(Hh(hw/2+O,e[5],O),(868,915),5),(Hh(hw/2+O,e[5],-hd-O),(913,724),5),(Hh(-hw/2-O,e[6],-hd/2),(240,738),10),(Hh(hw/2+O,e[6],-hd/2),(886,767),6),(Hh(hw/2,0,0),(876,1018),6),(Hh(-hw/2,0,0),(198,977),9)]]
HZ=[[(80,106),(960,98),(1850,86)],[(60,152),(960,128),(1880,108)],[]]
cams=lambda p:[np.r_[p[0],p[1+6*i:7+6*i]] for i in range(3)]
def res(p):
    r=[]; 
    for c,ob,h in zip(cams(p),obs(p[19:]),HZ): r+=[v for P,q,s in ob for v in (proj(P,c)-np.array(q))/s]+hor(c,h,12)
    return np.array(r+[(p[19+4]-1)/.5,(p[19+7]-.7)/.2])
def st(F,c,t): c,t=np.array(F(*c)),np.array(F(*t)); d=(t-c)/np.linalg.norm(t-c); return np.r_[np.arctan2(d[0],d[2]),np.arcsin(d[1]),0,c]
best=None
for f0 in (1250,1480):
    p0=np.r_[f0,st(A,(36,24,38),(14,11,6)),st(L,(-34,50,106),(-27,39,68)),st(lambda x,y,z:((u*(bays.mean()-x)+n*(front+z))[0],y,(u*(bays.mean()-x)+n*(front+z))[1]),(-5,46,92),(-3,31,55)),9.8,12.8,7.3,10,1,6.5,9,.7]
    s=least_squares(res,p0,x_scale=np.r_[300,np.tile([.3,.2,.1,20,20,20],3),np.ones(8)*3],loss='soft_l1',max_nfev=150); print(f0,'cost',round(s.cost,1),'f',round(s.x[0]))
    if best is None or s.cost<best.cost: best=s
p=best.x; e=err(best); print(f'lens {p[0]:.0f}±{e[0]:.0f}'); print({k:f'{p[19+i]:.2f}±{e[19+i]:.2f}' for k,i in N.items()})
for c,ob in zip(cams(p),obs(p[19:])): print('cam',c[4:].round(1),'miss',[np.round(proj(P,c)-q).astype(int).tolist() for P,q,_ in ob])
np.save(F+'/cameras.npy',p)
ppl=[[((1172,894),(1168,958)),((987,947),(984,1006)),((193,858),(197,901)),((76,606),(77,641)),((1497,543),(1496,583))],[((857,788),(858,806))],[((1815,691),(1815,717)),((446,633),(447,654)),((579,632),(580,656)),((363,621),(364,645)),((187,936),(188,965)),((141,917),(144,947)),((156,832),(158,860))]]
for c,q in zip(cams(p),ppl): print('people',[tall(*x,c) for x in q])
draw.B+=[('ob:'+f['id'],f['pts']) for f in json.load(open(draw.D+'campus-openbuildings.json'))['features']] 
draw.draw(F+'/50.5.png',cams(p)[2],F+'/50.5-map.jpg'); draw.draw(F+'/20.5.png',cams(p)[1],F+'/20.5-map.jpg',900,8)
