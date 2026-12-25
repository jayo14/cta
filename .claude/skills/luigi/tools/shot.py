# usage: shot.py car.blend out.png view [samples] [width]     view: photo:<cam.json>:<W>x<H> | fl | rl | side | front | rear
import bpy,sys,json,math,numpy as np; from mathutils import Matrix,Vector
sys.path.insert(0,'.'); from cam import rot
a=sys.argv[1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); sc=bpy.context.scene; sm=int(a[3]) if len(a)>3 else 24; Wd=int(a[4]) if len(a)>4 else 1100
w=bpy.data.objects['wheel']; CAR=json.load(open('car.json')); AX,TR,WR,HI=(CAR[k] for k in('axle','track','radius','high'))      # high: how much taller than a saloon, to aim the cameras
TR=TR if isinstance(TR,list) else [TR,TR]                              # half track: one number, or [front, rear]
for x,t in((AX,TR[0]),(-AX,TR[1])):
    for s in(1,-1): o=w.copy(); sc.collection.objects.link(o); o.location=(x,s*t,WR); o.rotation_euler=(0,x,0 if s>0 else math.pi)
w.hide_render=True
import os
if os.environ.get('PAINT')=='black':                                  # dents hide on white: judge the shading on gloss black
    q=bpy.data.materials['paint'].node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value=(.012,.012,.014,1); q.inputs['Roughness'].default_value=.3
bpy.ops.mesh.primitive_plane_add(size=60); f=bpy.context.object; m=bpy.data.materials.new('fl'); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(.075,.075,.08,1); p.inputs['Roughness'].default_value=.85; f.data.materials.append(m)
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; nt=wd.node_tree; g=nt.nodes.new('ShaderNodeTexGradient'); g.gradient_type='EASING'; tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,math.radians(90),0); r=nt.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].position=.02; e[0].color=(.16,.17,.15,1); e[1].position=.16; e[1].color=(.80,.87,.97,1); x=e.new(.06); x.color=(.42,.45,.44,1)
nt.links.new(tc.outputs['Generated'],mp.inputs[0]); nt.links.new(mp.outputs[0],g.inputs[0]); nt.links.new(g.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value=.75
bpy.ops.object.light_add(type='SUN',rotation=(math.radians(48),0,math.radians(150))); s=bpy.context.object.data; s.energy=1.6; s.angle=.15
bpy.ops.object.camera_add(); c=bpy.context.object; sc.camera=c; v=a[2]; ar=.62
if v.startswith('photo'):
    _,cj,wh=v.split(':'); W,H=map(int,wh.split('x')); k=np.array(json.load(open(cj))); R=rot(*k[3:6]); c.matrix_world=Matrix.Translation(k[:3])@Matrix(np.array([R[0],R[1],-R[2]]).T.tolist()).to_4x4(); c.data.sensor_width=36; c.data.lens=k[6]*36/W; c.data.shift_x=(W/2-k[7])/W; c.data.shift_y=(k[8]-H/2)/W; ar=H/W
else:
    loc,tgt,ln={'fl':((5.2,3.6,1.5),(.15,0,.62),58),'rl':((-5.4,3.4,1.7),(-.2,0,.62),58),'side':((0,14,1.0),(0,0,.70),95),'front':((11,0,1.1),(0,0,.72),95),'rear':((-11,0,1.2),(0,0,.72),95),'bonnet':((4.6,1.6,1.7),(1.7,.1,.85),95),'boot':((-4.6,1.6,1.7),(-2.0,.1,.95),95),'bootr':((-4.6,-1.6,1.7),(-2.0,-.1,.95),95),'screen':((2.9,1.9,2.0),(.45,.25,1.32),95),'nose':((5.0,.9,.85),(2.2,.15,.72),95),'tail':((-5.0,1.7,1.25),(-2.2,.45,.80),95),'wheel':((AX+1.34,3.4,.75),(AX,.85,WR),95),'mirror':((3.6,3.6,1.55),(.62,.82,1.17),150),'sill':((1.2,6.5,.9),(-.5,.9,.45),95),'flank':((-2.6,6.5,1.7),(-.6,.8,.95),80),'lamp':((3.6,1.7,1.0),(1.9,.45,.65),58),'top':((1.2,.1,14),(0,0,0),90)}[v]
    k=CAR.get('close'); near=v in('bonnet','boot','bootr','screen','nose','tail','lamp') and k
    if near: d=k[0] if loc[0]>0 else k[1]; loc,tgt=(loc[0]+d,loc[1],loc[2]),(tgt[0]+d,tgt[1],tgt[2])
    if v!='wheel': loc,tgt=(loc[0],loc[1],loc[2]+HI),(tgt[0],tgt[1],tgt[2]+HI*.6)
    c.location=loc; c.data.lens=ln; c.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=sm; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6; sc.render.threads_mode='FIXED'; sc.render.threads=2
sc.render.resolution_x=Wd; sc.render.resolution_y=int(Wd*ar); sc.render.filepath=a[1]; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; bpy.ops.render.render(write_still=True)
