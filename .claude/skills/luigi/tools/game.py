# car.blend -> two game files: full model and a light one for parked cars. Game axes: forward +Z, up +Y, left +X, origin at chassis height.
import bpy,sys,math,os; from mathutils import Matrix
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
    V=[];F=[]
    for o,off in scene:
        b=len(V); V+=[v.co+off for v in o.data.vertices]; clear={k for k,m in enumerate(o.data.materials) if m.name in('glass','lens')}; F+=[[b+i for i in p.vertices] for p in o.data.polygons if p.material_index not in clear]
    bvh=BVHTree.FromPolygons(V,F); rng=np.random.default_rng(1); D=rng.normal(size=(40,3)); D[:,2]=np.abs(D[:,2])*.9-.15; D/=np.linalg.norm(D,axis=1,keepdims=True); D=[Vector(d) for d in D]; total=0
    for o,off in objs:
        me=o.data; cn=[Vector(c.vector) for c in me.corner_normals]; keep={}; flips=[]
        for p in me.polygons:
            keep[p.index]={me.loops[l].vertex_index:cn[l] for l in p.loop_indices}; n=p.normal; c=p.center+off; s=[0,0]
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
def second(o):
    # as its own object, so the main body keeps its hand-set shading, then joined back
    c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c); import bmesh
    ids={k for k,m in enumerate(c.data.materials) if m.name in('dark','lampback')}; bm=bmesh.new(); bm.from_mesh(c.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in ids],context='FACES'); bmesh.ops.reverse_faces(bm,faces=bm.faces[:]); bm.to_mesh(c.data); bm.free()
    if 'custom_normal' in c.data.attributes: c.data.attributes.remove(c.data.attributes['custom_normal'])
    bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.join()
def fix(b,w):
    from mathutils import Vector; at=[Vector((s*.7725,z,FR-lift)) for s in(1,-1) for z in(-1.36,1.36)]
    face_out([(b,Vector())],[(b,Vector())]+[(w,a) for a in at]); face_out([(w,Vector((3,0,0)))],[(w,Vector((3,0,0)))])
    second(b)
FR=.323
def export(fn):
    [bpy.ops.object.select_all(action='DESELECT')]; bpy.ops.export_scene.gltf(filepath=fn,export_format='GLB',export_yup=True,export_apply=True,export_texcoords=False)
    t=sum(sum(len(p.vertices)-2 for p in o.data.polygons)*(4 if o.name=='wheel' else 1) for o in bpy.data.objects); print('GAME',os.path.basename(fn),t,'tris',os.path.getsize(fn)//1024,'KB',sorted({m.name for o in bpy.data.objects for m in o.data.materials}))
load(); fix(*split()); export(f'{out}/{name}.glb')
load(); b,w=split(); fix(b,w)
import bmesh
for o,r in((b,ratio),(w,.42)):
    # weld first, or the simplifier tears panels apart along every shut line; drop what nobody sees across a car park
    drop={i for i,mt in enumerate(o.data.materials) if mt.name in('ink','cloth')} if ratio<.3 else set()
    if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in drop],context='FACES'); bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if not any(o.data.materials[f.material_index].name in('dark','lampback') for f in v.link_faces)],dist=.0012); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    m=o.modifiers.new('d','DECIMATE'); m.ratio=r; bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
export(f'{out}/{name}_parked.glb')
