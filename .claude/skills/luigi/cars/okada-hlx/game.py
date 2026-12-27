# out/car.blend -> the bike as it stands in the okada park: everything in one node, on its centre stand. Forward +Z, up +Y, left +X, ground at 0.
# usage: game.py OUT.glb [RATIO]     RATIO < 1: a lighter one for the distance, without what nobody sees from there
import bpy,sys,math,os; from mathutils import Matrix
out=sys.argv[1]; ratio=float(sys.argv[2]) if len(sys.argv)>2 else 1; bpy.ops.wm.open_mainfile(filepath='out/car.blend'); D=bpy.data.objects; w=D['wheel']; O=[D['body'],D['bar'],D['stand']]
for x,z,s,a in((.63,.286,1,.4),(-.63,.292,1.02,1.7)): o=w.copy(); o.data=w.data.copy(); bpy.context.scene.collection.objects.link(o); o.data.transform(Matrix.Translation((x,0,z))@Matrix.Rotation(a,4,'Y')@Matrix.Scale(s,4)); O.append(o)
bpy.data.objects.remove(w)
if ratio<1:
    import bmesh
    for o in O:
        drop={i for i,m in enumerate(o.data.materials) if m.name in('steel','bowl')}; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in drop],context='FACES'); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.002); bm.to_mesh(o.data); bm.free()
        d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in O]; bpy.context.view_layer.objects.active=O[0]; bpy.ops.object.join(); o=bpy.context.object; o.name=o.data.name='okada'; o.data.transform(Matrix.Rotation(-math.pi/2,4,'Z'))
for m in o.data.materials: m.use_backface_culling=True
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_apply=True,export_texcoords=False); print('GAME',out,sum(len(p.vertices)-2 for p in o.data.polygons),'tris',os.path.getsize(out)//1024,'KB')
