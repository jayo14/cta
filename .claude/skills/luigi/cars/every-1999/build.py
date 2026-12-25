# Suzuki Every van DA52V (the campus korope). Forward +x, left +y, up +z; x=0 midway between the axles, ground z=0; metres.
# Shape from skin.json, cameras from cams_fit.json (fit.py), outlines from trace.py. Anything no photo shows is marked GUESS.
import bpy,sys,os,json,math,numpy as np; from mathutils import Vector; from mathutils.geometry import delaunay_2d_cdt; from mathutils.bvhtree import BVHTree; from mathutils.interpolate import poly_3d_calc
from shapely.geometry import Polygon,LineString,Point,box; from shapely.ops import unary_union; from shapely import contains_xy,distance,points; from scipy.optimize import least_squares; from scipy.interpolate import PchipInterpolator as PC
import kit; from kit import Kit,material; from cam import ray; from skin import *; import trace as T
OUT=sys.argv[-1]; bpy.ops.wm.read_factory_settings(use_empty=True)
CAR=json.load(open('car.json')); AX,TR,WR,RIM=CAR['axle'],CAR['track'],CAR['radius'],CAR['rim']; C=json.load(open('cams_fit.json')); K={v:np.array(k) for v,k in C['cam'].items()}; PT={n:np.array(p) for n,p in C['pts'].items()}
kit.MAT.update(paint=((.0116,.102,.305),.30,0),grey=((.235,.245,.255),.42,0),seam=((.012,.012,.013),.8,0),trim=((.022,.022,.024),.66,0),glass=((.035,.05,.05),.04,0),tail=((.36,.006,.014),.10,0),tail2=((.16,.155,.15),.2,0),amber=((.72,.16,.01),.2,0),lampback=((.55,.56,.58),.22,.9),bowl=((.82,.83,.85),.12,1),
  lens=((.9,.93,.95),.03,0),rubber=((.045,.044,.043),.95,0),alloy=((.36,.36,.35),.5,.5),dark=((.006,.006,.007),.9,0),cloth=((.075,.085,.082),.95,0),plate=((.85,.85,.82),.4,0),ink=((.02,.06,.28),.5,0),chrome=((.75,.76,.77),.2,1))
sk=load(); f_wal,f_rof=sk.wall,sk.roof; BELT=.701                          # BELT: the crease along the side, where blue meets grey
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
n_wal=lambda U,P=None:unit(sk.grad(f_wal(U) if P is None else P)*[1,1,1])
# ------------------------------------------------ photo pixels -> sheet coordinates
def caster(f,u,v):
    g=np.stack(np.meshgrid(u,v,indexing='ij'),-1).reshape(-1,2); P=f(g); n=len(v); F=[]
    for i in range(len(u)-1):
        for j in range(n-1): a=i*n+j; F+=[(a,a+1,a+n),(a+1,a+n+1,a+n)]
    k=len(P); Q=np.r_[P,P*[1,-1,1]]; bv=BVHTree.FromPolygons([Vector(p) for p in Q],F+[tuple(k+i for i in t) for t in F])
    def cast(view,uv):
        """Sheet coordinates under a pixel; the first is negative on the car's far side. A pixel just past the edge takes the nearest point."""
        o,d=ray(K[view],np.array([uv],float)); d=d[0]; h=bv.ray_cast(Vector(o),Vector(d),9.)
        if h[0] is None: h=min((bv.find_nearest(Vector(o+d*t)) for t in np.linspace(1.2,7,400)),key=lambda q:q[3])
        t=F[h[2]%len(F)]; b=len(P) if h[2]>=len(F) else 0; w=poly_3d_calc([Vector(Q[b+i]) for i in t],h[0]); q=(np.array(w)[:,None]*g[list(t)]).sum(0); return np.array([q[0] if not b else -q[0],q[1]])
    return cast
W_=caster(f_wal,np.r_[np.linspace(0,1.2,60),np.linspace(1.23,LEN-1.1,90),np.linspace(LEN-1.07,LEN,60)],np.linspace(.27,ZE,75))
def smooth(P,n=5,closed=True,corner=.62):
    P=[np.asarray(p,float) for p in P]; N=len(P); out=[]
    def hard(i):
        if not closed and i in(0,N-1): return True
        u=P[i]-P[i-1]; w=P[(i+1)%N]-P[i]; return u@w<corner*np.linalg.norm(u)*np.linalg.norm(w)
    for i in range(N if closed else N-1):
        a,b,c,d=(P[(i-1)%N] if closed or i else P[i]),P[i],P[(i+1)%N],(P[(i+2)%N] if closed or i+2<N else P[i+1]); L=np.linalg.norm(c-b); ta=(c-a)/max(np.linalg.norm(c-a),1e-9)*L; tb=(d-b)/max(np.linalg.norm(d-b),1e-9)*L
        if hard(i): ta=c-b
        if hard((i+1)%N): tb=c-b
        for k in range(n): t=k/n; out.append((2*t**3-3*t*t+1)*b+(t**3-2*t*t+t)*ta+(-2*t**3+3*t*t)*c+(t**3-t*t)*tb)
    if not closed: out.append(P[-1])
    return np.array(out)
def poly(t,c=W_,n=4,corner=.62): return Polygon(smooth([c(t[0],p) for p in t[1]],n,True,corner)).buffer(0)
def line(t,w=.003,c=W_,ext=0):
    q=smooth([c(t[0],p) for p in t[1]],5,False)
    if ext: q=np.r_[q[:1]-unit(q[1]-q[0])*ext,q,q[-1:]+unit(q[-1]-q[-2])*ext]
    return LineString(q).buffer(w,cap_style='flat',join_style='mitre')
def half(t,c=W_,end=0,n=4,corner=.5):
    """A shape across the centre line. Points on the far side are dropped; end: the sheet coordinate of the centre line (0 nose, LEN tail)."""
    q=[c(t[0],p) for p in t[1]]; q=[p for p in q if p[0]>=0]; a,b=q[0],q[-1]; o=-.08 if end==0 else LEN+.08; m=smooth(q,n,False,corner); return Polygon([(o,a[1]),*map(tuple,m),(o,b[1])]).buffer(0)
cols=lambda step:np.unique(np.r_[np.arange(0,1.15,step),np.arange(1.15,LEN-1,step*2),np.arange(LEN-1,LEN,step),LEN])
def s_of_x(x,z):
    x=np.atleast_1d(np.asarray(x,float)); z=np.broadcast_to(z,x.shape).astype(float); s=np.linspace(0,LEN,260); return np.array([np.interp(-a,-f_wal(np.c_[s,0*s+b])[:,0],s) for a,b in zip(x,z)])
# ------------------------------------------------ wheel arches: a rounded arch fitted to the traced edge
def arc(r,n=44): a=np.linspace(0,math.pi,n); c,s=np.cos(a),np.sin(a); return r[0]+r[1]*np.sign(c)*np.abs(c)**(2/2.2),WR+r[2]*np.abs(s)**(2/2.2)
ARCH=[]
for cx,px in zip((AX,-AX),T.ARCH):
    q=np.array([W_('side',p) for p in px]); P=f_wal(q); m=P[:,2]>WR+.06
    r=least_squares(lambda v:np.r_[((np.abs((P[m,0]-v[0])/v[1])**2.2+np.abs((P[m,2]-WR)/v[2])**2.2)**(1/2.2)-1)*.4,(v[0]-cx)*.05],[cx,.34,.32]).x; X,Z=arc(r); s=s_of_x(X,Z); ARCH.append((Polygon(np.r_[[(s[0],-.1)],np.c_[s,Z],[(s[-1],-.1)]]).buffer(0),r,cx)); print('arch %.3f: centre %+.0f mm, half width %.3f, top %.3f'%(cx,(r[0]-cx)*1000,r[1],WR+r[2]))
arch=unary_union([a for a,_,_ in ARCH])
# ------------------------------------------------ bumpers: shells standing off the body. Cross-section from the top lip down: (height, stand-off)
class Bumper:
    def __init__(k,prof,taper):
        p=np.array(prof,float); k.rows=None; a=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; k.L=a[-1]; k.rows=np.unique(np.r_[a[1:-1],np.arange(.10,a[-1]-.02,.045)]); k.z,k.o=PC(a,p[:,0]),PC(a,p[:,1]); k.taper=taper
    def __call__(k,U):
        s,q=np.clip(U[:,0],0,LEN),np.clip(U[:,1],0,k.L); z,o=k.z(q),k.o(q); A=np.c_[s,z]; P=f_wal(A); n=n_wal(A,P); n[:,2]=0; o=np.where(o>0,o*k.taper(s),o); return P+unit(n)*o[:,None]
    def normal(k,U,e=1.5e-3):
        U=np.clip(U,[e,e],[LEN-e,k.L-e]); a=k(U+[e,0])-k(U-[e,0]); b=k(U+[0,e])-k(U-[0,e]); n=unit(np.cross(a,b)); P=k(U); return n*np.where((n*np.c_[P[:,0],P[:,1]+.05,0*P[:,2]]).sum(1,keepdims=True)<-.02,-1,1)
ss=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1)); SB=W_('fl',(780,590))[0]; SC=W_('side',(1098,600))[0]
FB=Bumper([(.664,-.035),(.6695,-.014),(.6715,.004),(.6700,.018),(.662,.027),(.640,.032),(.58,.036),(.50,.042),(.42,.047),(.35,.046),(.305,.034),(.278,.012),(.268,-.05)],lambda s:.45+.55*ss((SB+.02-s)/.30)); RB=Bumper([(.614,-.035),(.6205,-.012),(.623,.010),(.624,.040),(.616,.052),(.590,.060),(.52,.066),(.44,.066),(.385,.055),(.352,.030),(.342,-.05)],lambda s:.50+.50*ss((s-SC)/.16))
F_=caster(FB,np.linspace(0,1.25,90),np.linspace(0,FB.L,60)); q=np.array([F_('fl',p) for p in((769,556),(780,580),(785,605),(777,665),(762,715),(735,772))]); D_fb=Polygon([(0,0),(q[0,0],0),*map(tuple,q),(q[-1,0]-.02,FB.L),(0,FB.L)]).buffer(0); D_fb=D_fb.intersection(Polygon([(0,0),(LEN,0),(LEN,FB.L),(0,FB.L),*[(0,v) for v in FB.rows[::-1]]])); D_rb=Polygon([(SC-.004,0),(LEN,0),*[(LEN,v) for v in RB.rows],(LEN,RB.L),(SC-.012,RB.L)])
print('front bumper ends at s',np.round(q,2).tolist(),'rear from',round(SC,3))
# ------------------------------------------------ regions per sheet: (material, polygon, depth); later entries win
G=.0028; R={k:[] for k in('wal','rof','fb','rb')}; w=R['wal']
w.append(('grey',Polygon([(-1,0),(LEN+1,0),(LEN+1,BELT),*[(a,BELT) for a in cols(.055)[::-1]],(-1,BELT)]),0))      # the paint line bends only where the mesh does
for t in(T.DOOR_F,T.DOOR_S): w.append(('seam',line(t,G),0))
gs=[W_(*(T.PILLAR[0],p)) for p in T.PILLAR[1]]; w.append(('seam',LineString([(gs[0][0],ZE+.01)]+[tuple(p) for p in gs]).buffer(G,cap_style='flat'),0))
w.append(('seam',line(T.BONNET,G),0)); fo=[W_(T.FOLD[0],p) for p in T.FOLD[1]]; zf=np.mean([p[1] for p in fo]); w.append(('seam',box(fo[0][0],zf-.002,LEN+1,zf+.002),0))
for t in(T.WIN_F,T.WIN_S,T.WIN_Q): g=poly(t,n=2); w+= [('trim',g,.003),('glass',g.buffer(-.021).simplify(.0008),.009)]
g=poly(T.RAIL,n=1); w+= [('seam',g.buffer(.002),0),('trim',g,.010)]; z0,z1=g.bounds[1],g.bounds[3]; w.append(('seam',box(g.bounds[0]+.01,z0+(z1-z0)*.42,g.bounds[2]-.01,z0+(z1-z0)*.58).intersection(g),.020))
def pill(t,a,b,r): c=W_(*t); return box(c[0]-a+r,c[1]-b+r,c[0]+a-r,c[1]+b-r).buffer(r,quad_segs=5)
w+= [('amber',pill(T.REPEAT,.032,.019,.017),-.007),('paint',pill(T.HANDLE_F,.092,.062,.028),.004),('dark',pill(T.HANDLE_F,.077,.029,.014),.030),('paint',pill(T.HANDLE_S,.085,.088,.030),.005),('dark',pill(T.HANDLE_S,.050,.070,.018),.022)]
# nose: windscreen, black strip with two slots under the bonnet, lamps
scr=half(T.SCREEN,corner=.55); lo=scr.bounds[1]; w+= [('trim',scr,.003),('glass',scr.buffer(-.024).simplify(.0008).difference(box(-1,0,9,lo+.055)),.007)]
bl=[W_(T.BON_LOW[0],p) for p in T.BON_LOW[1]]; bl=[p for p in bl if p[0]>=0]; zb=bl[-1][1]; lamp=poly(T.LAMP); li=W_('fl',(568,539)); w.append(('trim',Polygon([(-.02,zb),*[tuple(p) for p in bl[::-1]],(li[0]+.01,bl[0][1]),(li[0]+.01,.64),(-.02,.64)]).buffer(0),.012))
so=bl[0][0]; w+= [('dark',Polygon([(-.02,zb-.006),(so-.030,bl[0][1]-.007),(so-.075,.684),(-.02,.684)]),.045)]; zm=(zb+.684)/2; w.append(('trim',box(-.02,zm-.004,so-.05,zm+.004).intersection(w[-1][1]),.016))
w.append(('seam',box(-.08,.60,W_('fl',(768,548))[0],lamp.bounds[1]+.02),.004)); w+= [('seam',lamp.buffer(.006),.003),('lampback',lamp,.060)]
# tail: lamps in bands, corner caps of the bumper, tailgate foot, window, plate recess and its grip
tl=poly(T.TAIL); zc=[np.mean([W_('rl',p)[1] for p in c]) for c in T.TAIL_CUTS]; w+= [('seam',tl.buffer(.005),.003)]; e=tl.buffer(-.002)
for m,a,b in(('tail',zc[0],2),('amber',zc[1],zc[0]),('tail',zc[2],zc[1]),('tail2',.0,zc[2])): w.append((m,e.intersection(box(0,a+.0015,LEN+1,b-.0015)),-.006))
gl=[W_(T.GATE_LOW[0],p) for p in T.GATE_LOW[1]]; w.append(('trim',box(SC-.004,.55,gl[0][0]-.003,W_('rl',(500,634))[1]),-.018)); w+= [('seam',LineString([tuple(W_('rl',p)) for p in((548,523),(553,592),(555,640),(557,671))]).buffer(G),0),('seam',box(gl[0][0]-.004,.55,LEN+1,np.mean([p[1] for p in gl])),.006)]
rw=half(T.RWIN,end=LEN); w+= [('trim',rw,.003),('glass',rw.buffer(-.020).simplify(.0008),.008)]
rc=half(T.RECESS,end=LEN); w+= [('paint',rc.intersection(box(0,BELT,9,2)),.022),('grey',rc.intersection(box(0,0,9,BELT)),.022)]; grip=half(T.GRIP,end=LEN)
# mouth of the front bumper with its bars, and the vent beside it
F=lambda v,p:F_(v,p); mo=half(T.MOUTH,F); vb=lambda a:np.array([F('fl',p) for p in a]); R['fb'].append(('dark',mo,.045))
for b in T.BARS: p=vb(b); p=p[p[:,0]>=0]; q0=p[np.argsort(p[:,0])]; y=float(np.mean(q0[:,1])); R['fb'].append(('trim',box(-.02,y-.0065,9,y+.0065).intersection(mo),.012))
ve=poly(T.VENT,F,1); a,b,c_,d_=ve.bounds
for i in range(4): h=(d_-b)/4; R['fb'].append(('dark',box(a,b+h*i+.004,c_,b+h*(i+1)-.006),.015))
# ------------------------------------------------ triangulate a sheet with those outlines cut in, then lift to 3D
V=[];N=[];Fc=[];M=[]
def add(P,Nn,F,m): b=len(V); V.extend(P); N.extend(Nn); Fc.extend([tuple(b+i for i in t) for t in F]); M.extend([m]*len(F))
def sheet(f,nrm,D,regs,us,vs,edge,holes=None,free=None,base='paint'):
    """us, vs: columns and rows the mesh follows; free: loose points instead."""
    if holes is not None: D=D.difference(holes)
    cur=D; layers=[]
    for m,g,d in reversed([(m,g.intersection(D),d) for m,g,d in regs]):
        if not g.is_empty: layers.append((m,g.intersection(cur),d)); cur=cur.difference(g)
    layers.append((base,cur,0)); pts=[];idx={};E=set()
    def vid(p):
        k=(round(p[0],4),round(p[1],4))
        if k not in idx: idx[k]=len(pts); pts.append(k)
        return idx[k]
    def ring(r): q=[vid(p) for p in LineString(r.coords).segmentize(edge).coords]; E.update((a,b) for a,b in zip(q,q[1:]) if a!=b)
    ed=[]
    for m,g,d in layers:
        for p in getattr(g,'geoms',[g]):
            if p.geom_type=='Polygon' and p.area>2e-6: ring(p.exterior); [ring(i) for i in p.interiors]; ed.append(p.boundary)
    B=unary_union(ed)
    for v in (vs if free is None else []):
        q=LineString([(u,v) for u in us]).intersection(D.buffer(-.004))
        for g in getattr(q,'geoms',[q]):
            if g.geom_type!='LineString' or g.length<.01: continue
            c=np.array([p for p in g.coords]); c=c[distance(points(c),B)>.009]
            if len(c)>1 and len(c)==len(g.coords): i=[vid(p) for p in c]; E.update(zip(i,i[1:]))
            else: [vid(p) for p in c]
    ext=[] if free is None else [tuple(p) for p in free if D.contains(Point(p)) and B.distance(Point(p))>.012]
    r=delaunay_2d_cdt([Vector(p) for p in pts+ext],list(E),[],0,1e-5); U=np.array([tuple(v) for v in r[0]]); F=np.array(r[2]); c=U[F].mean(1); P=f(U); n=nrm(U,P); a=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); good=np.linalg.norm(a,axis=1)>1e-9; fl=(a*n[F].mean(1)).sum(1)<0; F[fl]=F[fl][:,::-1]; top=D.bounds
    for m,g,d in layers:
        t=F[contains_xy(g,c[:,0],c[:,1])&good]
        if not len(t): continue
        k=np.unique(t); mp={j:i for i,j in enumerate(k)}; add(P[k]-n[k]*d,n[k],[[mp[j] for j in q] for q in t],m)
        if abs(d)>1e-4:                                                    # walls down to the recessed (or raised) face
            cnt={(q[i],q[(i+1)%3]) for q in t for i in range(3)}
            for i,j in cnt:
                if (j,i) in cnt or max(P[i][1],P[j][1])<1e-4: continue
                A,B_,C_,Dd=P[i],P[j],P[j]-n[j]*d,P[i]-n[i]*d; q=np.cross(B_-A,C_-A); q/=max(np.linalg.norm(q),1e-9); mm=m if m in('paint','grey') or d<0 else 'trim'
                add([A,B_,C_,Dd],[q]*4,[(0,1,2),(0,2,3)],mm)                   # faces into a recess, or out from a raised part
def wall_domain(step):
    s=cols(step); return s,Polygon([(0,.30),(LEN,.30),*[(LEN,v) for v in ROWS],*[(a,ZE) for a in s[::-1]],*[(0,v) for v in ROWS[::-1]]])      # rows also cut the centre line
hide=unary_union([Polygon([(-1,-1),(q[0,0]-.012,-1),*[(float(s_of_x(P_[0],P_[2])[0])-.012,P_[2]) for P_ in [f_wal(np.array([[a[0],float(FB.z(a[1]))]]))[0] for a in q[:4]][::-1]],(q[0,0]-.012,.6685),(-1,.6685)]).buffer(0),box(SC+.012,-1,LEN+1,.6195),Polygon([(s_of_x(-1.53,.3)[0],0),(s_of_x(-1.53,.3)[0],.325),(SC+.02,.350),(SC+.02,0)])])      # what the bumpers cover
ROWS=[.36,.43,.50,.56,.62,.66,.690,.701,.712,.75,.79,.83,.865,.90,.95,1.0,1.06,1.12,1.18,1.24,1.30,1.36,1.42,1.48,1.54,1.59,1.63,1.665,1.695,1.722]
def roof_domain(s,ds,h):
    e=f_wal(np.c_[s,0*s+ZE])[:,:2]; e[0,1]=e[-1,1]=0; P=loops(Polygon(e),ds,h); c=sorted({round(p[0],4) for p in P if p[1]==0}); return Polygon([*e,*[(x,0) for x in c]]),P
def loops(D,ds,h):
    full=unary_union([D,Polygon(np.array(D.exterior.coords)*[1,-1])]).buffer(1e-4); o=[]; mid=LineString([(-9,0),(9,0)])
    for d in ds:                                                           # rings parallel to the edge, each with a point on the centre line, so both ends stay round
        g=full.buffer(-d); r=g.exterior; L=r.intersection(mid); e=[p.x for p in L.geoms]; o+=[(x,0) for x in e]; o+=[p for p in r.segmentize(h).coords if p[1]>.02]
    return o+[(x,0) for x in np.arange(min(e)+h,max(e)-h*.5,h)]
s_,D_wal=wall_domain(.055); D_rof,P_rof=roof_domain(s_,(.018,.042,.075,.115,.17,.24,.34,.46),.13); nr=lambda U,P:unit(sk.grad(np.c_[P[:,0],np.maximum(P[:,1],0),P[:,2]]))
sheet(f_wal,nr,D_wal,R['wal'],s_,ROWS,.1101,unary_union([arch,hide])); sheet(f_rof,nr,D_rof,[],None,None,9.,free=P_rof)
nb=lambda B:(lambda U,P:B.normal(U)); col=lambda a,b:np.r_[np.arange(a,b,.055),b]
sheet(FB,nb(FB),D_fb,R['fb'],col(0,1.2),FB.rows,.075,base='trim'); sheet(RB,nb(RB),D_rb,[],col(SC,LEN),RB.rows,.06,base='trim')
def flush(name,V,N,Fc,M):
    V=np.array(V,float); N=np.array(N,float); m=np.abs(V[:,1])<2e-3; N[m,1]*=.0; N=unit(N); b=len(V); V=np.r_[V,V*[1,-1,1]]; N=np.r_[N,N*[1,-1,1]]; F=[tuple(int(i) for i in t) for t in Fc]; F+=[tuple(b+i for i in t[::-1]) for t in F]; M=list(M)*2
    me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],F); names=sorted(set(M)); [me.materials.append(material(n)) for n in names]; me.polygons.foreach_set('material_index',[names.index(m) for m in M]); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.normals_split_custom_set_from_vertices(N.tolist()); me.attributes.new('sure','BOOLEAN','FACE').data.foreach_set('value',[True]*len(F)); me.update(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
flush('body',V,N,Fc,M); print('skin',2*len(Fc),'tris')
# ---- the van from across a car park: the same surfaces cut coarsely
V,N,Fc,M=[],[],[],[]; keep=lambda m,g,d:m in('grey','glass') and g.area>.05 or m in('tail','lampback') and g.area>.004 or m=='trim' and g.area>.012
sf,D2=wall_domain(.30); far=[('grey' if m=='grey' else m,g.simplify(.02),0) for m,g,d in R['wal'] if keep(m,g,d) and d<.1]; sheet(f_wal,nr,D2,far,sf,[.701,1.0,1.42],.6,unary_union([arch.simplify(.02),hide.simplify(.01)])); D3,P3=roof_domain(sf,(.07,.25),.5); sheet(f_rof,nr,D3,[],None,None,9.,free=P3)
sheet(FB,nb(FB),D_fb.simplify(.01),[('dark',mo.simplify(.02),0)],np.arange(0,1.2,.25),[.05,.3],.4,base='trim'); sheet(RB,nb(RB),D_rb,[],np.arange(SC,LEN,.25),[.05,.25],.4,base='trim'); np.savez(OUT+'/shell.npz',V=np.array(V),N=np.array(N),F=np.array(Fc),M=np.array(M)); print('shell',2*len(Fc),'tris')
import parts; parts.parts(globals())
o=[o for o in bpy.data.objects if o.type=='MESH']; print('tris',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in o),{q.name:len(q.data.polygons) for q in o}); bpy.ops.wm.save_as_mainfile(filepath=OUT+'/car.blend')
