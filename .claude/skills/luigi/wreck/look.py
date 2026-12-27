"""Pictures of the wreck: python look.py OUT_DIR NAME:AZIMUTH:HEIGHT:DISTANCE …"""
import sys, math, bpy
from mathutils import Vector
OUT, views = sys.argv[1], sys.argv[2:]; bpy.ops.wm.open_mainfile(filepath=f'{OUT}/wreck.blend'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 20; s.cycles.use_denoising = True
s.render.resolution_x, s.render.resolution_y = 900, 560; s.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7; s.world = w
L = bpy.data.lights.new('sun', 'SUN'); L.energy = 3.6; L.angle = .02; l = bpy.data.objects.new('sun', L); l.rotation_euler = (math.radians(48), 0, math.radians(35)); s.collection.objects.link(l)
bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.context.object; m = bpy.data.materials.new('g'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.16, .14, .12, 1); g.data.materials.append(m)
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.data.lens = 42; s.collection.objects.link(c); s.camera = c
for v in views:
    n, a, h, d = v.split(':'); a = math.radians(float(a)); p = Vector((math.sin(a) * float(d), -math.cos(a) * float(d), float(h))); c.location = p; c.rotation_euler = (Vector((0, 0, .55)) - p).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{OUT}/{n}.png'; bpy.ops.render.render(write_still=True)
