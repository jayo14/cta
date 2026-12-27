# usage: look.py out.png view [width]   view: photo (from the side, like the photo) | fr | fl | rl | front | close
import bpy,sys,math; from mathutils import Matrix,Vector
out,v=sys.argv[1:3]; W=int(sys.argv[3]) if len(sys.argv)>3 else 900
bpy.ops.wm.open_mainfile(filepath='out/car.blend'); sc=bpy.context.scene; w=bpy.data.objects['wheel']
for x,z,s in((.63,.286,1),(-.63,.292,1.02)): o=w.copy(); sc.collection.objects.link(o); o.location=(x,0,z); o.scale=(s,1.05 if s>1 else 1,s); o.rotation_euler=(0,x*3,0)
w.hide_render=True; bpy.ops.mesh.primitive_plane_add(size=80); f=bpy.context.object; m=bpy.data.materials.new('fl'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.42,.42,.44,1); f.data.materials.append(m)
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.80,.84,.92,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.9
bpy.ops.object.light_add(type='SUN',rotation=(math.radians(48),0,math.radians(-35 if v in('photo','fr') else 145))); s=bpy.context.object.data; s.energy=2.4; s.angle=.3
loc,tgt,ln={'photo':((.35,-6,.85),(0,0,.58),95),'fr':((3.0,-2.6,1.25),(.05,0,.58),62),'fl':((3.0,2.6,1.25),(.05,0,.58),62),'rl':((-3.0,2.6,1.35),(0,0,.58),62),'front':((5,0,1.0),(0,0,.62),88),'close':((1.5,-1.9,.95),(.0,0,.55),62)}[v]
bpy.ops.object.camera_add(location=loc); c=bpy.context.object; sc.camera=c; c.data.lens=ln; c.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=14; sc.cycles.use_denoising=True; sc.cycles.max_bounces=5; sc.render.threads_mode='FIXED'; sc.render.threads=2; sc.render.resolution_x=W; sc.render.resolution_y=int(W*.72); sc.render.filepath=out; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; bpy.ops.render.render(write_still=True)
