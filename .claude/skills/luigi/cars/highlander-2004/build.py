import bpy, sys, json, math, numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from mathutils.bvhtree import BVHTree
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import contains_xy
from carbody import *; from carbody import _t,_b
from meas import ray
import features as FT
OUT=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
# ------------------------------------------------ sheets: domain (u,v) roughly in metres -> 3D
zt=lambda x,z:(z-ZBOT(x))/(ZTOP(x)-ZBOT(x))
def f_low(U): s,z=U[:,0],U[:,1]; x=plan(s)[:,0]; return lower(s,np.clip(zt(x,z),0,1))
KG=.36; KT=.62
def f_gls(U): return glass(np.clip(U[:,0]/KG,0,GN),np.clip(U[:,1]/KT,0,1))
def f_dck(U): return np.stack([U[:,0],U[:,1],deck(U[:,0],U[:,1])],-1)
def f_rof(U): return np.stack([U[:,0],U[:,1],roof(U[:,0],U[:,1])],-1)
def nrm(f,U,out):
    e=2e-3; a=f(U+[e,0])-f(U-[e,0]); b=f(U+[0,e])-f(U-[0,e]); n=np.cross(a,b); l=np.linalg.norm(n,axis=1,keepdims=True); n=n/np.maximum(l,1e-12)
    sg=np.sign((n*out(f(U))).sum(1,keepdims=True)); sg[sg==0]=1; return n*sg
o_side=lambda P:np.c_[P[:,0]*.4,P[:,1]+.2,0*P[:,2]]; o_up=lambda P:np.c_[0*P[:,0],0*P[:,1],0*P[:,2]+1]
SLOW=np.linspace(0,LEN,260); xl=plan(SLOW)[:,0]
D_low=Polygon(np.r_[np.c_[SLOW,ZBOT(xl)],np.c_[SLOW,ZTOP(xl)][::-1]])
GU=np.linspace(0,GN*KG,150); D_gls=Polygon(np.r_[np.c_[GU,0*GU],np.c_[GU,0*GU+KT][::-1]])
LOOP=lower(SLOW,np.ones_like(SLOW)); _r=np.array([.013,.030,.052,.082,.120,.165,.215,.270,.330]); D_dck=Polygon(np.r_[LOOP[:,:2],np.c_[LOOP[-1,0]-_r,0*_r],np.c_[LOOP[0,0]+_r[::-1],0*_r]])      # with points down the centre line
D_rof=Polygon(_t(GU/KG)[:,:2]).buffer(0)
# ------------------------------------------------ photo pixels -> sheet coordinates
def caster(f,u,v):
    g=np.stack(np.meshgrid(u,v,indexing='ij'),-1).reshape(-1,2); P=f(g); n=len(v); T=[]
    for i in range(len(u)-1):
        for j in range(n-1): a=i*n+j; T+=[(a,a+1,a+n),(a+1,a+n+1,a+n)]
    bv=BVHTree.FromPolygons([Vector(p) for p in P],T)
    def cast(uv,view='front'):
        o,d=ray(uv,view); h=bv.ray_cast(Vector(o),Vector(d),float(np.linalg.norm(o))+1.5)        # no further: a ray that clears the tail must not land inside the nose
        if h[0] is None: h=min((bv.find_nearest(Vector(o+d*t)) for t in np.linspace(1.2,float(np.linalg.norm(o))+(.3 if np.linalg.norm(o)<7.5 else 1.5),240)),key=lambda q:q[3])
        q=h[0]; t=T[h[2]]; A,B,C=(Vector(P[k]) for k in t); from mathutils.interpolate import poly_3d_calc
        w=poly_3d_calc([A,B,C],q); return (np.array(w)[:,None]*g[list(t)]).sum(0)
    return cast
class LowCast:
    def __init__(s): s.c=caster(lambda G:lower(G[:,0],G[:,1]),np.linspace(0,LEN,260),np.linspace(0,1,40))
    def __call__(s,p,view='front'): u,t=s.c(p,view); x=plan(np.array([u]))[0,0]; return np.array([u,float(ZBOT(x)+t*(ZTOP(x)-ZBOT(x)))])
C_low=LowCast(); C_gls=caster(f_gls,np.linspace(0,GN*KG,170),np.linspace(0,KT,20)); C_dck=caster(f_dck,np.linspace(.6,2.1,60),np.linspace(0,.8,30))
def smoothpoly(P,n=6,closed=True):                                     # round a traced outline (Catmull-Rom), keeping corners marked with None
    P=[np.asarray(p,float) for p in P]; N=len(P); out=[]
    def corner(i):
        if not closed and i in(0,N-1): return True
        u=P[i]-P[i-1]; w=P[(i+1)%N]-P[i]; return u@w<.62*np.linalg.norm(u)*np.linalg.norm(w)
    for i in range(N if closed else N-1):
        a,b,c,d=(P[(i-1)%N] if closed or i else P[i]),P[i],P[(i+1)%N],(P[(i+2)%N] if closed or i+2<N else P[i+1])
        L=np.linalg.norm(c-b); 
        ta=(c-a)/max(np.linalg.norm(c-a),1e-9)*L; tb=(d-b)/max(np.linalg.norm(d-b),1e-9)*L
        if corner(i): ta=c-b
        if corner((i+1)%N): tb=c-b
        for k in range(n): t=k/n; out.append((2*t**3-3*t*t+1)*b+(t**3-2*t*t+t)*ta+(-2*t**3+3*t*t)*c+(t**3-t*t)*tb)
    if not closed: out.append(P[-1])
    return np.array(out)
def poly(cast,px,n=4,smooth=True): q=[p if len(p)==2 and p[0] is None else cast(*p) for p in px]; return Polygon(smoothpoly(q,n) if smooth else q).buffer(0)
def line(cast,px,w=.0035,n=5): return LineString(smoothpoly([cast(*p) for p in px],n,False)).buffer(w,cap_style='flat',join_style='mitre')
R={k:[] for k in('low','gls','dck','rof')}                             # per sheet: (material, polygon, depth) – later entries win
FT.regions(R,globals())
# ------------------------------------------------ triangulate a sheet with those outlines cut in, then lift to 3D
V=[];N=[];Fc=[];M=[]
def add(P,Nn,T,m): b=len(V); V.extend(P); N.extend(Nn); Fc.extend([tuple(b+i for i in t) for t in T]); M.extend([m]*len(T))
grid=lambda u,v:np.stack(np.meshgrid(u,v,indexing='ij'),-1).reshape(-1,2)
FINE={'low':[(box(0,.60,1.15,.80),grid(np.r_[0,np.arange(.035,1.15,.07)],[.625,.645,.662,.678,.692,.706,.720,.736,.755,.78])),(box(LEN-1.15,.62,LEN,.82),grid(np.r_[np.arange(LEN-1.1,LEN,.08),LEN-1e-4],[.645,.665,.682,.700,.718,.736,.757,.785])),
  (box(0,.80,1.15,1.2),grid(np.r_[0,np.arange(.035,1.15,.075)],[.83,.88,.925,.965,1.0])),(box(0,0,LEN,.47),grid(np.r_[0,np.arange(.06,LEN,.12),LEN-1e-4],[.30,.322,.345,.37,.40,.435]))],'dck':[(box(LOOPX[0],-1,LOOPX[0]+.16,1),grid(LOOPX[0]+np.array([.012,.03,.055,.09,.13]),np.arange(0,.8,.09))),(box(LOOPX[1]-.25,-1,LOOPX[1],1),grid(LOOPX[1]-np.array([.015,.04,.08,.13,.19]),np.arange(0,.8,.09)))]}
# rows that follow the shoulder line round the nose and the tail, on both sides of the join: grid rows cut across it there and dent the shading
_e=LOOP[:,:2]; _l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(_e,axis=0),axis=1))]; _k=np.arange(.02,_l[-1],.045); _ks=np.interp(_k,_l,SLOW)
_ks=_ks[(_ks<1.3)|(_ks>LEN-1.3)]; _p=lower(_ks,np.ones_like(_ks))[:,:2]; _n=normal(_ks); ZONE=unary_union([Point(q).buffer(.35) for q in _p])
_in=np.concatenate([(_p-_n*d)[::k] for d,k in((.013,1),(.030,1),(.052,1),(.082,1),(.120,1),(.165,1),(.215,2),(.270,2),(.330,2))]); _zt=ZTOP(plan(_ks)[:,0]); _up=np.concatenate([np.c_[_ks,_zt-d] for d in(.013,.030,.052,.078,.108)])
FINE['dck']=[(ZONE,_in)]
FINE['low'].append((unary_union([Polygon([(a,ZTOP(plan(np.array([a]))[0,0])-.122),(b,ZTOP(plan(np.array([b]))[0,0])-.122),(b,2),(a,2)]) for u,v in((0,1.05),(LEN-1.05,LEN)) for a,b in zip(np.linspace(u,v,25),np.linspace(u,v,25)[1:])]),_up))
# edges the mesh must follow: along the bumper steps and the shoulder the skin turns too fast for loose points
LINES=dict(low=[np.c_[s,0*s+z] for s in(np.arange(0,1.24,.06),np.r_[np.arange(LEN-1.2,LEN,.06),LEN]) for z in(.655,.678,.690,.703,.717,.732,.750,.775,.83)]+[np.c_[s,ZTOP(plan(s)[:,0])-d] for s in(np.arange(0,1.24,.06),np.r_[np.arange(LEN-1.2,LEN,.06),LEN]) for d in(.020,.045,.078,.115)])
# and level rows along the whole side, so a reflection stays straight where small triangles meet big ones
_ls=np.r_[np.arange(0,LEN,.11),LEN]; LINES['low']+=[np.c_[_ls,0*_ls+z] for z in(.36,.405,.45,.50,.56,.61)]+[np.c_[_ls,ZBOT(plan(_ls)[:,0])+d] for d in(.018,.045)]
_ld=_ls[(_ls>1.12)&(_ls<LEN-1.12)]; _lt=ZTOP(plan(_ld)[:,0]); LINES['low']+=[np.c_[_ld,.66+(_lt-.66)*u] for u in(.10,.22,.34,.46,.57,.67,.76,.84,.91,.965)]      # evenly spaced from the moulding to the shoulder; rows never cross
FINE['low'].append((Polygon(np.r_[np.c_[_ld,0*_ld+.66],np.c_[_ld,_lt][::-1]]),np.zeros((0,2))))
def sheet(name,f,D,out,h,holes=None):
    regs=[(m,g.intersection(D),d) for m,g,d in R[name]]
    if holes is not None: D=D.difference(holes)
    regs=[(m,g.intersection(D),d) for m,g,d in regs if not g.is_empty]
    cur=D; layers=[]                                                    # flatten overlaps, last wins
    for m,g,d in reversed(regs): layers.append((m,g.intersection(cur),d)); cur=cur.difference(g)
    layers.append(('paint',cur,0))
    pts=[];idx={};E=set()
    def vid(p):
        k=(round(p[0],4),round(p[1],4))
        if k not in idx: idx[k]=len(pts); pts.append(k)
        return idx[k]
    def ringe(r):
        c=np.array(LineString(r.coords).segmentize(h[2]).coords); q=[vid(p) for p in c]; E.update((a,b) for a,b in zip(q,q[1:]) if a!=b)
    edges=[]
    for m,g,d in layers:
        for p in getattr(g,'geoms',[g]):
            if p.geom_type!='Polygon' or p.area<2e-6: continue
            ringe(p.exterior); [ringe(i) for i in p.interiors]; edges.append(p.boundary)
    for q in LINES.get(name,[]):
        for g in getattr(LineString(q).intersection(D),'geoms',[LineString(q).intersection(D)]):
            if g.geom_type=='LineString' and g.length>.01: ringe(g); edges.append(g)
    B=unary_union(edges); u0,v0,u1,v1=D.bounds
    gu=np.arange(u0+h[0]/2,u1,h[0]); gv=np.arange(v0+h[1]/2,v1,h[1]); G=np.stack(np.meshgrid(gu,gv,indexing='ij'),-1).reshape(-1,2); G=G[contains_xy(D,G[:,0],G[:,1])]
    keep=[q for q in G if B.distance(Point(q))>min(h[:2])*.42 and not any(z.contains(Point(q)) for z,_ in FINE.get(name,[]))]
    for z,g2 in FINE.get(name,[]): keep+=[q for q in g2 if z.contains(Point(q)) and D.contains(Point(q)) and B.distance(Point(q))>.010]
    r=delaunay_2d_cdt([Vector(p) for p in pts]+[Vector(p) for p in keep],list(E),[],0,1e-5)
    U=np.array([tuple(v) for v in r[0]]); T=np.array(r[2]); c=U[T].mean(1); P=f(U); n=nrm(f,U,out)
    a=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); good=np.linalg.norm(a,axis=1)>1e-9
    fl=(a*n[T].mean(1)).sum(1)<0; T[fl]=T[fl][:,::-1]
    for m,g,d in layers:
        s=contains_xy(g,c[:,0],c[:,1])&good; t=T[s]
        if m is None or not len(t): continue
        us=np.unique(t); mp={k:i for i,k in enumerate(us)}; t2=[[mp[k] for k in q] for q in t]
        add(P[us]-n[us]*d,n[us],t2,m)
        if abs(d)>1e-4:                                                 # walls down to the recessed (or raised) face
            cnt={}; 
            for q in t:
                for i in range(3): e=(q[i],q[(i+1)%3]); cnt[e]=1
            for (i,j) in cnt:
                if (j,i) not in cnt and min(U[i][1],U[j][1])>v0+1e-4 and max(P[i][1],P[j][1])>1e-4:
                    A,B_,C,Dd=P[i],P[j],P[j]-n[j]*d,P[i]-n[i]*d; w=np.cross(B_-A,C-A); w/=max(np.linalg.norm(w),1e-9)
                    q=[(0,1,2),(0,2,3)]; mm='trim' if d>0 and m!='paint' and m!='seam' else ('trim' if m=='seam' else m)
                    # wall faces look towards the opening (recess) or away from it (raised)
                    mid=P[t].mean((0,1)); 
                    if d<0: add([A,B_,C,Dd],[w]*4,[(0,1,2),(0,2,3)],mm)
                    else: add([A,B_,C,Dd],[-w]*4,[(2,1,0),(3,2,0)],mm)
    return U,P,n
ARCH=FT.arches(globals()); arch=unary_union([a for a,_,_ in ARCH])
sheet('low',f_low,D_low,o_side,(.15,.085,.085),arch)
sheet('gls',f_gls,D_gls,o_side,(.16,.12,.095)); sheet('dck',f_dck,D_dck.difference(FT.under_glass(globals())),o_up,(.17,.15,.095)); sheet('rof',f_rof,D_rof,o_up,(.17,.15,.095))
# soften the joins between sheets: average normals of coincident points that already nearly agree
Va=np.array(V); Na=np.array(N); key={}
for i,p in enumerate(np.round(Va/.004).astype(int)): key.setdefault(tuple(p),[]).append(i)
from scipy.spatial import cKDTree
tr=cKDTree(Va); N2=Na.copy()
for i,js in enumerate(tr.query_ball_point(Va,.0045)):
    if len(js)>1: g=[j for j in js if Na[j]@Na[i]>.35]; q=Na[g].sum(0); N2[i]=q/np.linalg.norm(q)
# along the long joins the shading comes from one smooth field, not from either sheet: sample both surfaces densely, then give every
# point near the join the weighted mean of the normals around it. Points on either side then agree, however the triangles fall.
def field(P,W,band,sg0,reach0,ends=1):
    band=np.r_[band,band]; P=np.r_[P,P*[1,-1,1]]; W=np.r_[W,W*[1,-1,1]]; t=cKDTree(P); d,_=cKDTree(P[band]).query(Va)
    w_=np.clip((np.abs(Va[:,0])-1.35)/.35,0,1); Sg=sg0*(1+(ends-1)*w_); Rc=reach0*(1+(ends-1)*w_)      # wider at nose and tail, tight along the doors
    for i in np.where(d<Rc)[0]:
        sg,reach=Sg[i],Rc[i]
        q=np.array(t.query_ball_point(Va[i],sg*2.6)); 
        if len(q)<8: continue
        w=np.exp(-((P[q]-Va[i])**2).sum(1)/(2*sg*sg))*(W[q]@N2[i]>.1-.2*w_[i]); m=(W[q]*w[:,None]).sum(0); l=np.linalg.norm(m)
        if l<1e-6: continue
        m/=l; k=float(np.clip((reach-d[i])/(reach*.5),0,1)); k=k*k*(3-2*k)
        if m@N2[i]>.45-.25*w_[i]: m=N2[i]*(1-k)+m*k; N2[i]=m/np.linalg.norm(m)
_s=np.linspace(.004,LEN-.004,1500); _q=plan(_s); _z=ZTOP(_q[:,0]); _p=lower(_s,np.ones_like(_s))[:,:2]; _n=normal(_s); A=[];B=[];K=[]
for d in np.r_[np.arange(.002,.12,.008),np.arange(.125,.46,.014)]:
    a=np.c_[_s,_z-d]; b=_p-_n*d; b=b[b[:,1]>.004]; A+=[f_low(a),f_dck(b)]; B+=[nrm(f_low,a,o_side),nrm(f_dck,b,o_up)]; K+=[np.full(len(a),d<.003),np.full(len(b),False)]
field(np.concatenate(A),np.concatenate(B),np.concatenate(K),.022,.13,2.3)
_g=np.linspace(.02,GN-.02,1100); A=[];B=[];K=[]; _r=_t(_g)[:,:2]; _c=np.array([-.2,0])
for d in np.arange(.002,.09,.007):
    a=np.c_[_g*KG,0*_g+KT-d]; b=_c+(_r-_c)*(1-d/.6); b=b[b[:,1]>.004]; A+=[f_gls(a),f_rof(b)]; B+=[nrm(f_gls,a,o_side),nrm(f_rof,b,o_up)]; K+=[np.full(len(a),d<.003),np.full(len(b),False)]
field(np.concatenate(A),np.concatenate(B),np.concatenate(K),.014,.075)
_m=np.abs(Va[:,1])<2e-3; N2[_m,1]=0; N2/=np.maximum(np.linalg.norm(N2,axis=1,keepdims=True),1e-9)            # the centre line faces straight ahead
mirror=[len(V)]
def flush(name,V,N,Fc,M,mir=True):
    V=np.array(V,float); N=np.array(N,float); Fc=[tuple(f) for f in Fc]; M=list(M)
    if mir: b=len(V); V=np.r_[V,V*[1,-1,1]]; N=np.r_[N,N*[1,-1,1]]; Fc+= [tuple(b+i for i in f[::-1]) for f in Fc]; M+=M
    me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],Fc); names=sorted(set(M)); 
    for n in names: me.materials.append(FT.material(n))
    me.polygons.foreach_set('material_index',[names.index(m) for m in M]); me.polygons.foreach_set('use_smooth',[True]*len(M)); me.normals_split_custom_set_from_vertices(N.tolist()); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
body=flush('body',V,N2,Fc,M)
# ---- the car from across a car park: the same surfaces cut coarsely, windows as one dark band. (A simplifier crumples this body.)
V,N,Fc,M=[],[],[],[]; FINE={}; LINES=dict(low=[q[::4] for q in LINES['low'] if len(set(q[:,1]))==1 and q[0,1] in(.678,.732)]); RF={}
def big(name,mats,grow=0,tol=.012):
    g=unary_union([p for m,p,d in R[name] if m in mats]).buffer(grow).buffer(-grow).simplify(tol); return [(mats[0],q,0) for q in getattr(g,'geoms',[g]) if q.area>.006]
RF=dict(low=big('low',['trim'])+big('low',['lampback'])+big('low',['tail','tailin','tail2'],.02),gls=big('gls',['glass'],.05,.02),dck=big('dck',['trim']),rof=[]); RF['low']+=[q for q in R['low'] if q[0]=='paint' and q[2]>.02]; R=RF
sheet('low',f_low,D_low.simplify(.006),o_side,(.42,.16,.42),arch.simplify(.012)); sheet('gls',f_gls,D_gls.simplify(.003),o_side,(.40,.3,.36))
sheet('dck',f_dck,D_dck.simplify(.006),o_up,(.32,.28,.42)); sheet('rof',f_rof,D_rof.simplify(.006),o_up,(.36,.28,.36))
np.savez(OUT+'/shell.npz',V=np.array(V),N=np.array(N),F=np.array(Fc),M=np.array(M)); print('shell',2*len(Fc),'tris')
FT.parts(globals())
objs=[o for o in bpy.data.objects if o.type=='MESH']; tris=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in objs); print('tris',tris,{o.name:len(o.data.polygons) for o in objs})
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/car.blend')
bpy.ops.export_scene.gltf(filepath=OUT+'/car.glb',export_format='GLB',export_yup=True,export_apply=True); import os; print('KB',os.path.getsize(OUT+'/car.glb')//1024)
