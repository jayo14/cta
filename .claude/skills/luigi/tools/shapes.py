# Shapes for props and small vehicles that are put together from parts (taken out of the keke's build script). Axes: forward +x, left +y, up +z, metres.
# Set MAT (name -> colour, roughness, metalness) before building; `node(name)` says which part of the file the next shapes belong to.
import bpy,sys,math,numpy as np; from mathutils import Vector; from mathutils.geometry import delaunay_2d_cdt
from scipy.interpolate import PchipInterpolator as PC; from shapely.geometry import Polygon,LineString,box; from shapely import contains_xy
bpy.ops.wm.read_factory_settings(use_empty=True); MAT={}
def material(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    c,r,m=MAT[n]; k=bpy.data.materials.new(n); k.use_nodes=True; p=k.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=r; p.inputs['Metallic'].default_value=m
    if n=='paint': p.inputs['Coat Weight'].default_value=.8; p.inputs['Coat Roughness'].default_value=.08
    if n in('glass','clear','lens'): p.inputs['Alpha'].default_value=dict(glass=.22,clear=.35,lens=.2)[n]; k.surface_render_method='BLENDED'
    return k
PARTS={}; NODE='body'; MIR=False
def node(n):
    global NODE; NODE=n; PARTS.setdefault(n,[])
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
    PARTS.setdefault(NODE,[]).append(o)
    if MIR:
        c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c); c.data.transform(((1,0,0,0),(0,-1,0,0),(0,0,1,0),(0,0,0,1))); c.data.flip_normals(); PARTS.setdefault(NODE,[]).append(c)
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
def finish(out,note=''):
    """Join every part, count the triangles, save."""
    tot={}
    for k,l in PARTS.items():
        bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in l]; bpy.context.view_layer.objects.active=l[0]; bpy.ops.object.join(); x=bpy.context.object; x.name=x.data.name=k; tot[k]=sum(len(p.vertices)-2 for p in x.data.polygons)
    print('tris',tot,note)
    for k in tot: v=np.array([p.co for p in bpy.data.objects[k].data.vertices]); print(f'{k}: x {v[:,0].min():.3f}..{v[:,0].max():.3f}  y {v[:,1].min():.3f}..{v[:,1].max():.3f}  z {v[:,2].min():.3f}..{v[:,2].max():.3f}')
    bpy.ops.wm.save_as_mainfile(filepath=out+'/car.blend')
