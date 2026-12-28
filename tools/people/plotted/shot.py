"""One studio picture with Blender's Cycles. Arguments: output, front|quarter|half|side|back, tex|clay, width, samples, look (height of the middle of the picture, mm), lens. FACE = folder of the face, HAIR = wrap, or a hairstyle made by hair.py."""
import bpy, sys, math; from common import *; from mathutils import Vector; import parts
out, view, mode = sys.argv[1:4]; T, n = int(sys.argv[4]), int(sys.argv[5]); look = float(sys.argv[6]) if len(sys.argv) > 6 else -30; lens = float(sys.argv[7]) if len(sys.argv) > 7 else 120; HAIR = os.environ.get('HAIR', 'wrap')
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; M = np.load(DIR + 'mesh.npz'); V, F, U = M['V'], M['T'], M['U']; B = np.load(DIR + 'surf.npz'); PITCH = math.degrees(float(solved()['rf'][0]))


def mat(name,c=(.5,.5,.5),r=.55,img=None,bump=None,sss=0,spec=.4,coat=0,alpha=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; k,l=m.node_tree.nodes,m.node_tree.links; b=k['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Specular IOR Level'].default_value=spec; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.04
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(1,.32,.16); b.inputs['Subsurface Scale'].default_value=.03
    if img: t=k.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(img); t.interpolation='Cubic'; l.new(t.outputs[0],b.inputs['Base Color'])
    if bump: t=k.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(bump); t.image.colorspace_settings.name='Non-Color'; p=k.new('ShaderNodeBump'); p.inputs['Strength'].default_value=.35; p.inputs['Distance'].default_value=.004; l.new(t.outputs[0],p.inputs['Height']); l.new(p.outputs[0],b.inputs['Normal'])
    return m


def mesh(name, V, F, m, uv=None, kind='head'):
    V = pose(V, kind, PITCH) / 100; F = np.asarray(F, 'i4').reshape(-1, 3); me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).astype('f4').ravel()); me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype='i4') * 3); me.polygons.foreach_set('loop_total', np.full(len(F), 3, 'i4')); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.materials.append(m)
    if uv is not None: me.uv_layers.new(name='u').data.foreach_set('uv', np.asarray(uv, 'f4')[F.ravel()].ravel())
    me.update(); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


uv = np.stack([(U[:, 0] + np.pi * K) / (2 * np.pi * K), (U[:, 1] + 172) / 271], 1); O = [mesh('head', V, F, mat('skin', (.42, .42, .43), .55) if mode == 'clay' else mat('skin', r=.55, img=DIR + (f'skin_{HAIR}.png' if HAIR != 'wrap' else 'skin.png'), bump=DIR + (f'bump_{HAIR}.png' if HAIR != 'wrap' else 'bump.png'), sss=.12), uv)] + parts.build(mesh, mat, M, B, mode, HAIR)
turn = {'front': 0, 'quarter': math.radians(-27.6), 'side': math.radians(-90), 'back': math.pi, 'half': math.radians(-55)}[view]; e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e); e.location = (0, .76, 0)
for o in O: o.parent = e; o.location = (0, -.76, 0)
e.rotation_euler = (0, 0, turn)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; g=w.node_tree.nodes['Background']; g.inputs[0].default_value=(.62,.64,.66,1); g.inputs[1].default_value=.55
def light(at,size,p,c=(1,1,1),gloss=False): bpy.ops.object.light_add(type='AREA',location=at); o=bpy.context.object; o.data.size=size; o.data.energy=p; o.data.color=c; o.visible_glossy=gloss; o.rotation_euler=(Vector((0,0,-.2))-Vector(at)).to_track_quat('-Z','Y').to_euler()
light((3.5,-10,8),3.2,900,(1,.98,.95),True); light((-9,-8,2),8,330); light((8,7,5),5,420); light((-8,7,5),5,420)
bpy.ops.object.camera_add(location=(0,-14,look/100+.05),rotation=(math.pi/2,0,0)); c=bpy.context.object; sc.camera=c; c.data.lens=lens; c.data.clip_end=200
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=n; sc.cycles.use_denoising=True; sc.cycles.max_bounces=5; sc.render.threads_mode='FIXED'; sc.render.threads=2; sc.render.resolution_x=T; sc.render.resolution_y=int(T*1.12); sc.render.filepath=os.path.abspath(out); sc.view_settings.view_transform='Standard'; bpy.ops.render.render(write_still=True)
