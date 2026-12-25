# car.blend -> three game files: full, a light one for parked cars, and a tiny one for cars far away. The game letters the plates. Game axes: forward +Z, up +Y, left +X, origin at chassis height.
import bpy,sys,math,os,json,numpy as np; from mathutils import Matrix
CAR=json.load(open('car.json')); AX,TR,FR=CAR['axle'],CAR['track'],CAR['radius']; TR=TR if isinstance(TR,list) else [TR,TR]      # half wheelbase, half track (front, rear), tyre radius
blend,out,name,lift,ratio=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]),float(sys.argv[5])
def load():
    bpy.ops.wm.open_mainfile(filepath=blend)
    for o in[o for o in bpy.data.objects if o.type!='MESH']: bpy.data.objects.remove(o)
def split():
    """One object per material, named after it; the wheel is kept apart at its own origin."""
    wheel=bpy.data.objects['wheel']; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith('wheel.')]
    R=Matrix.Rotation(-math.pi/2,4,'Z'); body=[o for o in bpy.data.objects if o is not wheel]
    for o in body+[wheel]:
        o.data=o.data.copy(); m=o.matrix_world.copy() if o is not wheel else Matrix(); o.data.transform((R@Matrix.Translation((0,0,-lift)) if o is not wheel else R)@m); o.matrix_world=Matrix()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in body]; bpy.context.view_layer.objects.active=body[0]; bpy.ops.object.join(); b=bpy.context.object; b.name='body'; return b,wheel
def face_out(objs,scene):
    """Turn every face to the side that sees daylight, so the game can draw one side only. scene: all objects as they stand on the car."""
    import numpy as np; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    V=[];F=[]                                                                # glass lets light through; chrome bits are too small to tell which way the panel under them faces
    for o,off in scene:
        b=len(V); V+=[v.co+off for v in o.data.vertices]; clear={k for k,m in enumerate(o.data.materials) if m.name in('glass','lens','chrome')}; F+=[[b+i for i in p.vertices] for p in o.data.polygons if p.material_index not in clear]
    bvh=BVHTree.FromPolygons(V,F); rng=np.random.default_rng(1); D=rng.normal(size=(40,3)); D[:,2]=np.abs(D[:,2])*.9-.15; D/=np.linalg.norm(D,axis=1,keepdims=True); D=[Vector(d) for d in D]; total=0
    for o,off in objs:
        me=o.data; cn=[Vector(c.vector) for c in me.corner_normals]; keep={}; flips=[]; sure=me.attributes.get('sure'); sure=[d.value for d in sure.data] if sure else None      # 'sure': faces the builder already turned the right way
        for p in me.polygons:
            keep[p.index]={me.loops[l].vertex_index:cn[l] for l in p.loop_indices}; n=p.normal; c=p.center+off; s=[0,0]
            if sure and sure[p.index]: continue
            for d in D:
                k=n.dot(d)
                if abs(k)<.08: continue
                q=0 if k>0 else 1
                if bvh.ray_cast(c+n*(.0008 if k>0 else -.0008),d,6.)[0] is None: s[q]+=1
            if s[1]>s[0]: flips.append(p.index)
        for i in flips: me.polygons[i].flip()
        me.update(); out=[None]*len(me.loops)
        for p in me.polygons:
            for l in p.loop_indices: q=keep[p.index][me.loops[l].vertex_index]; out[l]=-q if q.dot(p.normal)<0 else q
        me.normals_split_custom_set(out); total+=len(flips); print('GAME turned round',o.name,len(flips),'of',len(me.polygons),{m.name:sum(1 for i in flips if me.polygons[i].material_index==k) for k,m in enumerate(me.materials) if any(me.polygons[i].material_index==k for i in flips)})
        for m in me.materials: m.use_backface_culling=m.name not in('glass','lens')
def second(o,names):
    # as its own object, so the main body keeps its hand-set shading, then joined back
    c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c); import bmesh
    ids={k for k,m in enumerate(c.data.materials) if m.name in names}; bm=bmesh.new(); bm.from_mesh(c.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in ids],context='FACES'); bmesh.ops.reverse_faces(bm,faces=bm.faces[:]); bm.to_mesh(c.data); bm.free()
    if 'custom_normal' in c.data.attributes: c.data.attributes.remove(c.data.attributes['custom_normal'])
    bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.join()
def fix(b,w):
    from mathutils import Vector; at=[Vector((s*t,z,FR-lift)) for s in(1,-1) for z,t in((-AX,TR[1]),(AX,TR[0]))]
    face_out([(b,Vector())],[(b,Vector())]+[(w,a) for a in at]); face_out([(w,Vector((3,0,0)))],[(w,Vector((3,0,0)))])
    second(b,('dark','lampback','bowl'))        # seen from both sides: wells, lamp housings, lamp dishes
def export(fn):
    [bpy.ops.object.select_all(action='DESELECT')]; bpy.ops.export_scene.gltf(filepath=fn,export_format='GLB',export_yup=True,export_apply=True,export_texcoords=False)
    t=sum(sum(len(p.vertices)-2 for p in o.data.polygons)*(4 if o.name=='wheel' else 1) for o in bpy.data.objects); print('GAME',os.path.basename(fn),t,'tris',os.path.getsize(fn)//1024,'KB',sorted({m.name for o in bpy.data.objects for m in o.data.materials}))
def strip(o,names):
    import bmesh; ids={k for k,m in enumerate(o.data.materials) if m.name in names}; keep=[k for k in range(len(o.data.materials)) if k not in ids]
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in ids],context='FACES'); bm.to_mesh(o.data); bm.free()
load0=load
def load(): load0(); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if [m.name for m in o.data.materials]==['ink']]
load(); b,w=split(); strip(b,('ink',)); fix(b,w); export(f'{out}/{name}.glb')
import bmesh
def simplify(o,r,drop,weld=.0012,angle=38,repaint={}):
    # weld first, or the simplifier tears panels apart along every shut line; drop what nobody sees across a car park
    strip(o,drop)
    if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
    nm=[m.name for m in o.data.materials]
    for p in o.data.polygons:
        if nm[p.material_index] in repaint: p.material_index=nm.index(repaint[nm[p.material_index]])
    lin={k for k,n in enumerate(nm) if n in('dark','lampback')}
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if not any(f.material_index in lin for f in v.link_faces)],dist=weld); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    m=o.modifiers.new('d','DECIMATE'); m.ratio=r if r<1 else min(1,r/len(o.data.polygons)); bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
load(); b,w=split(); fix(b,w); simplify(b,ratio,('ink','cloth')); simplify(w,.42,()); export(f'{out}/{name}_parked.glb')
# far away: a shell in four colours on drum wheels
load(); b,w=split(); q=np.load(f'{out}/shell.npz'); names=sorted(set(q['M'].tolist())); K=len(q['V'])
P=np.r_[q['V'],q['V']*[1,-1,1]]; Nn=np.r_[q['N'],q['N']*[1,-1,1]]; T=[tuple(map(int,t)) for t in q['F']]; T+=[tuple(K+i for i in t[::-1]) for t in T]
turn=lambda A,z:np.c_[A[:,1],-A[:,0],A[:,2]-z]; me=bpy.data.meshes.new('body'); me.from_pydata(turn(P,lift).tolist(),[],T); old=b.data.materials
for n in names: me.materials.append(old[n])
me.polygons.foreach_set('material_index',[names.index(m) for m in q['M']]*2); me.polygons.foreach_set('use_smooth',[True]*len(T)); me.normals_split_custom_set_from_vertices(turn(Nn,0).tolist()); b.data=me
names=[m.name for m in w.data.materials]; al,ru=names.index('alloy'),names.index('rubber'); bm=bmesh.new(); n=10; X=.1            # wheels: ten-sided drums with a pale disc
ring=lambda x,r:[bm.verts.new((x,r*math.cos(i*math.tau/n),r*math.sin(i*math.tau/n))) for i in range(n)]; A,B,H=ring(X,FR),ring(-X,FR),ring(X+.004,FR*.62)
for i in range(n): j=(i+1)%n; bm.faces.new((A[i],B[i],B[j],A[j])).material_index=ru; bm.faces.new((A[i],A[j],H[j],H[i])).material_index=ru
bm.faces.new(H).material_index=al; bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(w.data); bm.free(); export(f'{out}/{name}_far.glb')
