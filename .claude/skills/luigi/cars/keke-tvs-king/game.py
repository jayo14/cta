# out/car.blend -> game file: nodes body, bar (handlebar, placed as in the body), fork (steers) and wheel. Game axes: forward +Z, up +Y, left +X, origin at chassis height. usage: game.py OUT.glb LIFT SHIFT [RATIO]   SHIFT moves the model forward: the game's origin is the centre of mass, behind the middle
import bpy,sys,math,numpy as np; from mathutils import Matrix
out,lift=sys.argv[1],float(sys.argv[2]); ratio=float(sys.argv[4]) if len(sys.argv)>4 else 1; shift=float(sys.argv[3]); bpy.ops.wm.open_mainfile(filepath='out/car.blend'); R=Matrix.Rotation(-math.pi/2,4,'Z'); n=0
for o in[o for o in bpy.data.objects]:
    o.location=(0,0,0); o.data.transform(R@Matrix.Translation((shift,0,-lift)) if o.name in('body','bar') else R)
    if ratio<1:
        import bmesh; q=[m.name for m in o.data.materials]; drop={i for i,m in enumerate(q) if m in('dark','hub','lens','mesh') and o.name=='body'}; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in drop],context='FACES'); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0008); bm.to_mesh(o.data); bm.free()
        if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
        d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    for m in o.data.materials: m.use_backface_culling=True
    n+=sum(len(p.vertices)-2 for p in o.data.polygons)*(3 if o.name=='wheel' else 1)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_apply=True,export_texcoords=True)
import os; print('GAME',out,n,'tris',os.path.getsize(out)//1024,'KB')
