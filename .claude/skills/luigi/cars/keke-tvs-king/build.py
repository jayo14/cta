# TVS King keke, campus colours. Axes: forward +x, left +y, up +z; x=0 midway between the axles, ground z=0, metres.
# Numbers come from cams.json (sight lines of five TVS photos met with known planes). Anything not visible in a photo is marked GUESS.
import bpy,sys,math,numpy as np; from mathutils import Vector; from mathutils.geometry import delaunay_2d_cdt
from scipy.interpolate import PchipInterpolator as PC; from shapely.geometry import Polygon,LineString,box; from shapely import contains_xy
OUT=sys.argv[1] if len(sys.argv)>1 else 'out'; bpy.ops.wm.read_factory_settings(use_empty=True)
MAT=dict(paint=((.0116,.102,.305),.32,0),grey=((.235,.245,.255),.62,0),canvas=((.150,.157,.165),.97,0),trim=((.016,.016,.018),.55,0),liner=((.06,.06,.063),.95,0),dark=((.008,.008,.009),.9,0),seat=((.03,.03,.032),.6,0),
  glass=((.05,.07,.07),.04,0),clear=((.7,.75,.76),.1,0),lens=((.9,.93,.95),.03,0),bowl=((.82,.83,.85),.15,1),amber=((.72,.16,.01),.2,0),tail=((.36,.006,.014),.12,0),tail2=((.70,.70,.68),.15,0),mesh=((.13,.13,.135),.4,.6),chrome=((.75,.76,.77),.2,1),
  rubber=((.028,.028,.028),.95,0),alloy=((.30,.20,.075),.42,.7),hub=((.42,.42,.42),.4,.8),plate=((.85,.85,.82),.4,0),num=((.9,.9,.88),.4,0),sug=((.9,.9,.88),.4,0))
def material(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    c,r,m=MAT[n]; k=bpy.data.materials.new(n); k.use_nodes=True; p=k.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=r; p.inputs['Metallic'].default_value=m
    if n=='paint': p.inputs['Coat Weight'].default_value=.8; p.inputs['Coat Roughness'].default_value=.08
    if n in('glass','clear','lens'): p.inputs['Alpha'].default_value=dict(glass=.22,clear=.35,lens=.2)[n]; k.surface_render_method='BLENDED'
    return k
PARTS={'body':[],'bar':[],'fork':[],'wheel':[]}; NODE='body'; MIR=False
def facing(V,F,ref,away=True):
    """Turn all faces the same way: away from the point ref (or towards it). The game draws front faces only."""
    V=np.asarray(V,float)-ref; t=sum(np.dot(V[f[0]],np.cross(V[f[i]]-V[f[0]],V[f[i+1]]-V[f[0]])) for f in F for i in range(1,len(f)-1)); return F if (t>0)==away else [tuple(f)[::-1] for f in F]
def raw(V,F,m,smooth=.6,uv=None,ref=None,away=True):
    if ref is not None: F=facing(V,F,np.array(ref,float),away)
    me=bpy.data.meshes.new('r'); V=np.asarray(V,float)
    if uv is not None: L=me.uv_layers
    me.from_pydata(V.tolist(),[],[tuple(int(i) for i in f) for f in F]); me.update(); o=bpy.data.objects.new('r',me); bpy.context.scene.collection.objects.link(o); me.materials.append(material(m))
    if uv is not None: l=me.uv_layers.new(name='UVMap'); [setattr(l.data[i],'uv',tuple(uv[me.loops[i].vertex_index])) for i in range(len(me.loops))]
    if smooth: bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.shade_smooth_by_angle(angle=smooth)
    PARTS[NODE].append(o)
    if MIR:
        c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c); c.data.transform(((1,0,0,0),(0,-1,0,0),(0,0,1,0),(0,0,0,1))); c.data.flip_normals(); PARTS[NODE].append(c)
        if uv is not None: 
            for d in c.data.uv_layers[0].data: d.uv=(1-d.uv[0],d.uv[1])
    return o
class both:                                                              # everything made inside is mirrored to the other side
    def __enter__(s): global MIR; MIR=True
    def __exit__(s,*a): global MIR; MIR=False
def boxy(size,at,m,bev=0,rot=(0,0,0),seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0)); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(scale=True)
    if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=seg; bpy.ops.object.modifier_apply(modifier='b')
    from mathutils import Euler,Matrix; M=Matrix.Translation(at)@Euler(rot).to_matrix().to_4x4(); V=[M@v.co for v in o.data.vertices]; F=[p.vertices[:] for p in o.data.polygons]; bpy.data.objects.remove(o); return raw(V,F,m)
def hexa(lo,hi,m,bev=.008):
    """Block between two quads (lower, upper), each four points in turn, with softened edges."""
    import bmesh; bm=bmesh.new(); a=[bm.verts.new(p) for p in lo]; b=[bm.verts.new(p) for p in hi]; bm.faces.new(a[::-1]); bm.faces.new(b); [bm.faces.new((a[i],a[(i+1)%4],b[(i+1)%4],b[i])) for i in range(4)]; bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=2,affect='EDGES',profile=.5)
    bm.verts.index_update(); V=[v.co[:] for v in bm.verts]; F=[[v.index for v in f.verts] for f in bm.faces]; bm.free(); return raw(V,F,m)
def tube(path,r,m,n=8,smooth=0):
    p=np.array(path,float)
    if smooth: s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; p=np.c_[[PC(s,p[:,i])(np.linspace(0,s[-1],smooth)) for i in range(3)]].T
    k=len(p); t=np.gradient(p,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); u=np.cross(t[0],[.13,.31,.94] if abs(t[0][2])<.9 else [1,.1,0]); U=[]
    for i in range(k): u=u-t[i]*(u@t[i]); u/=np.linalg.norm(u); U.append(u)
    U=np.array(U); W=np.cross(t,U); r=np.broadcast_to(r,k); a=np.linspace(0,math.tau,n,endpoint=False); V=[p[i]+r[i]*(U[i]*math.cos(w)+W[i]*math.sin(w)) for i in range(k) for w in a]
    return raw(V,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)]+[tuple(range(n))[::-1],tuple((k-1)*n+j for j in range(n))],m,ref=p[0])
def lathe(prof,at,m,n=28,axis=(0,1,0)):                                    # prof: (radius, distance along axis)
    ax=np.array(axis,float); ax/=np.linalg.norm(ax); u=np.cross(ax,[0,0,1] if abs(ax[2])<.9 else [1,0,0]); u/=np.linalg.norm(u); w=np.cross(ax,u); at=np.array(at,float); k=len(prof)
    V=[at+ax*d+r*(u*math.cos(a)+w*math.sin(a)) for r,d in prof for a in np.linspace(0,math.tau,n,endpoint=False)]; F=[(i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n) for i in range(k-1) for j in range(n)]; return raw(V,F,m,ref=at)
def grid(f,us,vs,m,back=None,gap=.010,smooth=.6,vend=None):
    """Regular skin over rows and columns; vend(u): where a column stops."""
    n=len(vs); U=np.array([(u,v if vend is None else min(v,vend(u))) for u in us for v in vs]); P=f(U); F=[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j) for i in range(len(us)-1) for j in range(n-1)]; F=[t for t in F if np.linalg.norm(P[t[0]]-P[t[1]])+np.linalg.norm(P[t[2]]-P[t[3]])>1e-4]; N=normals(P,F); i=np.argmax(P[:,1])
    if N[i,1]<0: F=[t[::-1] for t in F]; N=-N
    raw(P,F,m,smooth)
    if back: raw(P-N*gap,[t[::-1] for t in F],back,smooth)
def rnd(p,n=2,closed=True):
    """Round a traced outline (corner cutting)."""
    p=np.array(p,float)
    for _ in range(n):
        q=np.roll(p,-1,0) if closed else p[1:]; a=p if closed else p[:-1]; c=np.stack([a*.75+q*.25,a*.25+q*.75],1).reshape(-1,2); p=c if closed else np.r_[p[:1],c,p[-1:]]
    return p
def mesh2d(poly,h,edge=None,lines=()):
    """lines: creases the triangles must follow, as point lists."""
    edge=edge or (min(h) if isinstance(h,tuple) else h)
    P=[poly.exterior.segmentize(edge)]+[i.segmentize(edge) for i in poly.interiors]; V=[];E=[]
    for r in P: c=np.array(r.coords)[:-1]; b=len(V); V+=c.tolist(); E+=[(b+i,b+(i+1)%len(c)) for i in range(len(c))]
    from shapely.geometry import LineString; from shapely import distance,points; ins=poly.buffer(-.004); near=[]
    for l in lines:
        g=LineString(l).intersection(ins)
        for q in getattr(g,'geoms',[g]):
            if q.length<.01: continue
            c=np.array(q.segmentize(.03).coords); b=len(V); V+=c.tolist(); E+=[(b+i,b+i+1) for i in range(len(c)-1)]; near.append(q)
    hx,hz=(h if isinstance(h,tuple) else (h,h)) ; x0,y0,x1,y1=poly.bounds; G=np.stack(np.meshgrid(np.arange(x0+hx/2,x1,hx),np.arange(y0+hz/2,y1,hz)),-1).reshape(-1,2); inn=poly.buffer(-min(hx,hz)*.4)
    if len(G): G=G[contains_xy(inn,G[:,0],G[:,1])]
    for q in near: G=G[distance(points(G),q)>.012]
    r=delaunay_2d_cdt([Vector(p) for p in V+G.tolist()],E,[],0,1e-6); U=np.array([tuple(v) for v in r[0]]); F=[t for t in r[2] if contains_xy(poly,*U[list(t)].mean(0))]; return U,F
def normals(P,F):
    N=np.zeros_like(P)
    for t in F: n=np.cross(P[t[1]]-P[t[0]],P[t[2]]-P[t[0]]); N[list(t)]+=n
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def sheet(f,poly,m,h,out,off=0,back=None,gap=.010,rim=0,smooth=.6,edge=None,uv=None,lines=()):
    """Curved skin f(u,v)->xyz over a flat outline. out(P): rough outward direction. off lifts it, rim folds its edge inward, back adds an inside skin."""
    for g in getattr(poly,'geoms',[poly]):
        U,F=mesh2d(g,h,edge,lines); P=f(U); N=normals(P,F)
        if np.sum(N*out(P))<0: F=[t[::-1] for t in F]; N=-N
        Q=P+N*off; V=Q; T=list(F)
        if rim:                                                            # walls round the outline
            n=len(Q); E={}
            for t in F:
                for i in range(3): a,b=t[i],t[(i+1)%3]; E[(a,b)]=1
            bd=[(a,b) for a,b in E if (b,a) not in E]; V=np.r_[Q,P+N*(off-rim)]; T+=[(b,a,a+n,b+n) for a,b in bd]
        uvs=None
        if uv: uvs=uv(U); uvs=np.r_[uvs,uvs] if rim else uvs
        raw(V,T,m,smooth,uvs)
        if back: raw(P-N*gap,[t[::-1] for t in F],back,smooth)
AX,TR,R=.995,.575,.205
# ==== front cowl: at each height a bent section from side to side
ZX=np.array([.215,.24,.28,.36,.45,.543,.64,.70,.767,.85,.956,1.017,1.054,1.097,1.279,1.446,1.606,1.66]); X0=np.array([.52,.60,.655,.725,.79,.88,.935,.958,.975,.985,.990,.985,.972,.930,.840,.748,.662,.632])
cx0=PC(ZX,X0); cxe=PC([.215,.25,.30,.363,.419,.556,.749,.914,1.037,1.174,1.378,1.534,1.66],[.42,.45,.48,.513,.539,.557,.576,.586,.587,.570,.545,.514,.495]); cw=PC([.215,.24,.297,.385,.60,.774,.93,1.065,1.3,1.52,1.66],[.34,.39,.468,.503,.531,.541,.544,.541,.524,.505,.492])
def tab(p): p=np.array(p); a=np.r_[0,np.cumsum(np.hypot(np.diff(p[:,0])*.53,np.diff(p[:,1])*.40))]; a/=a[-1]; return PC(a,p[:,0]),PC(a,p[:,1])
LO=tab([(0,0),(.18,.010),(.36,.045),(.6,.16),(.85,.46),(.95,.76),(1,1)]); HI=tab([(0,0),(.2,.030),(.4,.12),(.6,.29),(.8,.60),(.92,.83),(1,1)])
sm=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1)); TL=.72                 # TL: length of half a section, so outlines keep their proportions
def cowl(U):
    t=np.clip(np.abs(U[:,0])/TL,0,1); z=U[:,1]; k=sm((z-1.0)/.16); s=LO[0](t)*(1-k)+HI[0](t)*k; d=LO[1](t)*(1-k)+HI[1](t)*k; x=cx0(z)-(cx0(z)-cxe(z))*d; y=cw(z)*s
    r=np.hypot(y/.185,np.maximum(z-.40,0)/.245); rec=sm((1.42-r)/.62)*sm((z-.215)/.02); x=np.minimum(x,x*(1-rec)+.735*rec)              # hollow over the front wheel
    return np.c_[x,np.sign(U[:,0])*y,z]
TT=np.linspace(0,1,400)
def t_of(y,z):
    k=float(sm((z-1.0)/.16)); s=LO[0](TT)*(1-k)+HI[0](TT)*k; return math.copysign(np.interp(abs(y)/float(cw(z)),s,TT)*TL,y)
def front(P): return [(t_of(y,z),z) for y,z in P]                           # outline read in the front photo (y,z) -> cowl coordinates
import json; sys.path.insert(0,'.'); from cam import on; CAM=np.array(json.load(open('cams.json'))['cam']['front'])
def px(L,off=0,k=1.25,o=60,mirror=False):
    """Pixels of the front photo (as read off its ruler sheet) dropped onto the cowl along their sight lines."""
    out=[]
    for a,b in L:
        x=.9
        for _ in range(25):
            _,y,z=on(CAM,[a/k,b/k+o],0,x)[0]; z=min(max(z,.22),1.655); t=t_of(np.clip(y,-float(cw(z)),float(cw(z))),z); x=.5*x+.5*(cowl(np.array([[t,z]]))[0,0]+off)
        out.append((abs(t) if mirror else t,z))
    return out
def sym(L,**k):                                                            # outline read on the picture's right half (car's left), made whole
    p=px(L,mirror=True,**k); return [(-t,z) for t,z in p[::-1] if t>.004]+p
fwd=lambda P:np.c_[np.ones(len(P)),P[:,1]*1.2,0*P[:,0]]
half=lambda p:[(-y,z) for y,z in p[::-1] if y>1e-6]+list(p)
scr_o=sym([(752,563),(1000,560),(1120,549),(1178,528),(1203,498),(1212,462),(1205,300),(1192,112),(1180,76),(1160,56),(1120,50),(1000,46),(752,42)]); SO=Polygon(rnd(scr_o,1)); SI=SO.buffer(-.024)
top=1.648; TOE=[(TL,.375),(.717,.335),(.706,.300),(.684,.272),(.650,.252),(.60,.242),(.50,.240)]; dom=Polygon([(-a,b) for a,b in TOE]+TOE[::-1]+[(TL,top),(-TL,top)])
DD=dom.difference(SO.buffer(-.010)); LOW=box(-.37,.2,.37,.76); sheet(cowl,DD.difference(LOW),'paint',.045,fwd,edge=.035); sheet(cowl,DD.intersection(LOW),'paint',.022,fwd,edge=.035); sheet(cowl,DD,'paint',.075,lambda P:-fwd(P),off=.012,edge=.05)
sheet(cowl,SI.buffer(.006),'glass',.07,fwd,off=-.006); ring=np.array(SO.buffer(-.012).exterior.segmentize(.035).coords)
sheet(cowl,SO.difference(SI),'trim',.05,fwd,off=.010,rim=.024,edge=.03)
E=np.array(TOE[::-1]+[(TL,z) for z in np.linspace(.42,1.600,29)]); pe=cowl(E)
with both(): tube(pe[2:]+[-.004,-.006,0],.011,'paint',8)                        # folded edge of the door opening
# roof edge above the glass
yy=np.linspace(-.5,.5,25); vis=lambda x,z,k:np.c_[x-.15*np.abs(yy/.5)**2.2*k,yy,z-.032*np.abs(yy/.5)**3]
A=[vis(.628,1.628,1),vis(.676,1.628,1),vis(.690,1.640,1),vis(.682,1.655,1),vis(.60,1.668,.8),vis(.47,1.672,.3)]; n=len(yy); raw(np.concatenate(A),[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j) for i in range(5) for j in range(n-1)],'paint',.9,ref=(.45,0,1.60))
# rubbing strip, plate, lamp frames, grille
st=sym([(752,688),(900,688),(1050,684),(1180,680),(1265,672)]); g=cowl(np.array(st)); tube(g+np.c_[np.ones(len(g))*.004,0*g[:,1],0*g[:,1]],.011,'trim',8,36)
with both(): boxy((.016,.050,.112),(.600,.546,.988),'trim',.005,(0,0,.18)); [lathe([(.0001,.006),(.006,.005),(.007,0)],(.603,.572,z),'hub',8) for z in(.955,.985,1.025)]
bz=px([(985,985),(966,960),(962,925),(966,870),(985,810),(1010,765),(1040,748),(1100,737),(1200,722),(1262,714),(1280,722),(1284,745),(1272,830),(1252,890),(1225,935),(1190,962),(1120,975),(1050,978)],off=.02); BZ=Polygon(rnd(bz,1))
lp=px([(984,918),(1000,870),(1018,826),(1040,804),(1080,797),(1180,782),(1245,770),(1253,790),(1246,840),(1238,858),(1160,884),(1145,915),(1130,926),(1000,927)],off=.012); LP=Polygon(rnd(lp,1)); sp=px([(1192,772),(1160,890)],off=.012); cut=LineString(sp).buffer(.006)
def ringed(outer,inner,prof,m,n=88):
    """A smooth frame between two outlines. prof: (share of the way in, height above the cowl)."""
    c=np.array(inner.centroid.coords[0]); a=np.linspace(0,math.tau,n,endpoint=False)
    def hit(p,w): q=LineString([c,c+3*np.array([math.cos(w),math.sin(w)])]).intersection(p.exterior); g=[np.array(x.coords)[-1] for x in getattr(q,'geoms',[q])]; return max(g,key=lambda v:np.linalg.norm(v-c))
    O=np.array([hit(outer,w) for w in a]); I=np.array([hit(inner,w) for w in a]); V=[]
    for f,h in prof: U=O*(1-f)+I*f; P=cowl(U); k=np.c_[np.ones(n),P[:,1]*1.1,0*P[:,0]]; k/=np.linalg.norm(k,axis=1,keepdims=True); V.append(P+k*h)
    k=len(prof); raw(np.concatenate(V),[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)],m,1.2,ref=cowl(c[None])[0]-[.3,0,0])
with both():
    ringed(BZ,LP,[(0,-.004),(.0,.010),(.10,.024),(.35,.031),(.70,.027),(.93,.020),(1,.006)],'grey')
    sheet(cowl,LP.buffer(.004),'bowl',.05,fwd,off=.003); sheet(cowl,LP.buffer(.002),'clear',.05,fwd,off=.017)
    sheet(cowl,Polygon(px([(1172,872),(1238,850),(1244,780),(1196,788)],off=.012)).buffer(0),'amber',.05,fwd,off=.008); sheet(cowl,cut.intersection(LP),'grey',.03,fwd,off=.019)
    c=cowl(np.array(px([(1078,852)],off=.012)))[0]; LX=(1,.25,0)          # round reflector: dark gap, bright ring, stepped dish, bulb
    lathe([(.0565,.004),(.0565,.0125),(.0515,.0125),(.0515,.004)],c,'dark',36,LX); lathe([(.0515,.008),(.0500,.0155),(.0470,.0165),(.0445,.0145)],c,'bowl',36,LX)
    lathe([(.0445,.0145),(.0395,.0060),(.0380,.0120),(.0320,.0050),(.0305,.0105),(.0240,.0040),(.0225,.0090),(.0150,.0035),(.0001,.003)],c,'bowl',36,LX); lathe([(.0001,.0165),(.007,.0150),(.0105,.010),(.0105,.004)],c,'chrome',14,LX)
GR=Polygon(rnd(sym([(750,1028),(822,1027),(850,1015),(925,970),(962,966),(955,905),(966,818),(750,818)],off=.026),1)); ME=Polygon(sym([(750,986),(830,985),(900,900),(945,896),(946,871),(888,869),(842,851),(750,851)],off=.02)); HX=Polygon(sym([(750,950),(820,950),(858,900),(815,867),(750,867)],off=.03))
sheet(cowl,GR.difference(ME),'grey',.05,fwd,off=.026,rim=.03,edge=.03); sheet(cowl,ME,'mesh',.06,fwd,off=.020); sheet(cowl,HX,'grey',.06,fwd,off=.030,rim=.012)
cell=[]                                                                    # honeycomb of the grille as dark dots
for i in range(-26,27):
    for j in range(0,17):
        y=i*.0072+(j%2)*.0036; z=.700+j*.0084
        if contains_xy(ME.buffer(-.004).difference(HX.buffer(.004)),t_of(y,z),z): cell.append((y,z))
def dots(C,at,nrm,r,m):
    V=[];F=[]
    for y,z in C: b=len(V); p=np.array(at(y,z)); V+=[p+[0,r*math.cos(a),r*math.sin(a)] for a in np.linspace(0,math.tau,4,endpoint=False)]; F.append((b,b+1,b+2,b+3) if nrm>0 else (b+3,b+2,b+1,b))
    raw(V,F,m,0)
dots(cell,lambda y,z:cowl(np.array([[t_of(y,z),z]]))[0]+[.0215,0,0],1,.0032,'dark')
boxy((.010,.21,.105),(1.0,0,.922),'plate',.004)
lathe([(.0001,.016),(.012,.015),(.016,0)],(.984,.0,1.032),'trim',12,(1,0,.3)); tube([(.99,0,1.035),(.945,.075,1.12),(.905,.135,1.215)],[.006,.005,.004],'trim',6); tube([(.932,.075,1.135),(.835,.225,1.33)],.006,'trim',6)
# ---- mirrors
with both():
    boxy((.075,.132,.180),(.553,.614,1.433),'grey',.024,(0,.03,-.12),3); boxy((.004,.112,.158),(.5135,.608,1.433),'chrome',.001,(0,.03,-.12)); boxy((.03,.070,.034),(.553,.535,1.385),'trim',.010); boxy((.045,.022,.100),(.556,.505,1.350),'trim',.009)
# ==== canvas hood. Half section at the back rib and at the front edge, and the ridge line along the roof
B=np.array([(0,1.757),(.20,1.7555),(.39,1.751),(.475,1.737),(.537,1.695),(.572,1.600),(.583,1.475),(.586,1.379),(.600,1.187),(.619,.998),(.622,.965)]); Fq=np.array([(0,1.676),(.20,1.672),(.38,1.660),(.450,1.650),(.495,1.628),(.516,1.590),(.527,1.546),(.530,1.45),(.54,1.25),(.55,1.05),(.55,1.0)])
qs=np.r_[0,np.cumsum(np.linalg.norm(np.diff(B,axis=0),axis=1))]; QB=[PC(qs,B[:,i]) for i in(0,1)]; QF=[PC(qs,Fq[:,i]) for i in(0,1)]; XF,XB=.530,-.744
RX=[.53,.168,-.143,-.44,-.744]; RZ=[1.676,1.707,1.736,1.748,1.757]                       # ridge heights at the ribs; the canvas sags a little between them
def ridge(x): z=np.interp(x,RX[::-1],RZ[::-1]); d=np.min(np.abs(x[:,None]-np.array(RX)),1); return z-.006*sm(d/.15)
def roof(U):
    x=np.clip(U[:,0],XB,XF); k=(x-XB)/(XF-XB); q=U[:,1]; y=QB[0](q)*(1-k)+QF[0](q)*k; z=QB[1](q)*(1-k)+QF[1](q)*k; zz=np.interp(x,[XB,XF],[1.757,1.676]); return np.c_[x,y,z+(ridge(x)-zz)*sm((1.0-q)/.35)]
low=PC([-.76,-.66,-.55,-.252,-.123,.154,.506,.54],[1.545,1.572,1.580,1.594,1.598,1.572,1.546,1.543])
def qlow(x): q=np.linspace(.4,.9,300); return q[np.argmin(np.abs(roof(np.c_[0*q+x,q])[:,2]-float(low(x))))]
XS=np.linspace(XB,XF,26); XG=np.unique(np.round(np.concatenate([np.linspace(b,a,5) for a,b in zip(RX[1:],RX)]),5))[::-1]; dR=Polygon([(XB,0),(XF,0)]+[(x,qlow(x)) for x in XS[::-1]]); up=lambda P:np.c_[0*P[:,0],P[:,1],P[:,2]-1.3]
XR=PC([.965,1.0,1.27,1.50],[1.369,1.367,1.337,1.309]); 
def xback(z): return -np.where(z<1.50,XR(np.clip(z,.965,1.5)),np.interp(z,[1.50,1.52,1.639,1.743,1.757],[1.309,1.306,1.223,1.054,.76]))
RC=.115
def hood(U):                                                              # u: 0..1 along the side, 1..2 round the corner, 2..3 across the back; v: down the section
    u,q=U[:,0],U[:,1]; Y=QB[0](q); z=QB[1](q); xb=np.where(q<QT,-(.744+(1.054-.744)*q/QT),xback(z)+.02*sm((z-1.03)/.1)*sm((1.60-z)/.06)); r=np.minimum(np.minimum(RC,Y),np.maximum(XB-xb,0)); a=np.clip(u-1,0,1)*math.pi/2
    x=np.where(u<1,XB+(xb+r-XB)*u,xb+r-r*np.sin(a)); y=np.where(u<=2,Y-r+r*np.cos(a),(Y-r)*(3-u)); return np.c_[np.where(u>2,xb,x),y,z]
zq=lambda z:float(np.interp(-z,-QB[1](np.linspace(0,qs[-1],500)),np.linspace(0,qs[-1],500))); QE=lambda u:zq(.965+.035*min(u,1.0))
QT=zq(1.743); ROWS=[np.linspace(a,b,k) for a,b,k in zip([0,QT,zq(1.639),zq(1.52)],[QT,zq(1.639),zq(1.52),zq(.966)],(5,6,5,8))]
def bk(y,z): q=zq(z); return (3-abs(y)/(float(QB[0](q))-RC),q)
W0=Polygon([(3.2,zq(1.44)),bk(.213,1.44),bk(.245,1.425),bk(.257,1.40),bk(.253,1.24),bk(.243,1.21),bk(.211,1.19),(3.2,zq(1.19))]); W0=Polygon(np.r_[rnd(np.array(W0.exterior.coords)[:-1],2,False),[[3.2,zq(1.19)]]]).buffer(0)
VR=np.unique(np.round(np.concatenate(ROWS),6)); VR=VR[VR<1.0]
with both(): [grid(roof,np.linspace(b,a,5),VR,'canvas','liner',smooth=.6,vend=qlow) for a,b in zip(RX[1:],RX)]; tube(roof(np.array([(x,qlow(x)) for x in XG]))+[0,.001,-.003],.009,'canvas',6)
dH=Polygon([(0,0.0),(3,0.0),(3,zq(1.0)),(1,zq(1.0)),(0,QE(0))]); out3=lambda P:np.c_[P[:,0]+.7,P[:,1]*1.5,np.maximum(P[:,2]-1.45,0)*4]
with both():
    US=[0,.25,.5,.75,.92,1,1.125,1.25,1.375,1.5,1.625,1.75,1.875,2]
    for r in ROWS[:3]: grid(hood,US+[2.33,2.66,3],r,'canvas','liner',smooth=.45 if r[0]<.1 else .7)
    grid(hood,US+[2.12],ROWS[3],'canvas','liner',smooth=.7,vend=QE); sheet(hood,dH.intersection(box(2.10,ROWS[3][0]-.012,3,3)).difference(W0),'canvas',(.2,.12),out3,off=-.001,back='liner',edge=.07); sheet(hood,W0.intersection(box(0,0,3,3)),'clear',(.3,.1),out3,off=-.004)
    fr=W0.buffer(.0).exterior; o=[bk(*p) for p in((.0,1.468),(.225,1.468),(.268,1.450),(.288,1.41),(.284,1.235),(.270,1.19),(.235,1.162),(.0,1.160))]; o=[(3.0,o[0][1])]+rnd(o,2,False).tolist()+[(3.0,o[-1][1])]; sheet(hood,Polygon(o).buffer(0).difference(W0),'canvas',(.2,.05),out3,off=.004,rim=.004)
    tube(hood(np.array([(u,QE(u)) for u in US+[2.33,2.66,3]]))+[0,.002,-.002],.010,'canvas',6); s=np.linspace(.10,.97,18); tube(hood(np.array([(1.0,q) for q in ROWS[3][:-1]]))+[0,.004,0],.006,'canvas',5)
    tube(roof(np.array([(XB,q) for q in np.r_[qlow(XB+.01),[v for v in np.concatenate(ROWS) if v>qlow(XB+.01)+.02]]]))+[.004,0,0],.011,'canvas',6)        # front edge of the side curtain
# ---- posts, roof rails and ribs
with both():
    tube([(-.137,.565,.88),(-.137,.560,1.60)],.0135,'trim'); tube([(-.655,.560,.94),(-.650,.548,1.545)],.012,'trim'); tube([(.50,.500,1.545),(-.137,.548,1.580),(-.650,.545,1.545)],.010,'trim'); tube([(-.650,.545,1.545),(-1.05,.50,1.50),(-1.24,.42,1.38)],.009,'trim')
    [boxy((.030,.006,.15),(x,.535,1.49),'trim',.002) for x in(-.18,-.245,-.315)]
for x in(.168,-.143,-.44,-.70): q=np.linspace(0,.66,14); p=roof(np.c_[0*q+x,q]); p=np.r_[(p*[1,-1,1])[::-1],p[1:]]; tube(p*[1,.97,1]-[0,0,.034],.008,'trim',6)
# ==== rear tub: side, corner, back in one skin
BX=PC([.29,.332,.372,.43,.495,.55,.728,.864,1.02],[1.325,1.340,1.366,1.378,1.376,1.362,1.344,1.330,1.322]); arch=[(-.755,.27),(-.757,.33),(-.770,.388),(-.812,.448),(-.894,.494),(-.989,.509),(-1.097,.504),(-1.178,.461),(-1.231,.379),(-1.250,.325),(-1.252,.27)]; ARC=Polygon(rnd(arch,1)); RT=.075; UC=-1.27; FD=[0,.045,.060,.080,.100]
def crease(d): c=np.array(ARC.buffer(d,32).exterior.coords)[:-1]; c=c[(c[:,1]>.30)&(c[:,0]>=UC)]; c=c[np.argsort(-np.unwrap(np.arctan2(c[:,1]-.30,c[:,0]+1.0))*-1)]; return c.tolist()+[(UC-.06,c[-1,1]),(UC-.118,c[-1,1])]
from shapely import distance,points
def tub(U):
    u,z=U[:,0],U[:,1]; xb=-BX(z); d=distance(points(np.c_[np.maximum(u,UC),z]),ARC); y0=.606-.016*sm((.42-z)/.12)+.022*sm((.60-z)/.12)*sm((-u-1.12)/.1); fl=np.interp(d,FD,[.036,.036,.031,.018,0])
    k=sm((-u-1.12)/.15); xs=u+k*(xb+RT-UC); a=np.clip((UC-u)/.118,0,1)*math.pi/2; x=np.where(u>=UC,xs,xb+RT-RT*np.sin(a)); y=np.where(u>=UC-.118,y0-RT+RT*np.cos(a),0); yb=y0-RT; v=UC-.118-u
    return np.c_[np.where(v>0,xb,x),np.where(v>0,yb*(1-v/.531),y+fl*sm(1-a/(math.pi/2))),z]
jamb=rnd([(-.473,.300),(-.473,.391),(-.495,.459),(-.517,.568),(-.536,.676),(-.546,.784),(-.570,.859),(-.632,.912),(-.694,.965)],1,False); UE=UC-.118-.531
dT=Polygon([(-.755,.300)]+[tuple(p) for p in jamb]+[(-1.2,1.0),(UE,1.0),(UE,.335),(-1.29,.330)]).buffer(0).difference(ARC); outT=lambda P:np.c_[P[:,0]+.9,P[:,1]*1.5,0*P[:,0]]
clip=lambda f:(lambda U:f(U)*[1,1,1]*np.array([1,1,1]) if False else np.c_[f(U)[:,0],np.maximum(f(U)[:,1],0),f(U)[:,2]])
with both():
    sheet(clip(tub),dT,'paint',.036,outT,back='liner',gap=.012,edge=.035,lines=[crease(d) for d in FD[1:]]); J=tub(jamb); tube(J+[0,-.006,0],.010,'paint',8); e=np.array(ARC.exterior.segmentize(.04).coords); e=e[e[:,1]>.31]; e=e[np.argsort(-e[:,0])]; tube(tub(rnd(arch[1:-1],1,False)),.007,'paint',6)
    q=np.array(rnd(arch,1)); q=np.array(rnd(arch[1:-1],1,False)); k=len(q); a=tub(q); b=a.copy(); b[:,1]=.44; raw(np.r_[a,b],[(i,k+i,k+i+1,i+1) for i in range(k-1)],'dark',ref=(-1,.52,.3),away=False); raw(np.r_[b,[[-1.0,.44,.3]]],[(i,i+1,k) for i in range(k-1)],'dark',ref=(-1,.52,.3),away=False)
    boxy((.002,.006,.006),(-1.0,.60,.9),'dark')
    # bumper wraps the corner
    p=[(-1.33,.655),(-1.395,.655),(-1.44,.642),(-1.463,.60),(-1.468,.30),(-1.468,0)]; p=np.array(p); k=len(p); V=[(x+dx,y+dy*(y>0),z) for z,dx,dy in((.476,.10,-.02),(.476,.012,-.004),(.468,0,0),(.392,0,0),(.384,.012,-.004),(.384,.10,-.02)) for x,y in p]; raw(V,[(i*k+j,i*k+j+1,(i+1)*k+j+1,(i+1)*k+j) for i in range(5) for j in range(k-1)],'paint',.7,ref=(-1.2,.3,.43))
    hexa([(-1.255,.425,.150),(-1.267,.425,.150),(-1.267,.650,.146),(-1.255,.650,.146)],[(-1.258,.440,.345),(-1.270,.440,.345),(-1.270,.632,.345),(-1.258,.632,.345)],'trim',.003); boxy((.05,.028,.10),(-1.36,.42,.335),'trim',.005)
    lathe([(.016,-.09),(.016,.03)],(-.995,.43,.215),'trim',10); lathe([(.030,-.24),(.036,-.22),(.028,-.20),(.036,-.18),(.028,-.16),(.034,-.14),(.022,-.10)],(-.995,.43,.225),'dark',12)
    tube([(-.60,.44,.30),(-.80,.47,.24),(-.99,.45,.205)],.028,'trim')          # trailing arm
back=lambda y,z:np.array([-float(BX(z)),y,z])
# engine lid, its perforations and louvres, lamps, plate
lid=rnd([(.345,.985),(-.345,.985),(-.345,.525),(.345,.525)],0); lp2=np.array(Polygon(lid).buffer(-.03).buffer(.03).exterior.segmentize(.08).coords); tube([back(y,z)-[.0005,0,0] for y,z in lp2],.0035,'dark',5)
D=[]
for s in(1,-1):
    for z0,z1 in((.845,.900),(.690,.828),(.614,.664)):
        for j,z in enumerate(np.arange(z0,z1,.0098)):
            for y in np.arange(.100,.300,.0125): D.append((s*(y+(j%2)*.0062),z))
D=[(y,z) for y,z in D if not(-.24<y<-.10 and .735<z<.79)]; dots(D,lambda y,z:back(y,z)-[.0022,0,0],-1,.0041,'dark')
for z in(.885,.818,.750,.683,.615): boxy((.010,.110,.013),back(0,z)-[.003,0,0],'paint',.005); boxy((.006,.100,.004),back(0,z-.010)-[.002,0,0],'dark')
for y,z in((-.285,.962),(-.285,.565)): lathe([(.0001,.016),(.016,.014),(.017,.004)],back(y,z),'trim',5,(-1,0,0))
lathe([(.0001,.012),(.012,.010),(.013,0)],back(-.287,.762),'hub',12,(-1,0,0))
with both():
    def oval(y0,z0,w,h,p=3.2,n=36): a=np.linspace(0,math.tau,n,endpoint=False); return Polygon(np.c_[y0+w*np.sign(np.cos(a))*np.abs(np.cos(a))**(2/p),z0+h*np.sign(np.sin(a))*np.abs(np.sin(a))**(2/p)])
    TLb=lambda U:np.c_[-1.337-.012*(U[:,0]<0)-.10*(.92-U[:,1]),U[:,0],U[:,1]]; ho=oval(.497,.802,.066,.115); le=oval(.497,.802,.046,.099); bak=lambda P:np.c_[-np.ones(len(P)),0*P[:,0],0*P[:,0]]
    sheet(TLb,ho,'trim',.05,bak,off=.034,rim=.05); sheet(TLb,le.intersection(box(0,.80,1,.86)),'tail2',.04,bak,off=.043,rim=.010); sheet(TLb,le.intersection(box(0,.60,1,.795)),'tail',.04,bak,off=.043,rim=.010); sheet(TLb,le.intersection(box(0,.865,1,1)),'tail',.04,bak,off=.043,rim=.010); sheet(TLb,oval(.488,.875,.020,.014),'amber',.04,bak,off=.045)
boxy((.012,.215,.105),(-1.372,-.492,.585),'plate',.004,(0,-.08,0)); boxy((.022,.115,.030),back(-.50,.672)-[.010,0,0],'trim',.010)
with both(): pass
boxy((.004,.10,.082),(-1.052,.6085,.928),'paint',.002,(0,0,math.pi/2)); lathe([(.0001,.006),(.008,.005),(.009,0)],(-1.09,.611,.928),'hub',10)                     # fuel lid on the left
boxy((.16,.012,.040),(-1.03,-.608,.945),'trim',.012); lathe([(.045,-.23),(.050,-.22),(.050,.22),(.045,.23),(.0001,.232)],(-1.24,-.19,.285),'trim',16); boxy((.30,.42,.22),(-.96,0,.33),'dark',.04)     # GUESS: engine is a plain dark block under the lid
# ==== sill, floor, pillar and bulkhead behind the driver
with both():
    SX=[(-.76,.578,.590,.297,.385),(.28,.505,.520,.290,.366),(.37,.492,.510,.288,.363),(.43,.474,.500,.262,.362),(.48,.450,.484,.246,.362),(.53,.415,.460,.244,.365)]    # sill: x, outer y low and high, bottom, top
    V=[p for x,yl,yh,a,b in SX for p in((x,yl-.10,a),(x,yl-.012,a),(x,yl,a+.012),(x,yh,b-.012),(x,yh-.012,b),(x,yh-.10,b))]; raw(V,[(6*i+j,6*i+j+1,6*i+j+7,6*i+j+6) for i in range(5) for j in range(5)]+[tuple(range(6))],'paint',.7,ref=(-.2,.48,.33))
    sheet(lambda U:np.c_[U[:,0],.500+(U[:,1]-.375)*.22-np.maximum(U[:,0]-.50,0)*.35,U[:,1]],Polygon(rnd([(.385,.350),(.385,.363),(.440,.366),(.485,.380),(.515,.405),(.530,.440),(.540,.480),(.552,.480),(.545,.350)],1)),'paint',.03,lambda P:np.c_[0*P[:,0],1+0*P[:,0],0*P[:,0]],rim=.03,back='paint',gap=.030)
    hexa([(-.008,.50,.36),(-.142,.50,.36),(-.142,.590,.36),(-.008,.578,.36)],[(-.085,.50,.885),(-.156,.50,.885),(-.156,.588,.885),(-.085,.582,.885)],'paint',.014); boxy((.078,.085,.014),(-.123,.546,.892),'paint',.005)
    hexa([(-.19,.555,.312),(-.42,.555,.312),(-.42,.632,.318),(-.19,.632,.345)],[(-.19,.555,.384),(-.42,.555,.386),(-.42,.632,.386),(-.19,.632,.384)],'trim',.006)
raw([(.60,-.40,.366),(.60,.40,.366),(.50,.49,.366),(-.50,.56,.366),(-.50,-.56,.366),(.50,-.49,.366)],[(0,1,2,3,4,5)],'liner',0); raw([(.60,-.40,.360),(.60,.40,.360),(.50,.49,.360),(-.50,.56,.360),(-.50,-.56,.360),(.50,-.49,.360)],[(5,4,3,2,1,0)],'dark',0); hexa([(-.055,-.51,.36),(-.140,-.51,.36),(-.140,.51,.36),(-.055,.51,.36)],[(-.115,-.51,.872),(-.150,-.51,.872),(-.150,.51,.872),(-.115,.51,.872)],'paint',.008); hexa([(.58,-.38,.366),(.02,-.48,.366),(.02,.48,.366),(.58,.38,.366)],[(.58,-.38,.374),(.02,-.48,.374),(.02,.48,.374),(.58,.38,.374)],'trim',.002)
hexa([(-.455,-.585,.36),(-.475,-.585,.36),(-.475,.585,.36),(-.455,.585,.36)],[(-.500,-.585,.70),(-.520,-.585,.70),(-.520,.585,.70),(-.500,.585,.70)],'paint',.004)
# ---- seats
hexa([(.285,-.245,.37),(-.045,-.245,.37),(-.045,.245,.37),(.285,.245,.37)],[(.330,-.265,.680),(-.060,-.265,.680),(-.060,.265,.680),(.330,.265,.680)],'trim',.02); boxy((.40,.60,.082),(.140,0,.732),'seat',.030,(0,-.02,0),3); hexa([(-.098,-.40,.880),(-.165,-.40,.880),(-.165,.40,.880),(-.098,.40,.880)],[(-.120,-.37,1.135),(-.170,-.37,1.135),(-.170,.37,1.135),(-.120,.37,1.135)],'seat',.022); boxy((.045,.40,.10),(-.148,0,1.15),'seat',.020)
boxy((.44,1.10,.105),(-.62,0,.718),'seat',.030,(0,.03,0),3); hexa([(-.72,-.545,.75),(-.82,-.545,.75),(-.82,.545,.75),(-.72,.545,.75)],[(-.86,-.545,1.17),(-.94,-.545,1.17),(-.94,.545,1.17),(-.86,.545,1.17)],'seat',.03); boxy((.50,1.12,.02),(-1.08,0,1.0),'liner')
with both():                                                              # black padding inside the door jamb
    J2=jamb[jamb[:,1]>.76]; a=np.c_[J2[:,0],0*J2[:,0]+.592,J2[:,1]]; b=np.c_[J2[:,0]-.12,0*J2[:,0]+.592,J2[:,1]]; c=a-[-.052,.012,-.040]; d=c-[0,.05,0]; k=len(a); raw(np.r_[a,c,d],[(i,i+1,k+i+1,k+i) for i in range(k-1)]+[(k+i,k+i+1,2*k+i+1,2*k+i) for i in range(k-1)],'seat',ref=(-.75,.3,.75))
# ---- handlebar, column, dash
tube([(.74,0,.40),(.565,0,.98)],.026,'trim',10);
NODE='bar'                                                                 # turns about the column
tube([(.43,.345,.945),(.50,.23,1.005),(.565,.08,1.015),(.565,-.08,1.015),(.50,-.23,1.005),(.43,-.345,.945)],.013,'hub',8,20); boxy((.10,.17,.075),(.575,0,1.03),'trim',.025)
with both(): tube([(.44,.33,.952),(.375,.410,.915)],.018,'trim',10); tube([(.46,.29,.968),(.505,.40,.965)],.006,'hub',6); boxy((.05,.05,.045),(.462,.285,.975),'trim',.010)
NODE='body'
boxy((.13,.88,.20),(.70,0,.90),'trim',.04)                                  # GUESS: dash tray
# ==== decals: round fleet number and SUG, drawn by the game
def decal(f,c,w,h,m,out,off=.003,flat=None):
    sheet(f,Polygon(c),m,.05,out,off=off,uv=lambda U:np.c_[(U[:,0]-w[0])/(w[1]-w[0]),(U[:,1]-h[0])/(h[1]-h[0])])
def circ(cx,cz,r): return [(cx+r*math.cos(a),cz+r*math.sin(a)) for a in np.linspace(0,math.tau,28,endpoint=False)]
def side(s): return lambda U:np.c_[U[:,0],0*U[:,0]+s*.608,U[:,1]]
for s in(1,-1):                                                           # read left to right from outside: forward is on the left of the left side
    w=lambda a,b:(a,b) if s<0 else (b,a)
    decal(side(s),circ(-.86,.80,.072),w(-.932,-.788),(.728,.872),'num',lambda P,s=s:np.c_[0*P[:,0],0*P[:,0]+s,0*P[:,0]]); 
    decal(side(s),[(-1.225,.755),(-.965,.755),(-.965,.845),(-1.225,.845)],w(-1.225,-.965),(.755,.845),'sug',lambda P,s=s:np.c_[0*P[:,0],0*P[:,0]+s,0*P[:,0]])
fc=circ(t_of(.30,.585),.585,.075); u0=fc[0][0]-.075; decal(cowl,fc,(u0-.075,u0+.075),(.51,.66),'num',fwd)
bf=lambda U:np.c_[-BX(U[:,1]),U[:,0],U[:,1]]; aft=lambda P:np.c_[-np.ones(len(P)),0*P[:,0],0*P[:,0]]
decal(bf,[(-.12,.900),(.12,.900),(.12,.978),(-.12,.978)],(.12,-.12),(.898,.980),'sug',aft); decal(bf,circ(.475,.600,.062),(.537,.413),(.538,.662),'num',aft)
# ==== front fork, mudguard and flap: these steer with the wheel (origin at the wheel hub)
NODE='fork'; o=np.array([AX,0,R])
FX=[1.184,1.150,1.095,1.040,1.006,.950,.897,.862,.835,.800,.778]; FT=[.447,.480,.522,.547,.560,.573,.572,.545,.500,.430,.360]; FE=[.437,.425,.415,.411,.409,.408,.405,.396,.380,.360,.335]; FW=[.100,.138,.150,.156,.160,.162,.162,.157,.146,.120,.095]
V=[];n=13
for x,t,e,w in zip(FX,FT,FE,FW):
    for a in np.linspace(-1,1,n): c=abs(a); V.append((x-(.035*c**4 if x>1.17 else .012*c**4 if x>1.12 else 0),w*math.copysign(min(1,1.35*c-.35*c**3),a) if c<1 else w*a,e+(t-e)*max(0,1-c**2.6)**.62))
V=np.array(V)-o; F=[(i*n+j,(i+1)*n+j,(i+1)*n+j+1,i*n+j+1) for i in range(len(FX)-1) for j in range(n-1)]; raw(V,F,'paint',.9,ref=(0,0,.2)); raw(V*.985,F,'dark',.9,ref=(0,0,.2),away=False)
tube(np.array([(.985,-.105,.46),(1.02,-.10,.30),(1.035,-.095,.215)])-o,.017,'trim'); tube(np.array([(.945,-.100,.45),(.960,-.100,.25)])-o,.012,'hub'); th=np.linspace(0,math.tau*7,80); tube(np.c_[.945+.015*th/th[-1]+.022*np.cos(th),-.100+.022*np.sin(th),.43-.16*th/th[-1]]-o,.0045,'trim',4)
tube(np.array([(1.04,-.10,.215),(.96,-.095,.205),(.93,-.09,.235)])-o,.020,'trim'); lathe([(.024,-.105),(.024,-.02),(.0001,-.018)],(0,0,0),'trim',12); tube(np.array([(.90,0,.56),(.845,0,.70)])-o,.028,'trim',10); boxy((.014,.150,.180),np.array([.757,.0,.270])-o,'trim',.004,(0,.10,0))
# ==== wheel, face towards +y
NODE='wheel'; HW=.052
raw([(.1135*math.cos(a),y,.1135*math.sin(a)) for y in(-HW*.86,HW*.86) for a in np.linspace(0,math.tau,24,endpoint=False)],[(j,(j+1)%24,24+(j+1)%24,24+j) for j in range(24)],'alloy',ref=(0,0,0),away=False)      # inside of the rim
lathe([(.112,-HW*.80),(.128,-HW*.98),(.165,-HW*1.04),(.190,-HW*.90),(.2015,-HW*.62),(R,-HW*.2),(R,HW*.2),(.2015,HW*.62),(.190,HW*.90),(.165,HW*1.04),(.128,HW*.98),(.112,HW*.80)],(0,0,0),'rubber',32)
lathe([(.114,HW*.84),(.108,HW*.90),(.103,HW*.60),(.088,HW*.30),(.078,HW*.42),(.060,HW*.46),(.050,HW*.30),(.034,HW*.28),(.0001,HW*.28)],(0,0,0),'alloy',28); lathe([(.114,-HW*.84),(.103,-HW*.60),(.085,-HW*.1),(.0001,-HW*.1)],(0,0,0),'alloy',20)
lathe([(.036,HW*.26),(.034,HW*.62),(.018,HW*.70),(.0001,HW*.70)],(0,0,0),'hub',10); [lathe([(.0075,HW*.3),(.0075,HW*.85),(.0001,HW*.88)],(.046*math.cos(a),0,.046*math.sin(a)),'hub',6) for a in np.arange(4)*math.pi/2+.4]
TV=[];TF=[]                                                               # zigzag tread blocks
for k in range(40):
    a=k*math.tau/40
    for j,y in enumerate((-.62,-.2,.2,.62)):
        b=len(TV); da=.05*(1 if j%2 else -1)*.6; r=R*(.9985 if abs(y)<.5 else .985)+.0022; TV+=[(r*math.cos(a+da+u),HW*(y+v),r*math.sin(a+da+u)) for u,v in((-.055,-.15),(.055,-.15),(.055,.15),(-.055,.15))]; TF.append((b,b+3,b+2,b+1))
raw(TV,TF,'rubber',0,ref=(0,0,0))
tot={}
for k,l in PARTS.items():
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in l]; bpy.context.view_layer.objects.active=l[0]; bpy.ops.object.join(); x=bpy.context.object; x.name=x.data.name=k; tot[k]=sum(len(p.vertices)-2 for p in x.data.polygons)
print('tris',tot,'whole keke',tot['body']+tot['bar']+tot['fork']+3*tot['wheel']); b=bpy.data.objects['body']; v=np.array([p.co for p in b.data.vertices]); print('body x %.3f..%.3f  half width %.3f  top %.3f'%(v[:,0].min(),v[:,0].max(),v[:,1].max(),v[:,2].max()))
bpy.data.objects['fork'].location=(AX,0,R); bpy.ops.wm.save_as_mainfile(filepath=OUT+'/car.blend')
