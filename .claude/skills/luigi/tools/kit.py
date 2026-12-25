# Shared bench tools: materials and simple solids (boxes, lathes, tubes), joined into named parts.
import bpy,math,numpy as np; from mathutils import Vector
MAT={}
def material(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    c,r,m=MAT[n]; k=bpy.data.materials.new(n); k.use_nodes=True; p=k.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=r; p.inputs['Metallic'].default_value=m
    if n=='paint': p.inputs['Coat Weight'].default_value=1; p.inputs['Coat Roughness'].default_value=.05
    if n in('glass','lens'): p.inputs['Alpha'].default_value=.62 if n=='glass' else .16; k.surface_render_method='BLENDED'
    return k
class Kit:
    def __init__(s): s.o=[]
    def add(s,o,m,smooth=True):
        o.data.materials.clear(); o.data.materials.append(material(m))
        if smooth: bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.shade_smooth_by_angle(angle=.6)
        s.o.append(o); return o
    def box(s,size,at,m,bev=0,rot=(0,0,0),seg=2):
        bpy.ops.mesh.primitive_cube_add(size=1,location=at,rotation=rot); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False)
        if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=seg; bpy.ops.object.modifier_apply(modifier='b')
        return s.add(o,m)
    def raw(s,P,F,m,smooth=True): me=bpy.data.meshes.new('r'); me.from_pydata([tuple(p) for p in P],[],[tuple(int(i) for i in f) for f in F]); me.update(); o=bpy.data.objects.new('r',me); bpy.context.scene.collection.objects.link(o); return s.add(o,m,smooth)
    def lathe(s,prof,at,m,n=36,axis=(0,1,0)):                              # prof: (radius, distance along axis)
        P=[(r*math.cos(a),y,r*math.sin(a)) for r,y in prof for a in np.linspace(0,math.tau,n,endpoint=False)]; k=len(prof); q=Vector((0,1,0)).rotation_difference(Vector(axis).normalized()); P=[q@Vector(p)+Vector(at) for p in P]
        return s.raw(P,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)],m)
    def tube(s,path,ry,rz,m,n=10):                                         # an oval bar along a path; ry, rz: half width and half height at each point
        path=np.array(path,float); t=np.gradient(path,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); up=np.array([0,0,1.]) if abs(t[len(t)//2][2])<.9 else np.array([1.,0,0]); si=np.cross(up,t); si/=np.linalg.norm(si,axis=1,keepdims=True); u=np.cross(t,si); a=np.linspace(0,math.tau,n,endpoint=False); k=len(path); ry=np.broadcast_to(ry,k); rz=np.broadcast_to(rz,k)
        V=[path[i]+si[i]*ry[i]*math.cos(w)+u[i]*rz[i]*math.sin(w) for i in range(k) for w in a]; return s.raw(V,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)]+[tuple(range(n))[::-1],tuple((k-1)*n+j for j in range(n))],m)
    def join(s,name,mirror=False):
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in s.o]; bpy.context.view_layer.objects.active=s.o[0]; bpy.ops.object.join(); o=bpy.context.object; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        if mirror: q=o.modifiers.new('m','MIRROR'); q.use_axis=(False,True,False); q.use_mirror_merge=False; bpy.ops.object.modifier_apply(modifier='m')
        o.name=o.data.name=name; return o
