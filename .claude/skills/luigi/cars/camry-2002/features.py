# Everything specific to this car: panels traced from the photo (pixels), colours, and the bolt-on parts.
import bpy, math, numpy as np
from shapely.geometry import Polygon, LineString, box, Point
from shapely.ops import unary_union
from shapely import affinity
LEFT_OPEN=None
def under_glass(b): return Polygon(np.r_[b['_b'](np.linspace(0,b['GN'],120))]).buffer(-.012) if '_b' in b else Polygon()
ARCH_PX={1.36:[(803,1000),(822,890),(850,805),(905,730),(960,695),(1040,678),(1120,705),(1170,770),(1193,850),(1192,930)],-1.36:[(1955,785),(1975,690),(2015,600),(2070,552),(2115,543),(2160,565),(2185,630),(2184,710)]}
def arches(b):
    """Wheel openings: a rounded arch fitted to the traced edge. Returns (outline to cut, fitted numbers, wheel x)."""
    from scipy.optimize import least_squares; out=[]
    for cx,px in ARCH_PX.items():
        q=np.array([b['C_low'](p) for p in px]); x=b['plan'](q[:,0])[:,0]; z=q[:,1]; m=z>.40
        r=least_squares(lambda v:np.r_[((np.abs((x[m]-v[0])/v[1])**2.2+np.abs((np.maximum(z[m],.33)-.33)/v[2])**2.2)**(1/2.2)-1)*.4,(v[0]-cx)*.25,(v[1]-.39)*.2],[cx,.39,.40]).x; off=r[0]-cx; r[0]=cx; r[1]=np.clip(r[1],.355,.40)     # known wheelbase outranks the photo
        print('arch',cx,'photo says %+.0f mm off centre, half-width %.3f top %.3f'%(off*1000,r[1],r[2]+.33)); out.append((Polygon(np.c_[(lambda X,Z:(b['s_of_x'](X),Z))(*curve(r,0))]).buffer(0),r,cx))
    return out
def curve(r,drop=.33,n=44):
    a=np.linspace(0,math.pi,n); c,s_=np.cos(a),np.sin(a); X=r[0]+r[1]*np.sign(c)*np.abs(c)**(2/2.2); Z=.33+r[2]*np.abs(s_)**(2/2.2)
    return (np.r_[r[0]+r[1],X,r[0]-r[1]],np.r_[-.1,Z,-.1]) if drop==0 else (X,Z)
def regions(R,b):
    low,gls,dck,poly,line,Cl,Cg,Cd,LEN,KG,KT,GN=(b[k] for k in('R','R','R','poly','line','C_low','C_gls','C_dck','LEN','KG','KT','GN')); low,gls,dck=R['low'],R['gls'],R['dck']
    sx=b['s_of_x']
    # ---- lower body
    low.append(('trim',box(0,.0,LEN,.262),0))                                                     # black under-edge
    G=.0032
    for px in ([(1230,500),(1222,535),(1228,650),(1240,860),(1250,897),(1290,888),(1480,848),(1700,801)],[(1692,420),(1705,500),(1707,630),(1702,750),(1700,801)],
               [(2062,362),(2084,400),(2086,440),(2060,505),(2010,592),(1965,680),(1935,725),(1900,750),(1850,766),(1700,801)],
               [(690,720),(712,742),(740,752),(800,747),(905,736)]): low.append(('seam',line(Cl,px,G),0))
    cap=poly(Cl,[(2142,420),(2150,414),(2180,411),(2190,420),(2195,480),(2190,490),(2160,493),(2150,485)],3); low.append(('seam',cap.buffer(.002).difference(cap.buffer(-.0025)),0))
    low.append(('paint',poly(Cl,[(1252,728),(1300,710),(1500,667),(1705,627),(1980,577),(1983,585),(1970,597),(1705,650),(1500,692),(1260,735)],3).buffer(.004),-.011))  # side moulding
    # rear bumper / boot / lamps, in (s along the outline, height)
    yb=lambda y:float(np.interp(y,b['plan'](np.linspace(0,1.3,200))[:,1],np.linspace(0,1.3,200)))
    z0=.715; low.append(('seam',Polygon([(0,z0),(sx(-1.70),z0+.016),(sx(-1.70),z0+.0225),(0,z0+.0065)]),.004))
    tl=Polygon(b['smoothpoly']([(yb(.47),.955),(yb(.50),.80),(yb(.56),.748),(yb(.66),.742),(sx(-2.18),.762),(sx(-2.07),.83),(sx(-2.0),.965),(sx(-2.03),.985),(yb(.64),.985),(yb(.52),.978)],4)).buffer(0)
    # lamp: dark gasket, deep red lens, and inside it two lit red cells above and below a clear reverse strip
    low.append(('seam',tl.buffer(.007),.005)); low.append(('tailin',tl,.002)); ti=tl.buffer(-.013).buffer(-.008).buffer(.008); u0,u1=yb(.60),sx(-2.3)
    low.append(('tail',ti.intersection(box(0,.884,9,2)),.009)); low.append(('tail',ti.intersection(box(0,0,9,.812)),.009)); low.append(('tail',ti.intersection(box(yb(.655),.826,9,.870)),.009))
    low.append(('tail2',ti.intersection(box(0,.826,yb(.645),.870)),.009))
    low.append(('paint',box(-1,.755,yb(.33),.90),.022)); low.append(('chrome',box(-1,.902,yb(.38),.925),-.012))      # plate recess, garnish
    low.append(('trim',Polygon([(-1,0),(-1,.395),(sx(-2.3),.39),(sx(-1.95),.33),(sx(-1.95),0)]),0)); low.append(('tail',box(yb(.50),.505,yb(.66),.53),.003))
    # nose: grille, lamps, intakes
    g=[Cl(p) for p in [(270,641),(350,657),(415,670),(395,687),(350,725),(325,737),(262,732)]]; g=[np.array([LEN+.02,g[0][1]+.003])]+g+[np.array([LEN+.02,g[-1][1]-.004])]
    gr=Polygon(b['smoothpoly'](g,4)).buffer(0); b['GRILLE']=gr
    low.append(('chrome',gr.buffer(.0035),-.003)); low.append(('trim',gr,.03))
    lamp=poly(Cl,[(361,742),(405,707),(460,680),(520,657),(590,640),(670,630),(755,626),(787,631),(791,642),(770,665),(735,690),(690,721),(650,735),(600,747),(505,752),(400,750)],4)
    b['LAMP']=lamp; low.append(('seam',lamp.buffer(.006),.004)); low.append(('lampback',lamp,.078))
    up=[Cl(p) for p in [(300,890),(350,898),(370,905),(362,916),(300,908)]]; lo=[Cl(p) for p in [(250,913),(300,924),(350,930),(357,940),(345,951),(300,946),(250,934)]]
    zu=(up[0][1],up[-1][1]); zl=(lo[0][1],lo[-1][1]); E=LEN+.02
    low.append(('trim',Polygon(b['smoothpoly']([(E,zu[0])]+up+[(E,zu[1])],3)).buffer(0),.045)); low.append(('trim',Polygon(b['smoothpoly']([(E,zl[0])]+lo+[(E,zl[1])],3)).buffer(0),.045))
    fog=poly(Cl,[(395,968),(430,938),(470,922),(530,922),(605,923),(623,932),(618,947),(595,964),(560,975),(500,980),(440,977)],3)
    low.append(('paint',fog,.012)); 
    for q in ([(452,942),(530,940),(612,936)],[(420,962),(520,960),(600,953)]): low.append(('paint',line(Cl,q,.007),.007))
    # ---- glasshouse
    H=lambda px,n=3:poly(Cg,px,n)
    fr=H([(1234,492),(1300,398),(1380,302),(1420,262),(1455,234),(1500,207),(1560,189),(1630,179),(1700,174),(1760,176),(1810,183),(1850,199),(1900,227),(1960,272),(2010,317),(2052,358),(1900,384),(1690,418),(1440,460)])
    gls.append(('trim',fr,.006))
    fw=H([(1322,402),(1360,346),(1400,300),(1425,270),(1455,243),(1500,218),(1550,203),(1616,195),(1630,250),(1642,320),(1650,411),(1550,428),(1440,448),(1330,470)])
    rw=H([(1660,191),(1700,189),(1760,189),(1800,197),(1850,219),(1906,252),(1922,300),(1938,369),(1830,385),(1713,405),(1705,350),(1690,290),(1675,235)]); qw=H([(1927,264),(1960,291),(2000,326),(2026,356),(1990,363),(1946,369),(1937,320)])
    for w in (fw,rw,qw): gls.append(('glass',w,.010))
    ws=[Cg(p) for p in [(1205,440),(1250,375),(1330,285),(1395,219)]]; gm=[min(max(p[0],0),GN*KG) for p in ws]; e=GN*KG+.02
    tc=b['smoothpoly']([(gm[2],ws[2][1]),(gm[3]+.02,.80*KT),(8.12*KG,.895*KT),(8.55*KG,.955*KT),(9.15*KG,.982*KT),(9.9*KG,.985*KT)],5,False)  # rounded top corner: the edge turns down the pillar before the header sweeps back
    scr=Polygon([(gm[0],.03*KT),(gm[1],ws[1][1]),*map(tuple,tc),(e,.985*KT),(e,.03*KT)]).buffer(-.004).buffer(.004)
    gls.append(('trim',box(gm[0]-.01,-.01,e,.05*KT),.004)); gls.append(('trim',scr.buffer(.009),.004)); gls.append(('glass',scr.difference(box(0,-1,e,.09*KT)),.006))
    rs=Polygon(b['smoothpoly']([(-.4,.10*KT),(2.2*KG,.10*KT),(2.62*KG,.16*KT),(2.75*KG,.5*KT),(2.68*KG,.88*KT),(2.3*KG,.955*KT),(-.4,.965*KT)],4)).buffer(0)
    gls.append(('trim',rs,.005)); gls.append(('glass',rs.buffer(-.022),.008))
    # ---- bonnet, cowl, boot
    cw=[Cd(p) for p in [(960,457),(1050,470),(1095,473),(1150,462)]]; dck.append(('trim',Polygon([(cw[0][0]+.075,-1)]+[(cw[0][0]+.055,0),(cw[0][0]+.03,.3)]+[tuple(c) for c in cw]+[(.95,.72),(.95,-1)]).buffer(0),.012))
    YE=b['YE']; X=np.linspace(1.02,2.0,24); dck.append(('seam',LineString([(x,YE(x)-.012-.02*max(0,(1.2-x)/.2)) for x in X]).buffer(G),0))
    dck.append(('seam',LineString([(-1.70,YE(-1.70)-.075),(-1.9,YE(-1.9)-.075),(-2.12,YE(-2.12)-.06),(-2.23,YE(-2.23)-.07)]).buffer(G),0)); dck.append(('seam',LineString([(-1.70,YE(-1.7)-.075),(-1.80,.45),(-1.83,0),(-1.83,-1)]).buffer(G),0))
MAT=dict(paint=((.66,.66,.64),.30,0),seam=((.012,.012,.013),.8,0),trim=((.018,.018,.02),.62,0),chrome=((.78,.79,.80),.16,1),glass=((.035,.05,.05),.04,0),tail=((.42,.008,.012),.12,0),tail2=((.80,.80,.78),.18,0),tailin=((.13,.004,.006),.10,0),slat=((.045,.046,.050),.42,0),lampback=((.55,.56,.58),.22,.9),
  bowl=((.82,.83,.85),.12,1),amber=((.85,.23,.02),.2,0),lens=((.9,.93,.95),.03,0),rubber=((.072,.071,.070),.95,0),alloy=((.50,.51,.53),.46,.55),dark=((.006,.006,.007),.9,0),cloth=((.050,.049,.047),.95,0),plate=((.85,.85,.82),.4,0),ink=((.02,.06,.28),.5,0))
def material(n):
    if n in bpy.data.materials: return bpy.data.materials[n]
    c,r,m=MAT[n]; k=bpy.data.materials.new(n); k.use_nodes=True; p=k.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=r; p.inputs['Metallic'].default_value=m
    if n=='paint': p.inputs['Coat Weight'].default_value=1; p.inputs['Coat Roughness'].default_value=.05
    if n in('glass','lens'): p.inputs['Alpha'].default_value=.62 if n=='glass' else .16; k.surface_render_method='BLENDED'
    return k
class Kit:
    def __init__(s): s.o=[]
    def add(s,o,m,smooth=True):
        o.data.materials.clear(); o.data.materials.append(material(m)); 
        if smooth: 
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.shade_smooth_by_angle(angle=.6)
        s.o.append(o); return o
    def box(s,size,at,m,bev=0,rot=(0,0,0),seg=2):
        bpy.ops.mesh.primitive_cube_add(size=1,location=at,rotation=rot); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False)
        if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=seg; bpy.ops.object.modifier_apply(modifier='b')
        return s.add(o,m)
    def lathe(s,prof,at,m,n=36,axis='Y'):
        P=[(r*math.cos(a),y,r*math.sin(a)) for r,y in prof for a in np.linspace(0,math.tau,n,endpoint=False)]; k=len(prof)
        F=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)]; me=bpy.data.meshes.new('l'); me.from_pydata(P,[],F); me.update(); o=bpy.data.objects.new('l',me); bpy.context.scene.collection.objects.link(o); o.location=at; return s.add(o,m)
    def raw(s,P,F,m): me=bpy.data.meshes.new('r'); me.from_pydata([tuple(p) for p in P],[],F); me.update(); o=bpy.data.objects.new('r',me); bpy.context.scene.collection.objects.link(o); return s.add(o,m)
    def join(s,name,mirror=False):
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in s.o]; bpy.context.view_layer.objects.active=s.o[0]; bpy.ops.object.join(); o=bpy.context.object; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        if mirror: q=o.modifiers.new('m','MIRROR'); q.use_axis=(False,True,False); q.use_mirror_merge=False; bpy.ops.object.modifier_apply(modifier='m')
        o.name=o.data.name=name; return o
def parts(b):
    f,plan,LEN=b['f_low'],b['plan'],b['LEN']; nl=lambda U:b['nrm'](f,U,b['o_side']); P1=lambda s,z:f(np.array([[s,z]]))[0]; N1=lambda s,z:nl(np.array([[s,z]]))[0]; sx=b['s_of_x']
    def patch(kit,poly,m,h,off,zfun=None):                            # a skin following the body over a traced outline
        from mathutils.geometry import delaunay_2d_cdt; from mathutils import Vector; from shapely import contains_xy
        c=np.array(poly.exterior.segmentize(h).coords)[:-1]; u0,v0,u1,v1=poly.bounds; G=np.stack(np.meshgrid(np.arange(u0,u1,h),np.arange(v0,v1,h)),-1).reshape(-1,2); G=G[contains_xy(poly.buffer(-h*.4),G[:,0],G[:,1])]; n=len(c)
        r=delaunay_2d_cdt([Vector(p) for p in np.r_[c,G]],[(i,(i+1)%n) for i in range(n)],[],1,1e-6); U=np.array([tuple(v) for v in r[0]]); Q=f(U); W=nl(U); F=[tuple(t) for t in r[2]]
        a=[np.dot(np.cross(Q[t[1]]-Q[t[0]],Q[t[2]]-Q[t[0]]),W[t[0]]) for t in F]; F=[t if k>0 else t[::-1] for t,k in zip(F,a)]; return kit.raw(Q+W*off,F,m)
    Cl=b['C_low']
    # ---- headlamp: clear cover, bowls, amber wedge
    k=Kit(); patch(k,b['LAMP'],'lens',.05,.001); k.join('lens',True)
    k=Kit()
    for px,r in(((552,702),.078),((474,712),.052),((640,690),.045)):
        s,z=Cl(px); p=P1(s,z)-N1(s,z)*.052; n=np.array([.86,.5,.02]); n/=np.linalg.norm(n); prof=[(r,.045),(r*.93,.02),(r*.75,.006),(r*.45,0),(.0001,-.002)]; o=k.lathe(prof,(0,0,0),'bowl',22)
        import mathutils; o.matrix_world=mathutils.Matrix.Translation(p)@mathutils.Vector((0,1,0)).rotation_difference(mathutils.Vector(n)).to_matrix().to_4x4()
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r*.3,segments=12,ring_count=8,location=tuple(p+n*.022)); k.add(bpy.context.object,'lens' if 0 else 'bowl')
    k.join('headlight',True)
    k=Kit(); am=b['poly'](Cl,[(750,653),(720,657),(690,663),(682,680),(675,706),(690,710),(715,697),(740,676)],3); patch(k,am,'amber',.05,-.010); k.join('indicator',True)
    # ---- grille slats
    k=Kit(); g=b['GRILLE']
    for t in(.12,.29,.46,.63,.80):
        L=[]
        for s in np.linspace(g.bounds[0]+.01,LEN,16):
            q=g.intersection(LineString([(s,0),(s,2)])); 
            if q.is_empty: continue
            z0,z1=q.bounds[1],q.bounds[3]; L.append((s,z0+(z1-z0)*t))
        U=np.array(L); Q=f(U)-nl(U)*.010; W=nl(U); a=Q+[0,0,.0050]; c=Q-[0,0,.0050]; n=len(U); k.raw(np.r_[a,c,a-W*.02,c-W*.02],[(i,i+1,n+i+1,n+i) for i in range(n-1)]+[(2*n+i,2*n+i+1,i+1,i) for i in range(n-1)]+[(n+i,n+i+1,3*n+i+1,3*n+i) for i in range(n-1)],'slat')
    k.join('slats',True)
    # ---- mirrors, handles, exhaust, wheel wells, floor
    k=Kit(); import mathutils
    o=k.box((.115,.20,.135),(.835,.945,1.085),'paint',.045,(0,0,math.radians(-14)),4); k.box((.006,.165,.105),(.774,.935,1.085),'chrome',.002,(0,0,math.radians(-14))); k.box((.06,.12,.03),(.85,.845,1.045),'trim',.012)
    for x0,x1,z in((.155,-.045,.900),(-.845,-1.035,.945)):
        xm=(x0+x1)/2; s=sx(xm); p=P1(s,z); k.box((.19,.026,.026),(xm,p[1]+.020,z+.004),'paint',.0115,(0,math.radians(3),0),3)
    k.join('trimparts',True)
    k=Kit()
    for _,r,cx in b['ARCH']:
        X,Z=curve(r,.33,22); X=np.r_[X[0],X,X[-1]]; Z=np.r_[b['ZBOT'](X[0])+.002,Z,b['ZBOT'](X[-1])+.002]; n=len(X); y0=f(np.c_[sx(X),Z])[:,1]
        Q=np.r_[np.c_[X,y0,Z],np.c_[r[0]+(X-r[0])*.985,y0-.022,.33+(Z-.33)*.985],np.c_[r[0]+(X-r[0])*1.03,0*X+.50,.33+(Z-.33)*1.03]]
        k.raw(Q[:2*n],[(i,i+1,n+i+1,n+i) for i in range(n-1)],'paint'); k.raw(Q[n:],[(i,i+1,n+i+1,n+i) for i in range(n-1)]+[tuple(range(n,2*n))],'dark')
    S=np.linspace(0,LEN,70); E=f(np.c_[S,b['ZBOT'](plan(S)[:,0])]); fl=[(p[0],max(p[1]-.02,0),p[2]+.012) for p in E]; hole=lambda x:any(abs(x-c)<.40 for c in(1.36,-1.36)); fl=[(x,min(y,.50) if hole(x) else y,z) for x,y,z in fl]; k.raw(fl+[(p[0],0,p[2]) for p in fl],[(i,i+1,70+i+1,70+i) for i in range(69)],'dark')
    # ---- cabin
    for x in(.12,-.78): 
        k.box((.50,.50,.16),(x+.12,.36,.52),'cloth',.05); k.box((.13,.48,.60),(x-.16,.36,.83),'cloth',.05,(0,math.radians(-14),0)); k.box((.09,.25,.17),(x-.255,.36,1.17),'cloth',.035,(0,math.radians(-10),0))
    k.box((.42,.74,.20),(.78,.37,.94),'trim',.05); k.box((1.9,.70,.05),(-.1,.36,.33),'dark'); k.box((.5,.72,.06),(-1.35,.36,1.04),'cloth',.02)
    k.box((1.7,.04,.52),(-.05,.77,.70),'cloth',.015); k.join('inside',True)
    k=Kit(); bpy.ops.mesh.primitive_torus_add(major_radius=.185,minor_radius=.014,major_segments=28,minor_segments=6,location=(.50,.36,1.0),rotation=(0,math.radians(-66),0)); k.add(bpy.context.object,'trim'); k.box((.02,.10,.34),(.505,.36,1.0),'trim',.008,(0,math.radians(24),0))
    # plates, number, wipers, badge blank
    z=.51; p=P1(LEN-.001,z); k.box((.012,.40,.13),(p[0]+.010,0,z),'plate',.003); q=P1(.001,.825); k.box((.012,.40,.13),(q[0]+.012,0,.825),'plate',.003)
    for txt,x,zz,rz in(('CTA 101',p[0]+.017,z-.032,90),('CTA 101',q[0]+.0055,.793,-90)):
        bpy.ops.object.text_add(location=(x,0,zz),rotation=(math.radians(90),0,math.radians(rz))); t=bpy.context.object; t.data.body=txt; t.data.size=.092; t.data.align_x='CENTER'; t.data.resolution_u=2; bpy.ops.object.convert(target='MESH'); k.add(bpy.context.object,'ink',False)
    for y0,y1 in((.62,.02),(.02,-.52)):
        gx=lambda y:b['glass'](np.array([np.interp(abs(y),[0,.25,.50,.70],[12,11,10,9])]),np.array([.10]))[0]
        A,B=gx(y0)+[.018,0,.012],gx(y1)+[.018,0,.030]; A[1],B[1]=y0,y1; d=B-A; o=k.box((np.linalg.norm(d),.012,.014),tuple((A+B)/2),'trim'); o.rotation_mode='QUATERNION'; o.rotation_quaternion=mathutils.Vector((1,0,0)).rotation_difference(mathutils.Vector(d))
    q=P1(LEN-.001,b['GRILLE'].centroid.y+.012); rot=(0,math.radians(72),0); at=(q[0]+.004,0,q[2])
    bpy.ops.mesh.primitive_cylinder_add(radius=.040,depth=.008,vertices=24,location=at,rotation=rot); o=bpy.context.object; o.scale=(.75,1,1); k.add(o,'slat')
    bpy.ops.mesh.primitive_torus_add(major_radius=.041,minor_radius=.0048,major_segments=24,minor_segments=6,location=(at[0]+.003,0,at[2]),rotation=rot); o=bpy.context.object; o.scale=(.75,1,1); k.add(o,'chrome')
    k.join('details')
    # ---- wheel: tyre with rim guard and two tread grooves, dished seven-spoke cover (outer face +y)
    k=Kit(); w=.1025; g=.018; dg=.007
    k.lathe([(.198,-w*.8),(.27,-w),(.308,-w*.9),(.3205,-w*.62),(.323,-w*.36),(.323-dg,-w*.36+g/2),(.323,-w*.36+g),(.323,w*.36-g),(.323-dg,w*.36-g/2),(.323,w*.36),(.3205,w*.62),(.308,w*.9),(.292,w*.985),(.270,w*1.02),(.246,w*1.0),(.236,w*1.03),(.224,w*1.02),(.214,w*.90),(.205,w*.66)],(0,0,0),'rubber',40)
    from mathutils.geometry import delaunay_2d_cdt; from mathutils import Vector; from shapely import contains_xy,distance,points; from scipy.interpolate import PchipInterpolator
    prof=PchipInterpolator([0,.030,.036,.044,.050,.075,.120,.160,.186,.194,.204],np.array([26,25,24,17,15,14,21,19,8,7,11])/1000+w*.60); BV=.0075; R0=.204
    disc=Point(0,0).buffer(R0,quad_segs=14); win=[]
    for i in range(7):
        a=math.radians(90+i*360/7); w0=Polygon(b['smoothpoly']([(.076,0),(.090,.020),(.135,.029),(.168,.037),(.183,.029),(.187,0),(.183,-.029),(.168,-.037),(.135,-.029),(.090,-.020)],2)); win.append(affinity.rotate(w0,math.degrees(a),origin=(0,0)))
    W=unary_union(win); face=disc.difference(W); lip=unary_union([q.buffer(BV,quad_segs=2).simplify(.0006) for q in win])
    def height(U):                                                       # dish along the radius, a soft bevel at every opening, a crown across each spoke
        d=distance(points(U),W); e=np.clip(1-d/BV,0,1); return prof(np.minimum(np.hypot(*U.T),R0))-.0065*e**1.6+.0028*np.clip((d-BV)/.014,0,1)**.7
    pts=[];E=[]
    circ=lambda r,n:[(r*math.cos(t),r*math.sin(t)) for t in np.linspace(0,math.tau,n,endpoint=False)]
    rings=[list(face.exterior.coords)[:-1]]+[list(q.exterior.coords)[:-1] for q in win]+[list(q.exterior.coords)[:-1] for q in getattr(lip,'geoms',[lip])]+[circ(.036,20),circ(.047,20),circ(.062,28)]
    for c in rings: n0=len(pts); pts+=c; E+=[(n0+i,n0+(i+1)%len(c)) for i in range(len(c))]
    mid=[(r*math.cos(a+o),r*math.sin(a+o)) for i in range(7) for a in[math.radians(90+(i+.5)*360/7)] for r,os_ in((.095,(0,)),(.120,(-.09,.09)),(.142,(0,)),(.162,(-.14,.14)),(.180,(-.11,.11))) for o in os_]
    free=Point(0,0).buffer(.2).difference(lip.buffer(.003)); pts+=[p for p in mid if free.contains(Point(p))]
    r=delaunay_2d_cdt([Vector(p) for p in pts],E,[],0,1e-6); U=np.array([tuple(v) for v in r[0]]); T=[t for t in r[2] if contains_xy(face,*U[list(t)].mean(0))]; Q=np.c_[U[:,0],height(U),U[:,1]]
    k.raw(Q,[t[::-1] for t in T],'alloy')
    for ww in win:                                                       # spoke sides, running back into the dark
        c=np.array(ww.exterior.coords)[:-1]; n=len(c); A=np.c_[c[:,0],height(c),c[:,1]]; k.raw(np.r_[A,A-[0,.030,0]],[(n+i,n+(i+1)%n,(i+1)%n,i) for i in range(n)],'alloy')
    k.lathe([(.206,w*.72),(.200,w*.40),(.150,w*.10),(.060,w*.16),(.0001,w*.16)],(0,0,0),'trim',28); wh=k.join('wheel')
    bpy.context.view_layer.update()
