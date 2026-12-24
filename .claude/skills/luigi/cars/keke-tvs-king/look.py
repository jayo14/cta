# usage: look.py out.png view [samples] [width]   view: a photo name (same camera as the photo) or fr | rl | rr | top | low | seat
import bpy,sys,json,math,os,numpy as np; from mathutils import Matrix,Vector; sys.path.insert(0,'.'); from cam import rot,SIZE
out,v=sys.argv[1:3]; sm=int(sys.argv[3]) if len(sys.argv)>3 else 12; W=int(sys.argv[4]) if len(sys.argv)>4 else 800
bpy.ops.wm.open_mainfile(filepath='out/car.blend'); sc=bpy.context.scene; w=bpy.data.objects['wheel']
for x,y,s in((.995,0,1),(-.995,.575,1),(-.995,-.575,-1)): o=w.copy(); sc.collection.objects.link(o); o.location=(x,y,.205); o.rotation_euler=(0,x*2,0 if s>0 else math.pi)
w.hide_render=True; Y=os.environ.get('PAINT')=='yellow'                       # the photo's own colours, to compare like with like
for n,c in({'paint':(.80,.36,.004),'grey':(.035,.035,.038),'canvas':(.03,.03,.033)} if Y else {}).items(): bpy.data.materials[n].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*c,1)
bpy.ops.mesh.primitive_plane_add(size=80); f=bpy.context.object; m=bpy.data.materials.new('fl'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.30,.30,.30,1); f.data.materials.append(m)
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.75,.82,.95,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.75
bpy.ops.object.light_add(type='SUN',rotation=(math.radians(50),0,math.radians(145 if v not in('rear','rl','rr') else -40))); s=bpy.context.object.data; s.energy=2.2; s.angle=.2
bpy.ops.object.camera_add(); c=bpy.context.object; sc.camera=c; c.data.sensor_width=36
if v in SIZE:
    k=np.array(json.load(open('cams.json'))['cam'][v]); w0,h0=SIZE[v]; R=rot(*k[3:6]); c.matrix_world=Matrix.Translation(k[:3])@Matrix(np.array([R[0],R[1],-R[2]]).T.tolist()).to_4x4(); c.data.sensor_fit='HORIZONTAL'; c.data.lens=k[6]*36/w0; c.data.shift_x=(w0/2-k[7])/w0; c.data.shift_y=(k[8]-h0/2)/w0; H=int(W*h0/w0)
else:
    loc,tgt,ln={'fr':((4.2,-3.0,1.5),(.0,0,.86),55),'rl':((-4.2,3.0,1.5),(-.05,0,.86),55),'rr':((-4.2,-3.0,1.5),(-.05,0,.86),55),'top':((3.2,2.4,3.6),(-.1,0,.95),55),'low':((3.2,1.4,.35),(.6,0,.6),70),'seat':((1.6,2.6,1.35),(-.3,0,.85),60),'nose':((2.8,.9,1.15),(.9,.1,.85),75),'hood':((-3.2,2.2,2.9),(-.75,0,1.45),75),'inside':((-.9,0,1.28),(.6,0,1.05),18),'tail':((-3.4,.9,1.1),(-1.3,0,.8),70)}[v]; c.location=loc; c.data.lens=ln; c.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); H=int(W*.8)
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=sm; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6; sc.cycles.transparent_max_bounces=12; sc.render.threads_mode='FIXED'; sc.render.threads=2
sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.filepath=out; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; bpy.ops.render.render(write_still=True)
