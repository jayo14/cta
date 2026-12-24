# Everything specific to this car: panels traced from the photos (pixels), colours, and the bolt-on parts.
import bpy, math, numpy as np
from shapely.geometry import Polygon, LineString, box, Point
from shapely.ops import unary_union
from shapely import affinity
import json; CAR=json.load(open('car.json')); AX,WR=CAR['axle'],CAR['radius']
def under_glass(b): return Polygon(np.r_[b['_b'](np.linspace(0,b['GN'],120))]).buffer(-.012)
# Points were read off enlarged crops; these turn a crop reading into (photo pixel, photo name). A '-' reads the car's other side.
def crop(x0,y0,k,view): return lambda *L:[((x0+x/k,y0+y/k),view) for x,y in L]
F1=crop(0,200,1.9,'front'); F2=crop(780,200,1.9,'front'); S=crop(40,200,1.25,'side'); N=crop(150,50,1.4,'nose'); T=crop(350,50,1.5,'tail'); B1=crop(80,260,2,'rear'); B2=crop(700,260,1.9,'rear')
ARCH={AX:S((165,630),(165,575),(180,522),(215,467),(270,436),(340,428),(410,437),(460,460),(500,500),(518,555),(524,620)),-AX:S((1335,600),(1346,558),(1380,500),(1420,460),(1470,435),(1530,428),(1590,437),(1635,460),(1665,490),(1685,540),(1690,600))}
def arches(b):
    """Wheel openings: a rounded arch fitted to the traced edge. Returns (outline to cut, fitted numbers, wheel x)."""
    from scipy.optimize import least_squares; out=[]
    for cx,px in ARCH.items():
        q=np.array([b['C_low'](*p) for p in px]); x=b['plan'](q[:,0])[:,0]; z=q[:,1]; m=z>WR+.07
        r=least_squares(lambda v:np.r_[((np.abs((x[m]-v[0])/v[1])**2.2+np.abs((np.maximum(z[m],WR)-WR)/v[2])**2.2)**(1/2.2)-1)*.4,(v[0]-cx)*.25,(v[1]-.42)*.1],[cx,.42,.43]).x; off=r[0]-cx; r[0]=cx; r[1]=np.clip(r[1],WR+.03,WR+.09)     # known wheelbase outranks the photo
        print('arch',cx,'photo says %+.0f mm off centre, half-width %.3f top %.3f'%(off*1000,r[1],r[2]+WR)); out.append((Polygon(np.c_[(lambda X,Z:(b['s_of_x'](X),Z))(*curve(r,0))]).buffer(0),r,cx))
    return out
def curve(r,drop=WR,n=44):
    a=np.linspace(0,math.pi,n); c,s_=np.cos(a),np.sin(a); X=r[0]+r[1]*np.sign(c)*np.abs(c)**(2/2.2); Z=WR+r[2]*np.abs(s_)**(2/2.2)
    return (np.r_[r[0]+r[1],X,r[0]-r[1]],np.r_[-.1,Z,-.1]) if drop==0 else (X,Z)
def regions(R,b):
    poly,line,Cl,Cg,Cd,LEN,KG,KT,GN=(b[k] for k in('poly','line','C_low','C_gls','C_dck','LEN','KG','KT','GN')); low,gls,dck=R['low'],R['gls'],R['dck']; sx=b['s_of_x']; rnd=b['smoothpoly']
    G=.0030; mid=lambda q,u:Polygon([(u,q[0][1])]+[tuple(p) for p in q]+[(u,q[-1][1])]).buffer(0)      # a shape that runs across the centre line: u just beyond it
    # ---- doors, fuel flap, bumper joints
    for px in (S((598,252),(576,308),(556,372),(551,430),(557,510),(573,575),(588,622)),S((1019,284),(1014,330),(1010,400),(1009,470),(1013,530),(1021,588)),S((1448,285),(1453,330),(1452,372),(1440,402),(1416,430),(1388,452),(1366,474),(1344,512),(1326,552),(1313,590)),
               F2((405,1178),(600,1136),(820,1085),(1070,1050)),F1((1350,955),(1450,949),(1558,944)),B1((1040,872),(1150,867),(1255,862),(1285,872))): low.append(('seam',line(Cl,px,G),0))
    cap=poly(Cl,S((1607,340),(1616,331),(1650,330),(1680,331),(1688,340),(1688,385),(1680,394),(1645,396),(1616,394),(1607,385)),3); low.append(('seam',cap.buffer(.0018).difference(cap.buffer(-.0022)),0))
    low.append(('paint',poly(Cl,F2((428,952),(600,916),(825,866),(1000,838),(1138,818),(1128,872),(1000,898),(840,928),(600,968),(432,1000)),2),-.013))      # side moulding
    # ---- tail: lamps, tailgate edge, step pad, garnish, plate recess
    tl=poly(Cl,B1((975,613),(940,618),(900,623),(866,632),(850,652),(834,695),(820,770),(802,830),(786,872),(870,874),(1040,872),(1048,800),(1055,700),(1051,655),(1030,628),(1002,615)),3); z0=Cl(*B1((900,762))[0])[1]; z1=Cl(*B1((900,708))[0])[1]
    low.append(('seam',tl.buffer(.004),.004)); low.append(('tail',tl.buffer(-.001),.003)); xs=tl.bounds; w=xs[2]-xs[0]; band=tl.buffer(-.001).intersection(box(xs[0]+0*w,z0,xs[2],z1)); W=lambda a,c:band.intersection(box(xs[2]-w*c,0,xs[2]-w*a,2))
    b['TL']=(xs,z0,z1); inner=tl.buffer(-.001).intersection(box(xs[0],0,xs[0]+w*.52,2))
    low.append(('tailin',inner,.003)); low.append(('tail',tl.buffer(-.030).intersection(box(xs[0]+w*.10,z1+.02,xs[0]+w*.44,z1+.05)),.004)); low.append(('tail',tl.buffer(-.030).intersection(box(xs[0]+w*.10,(z0+xs[1])/2-.018,xs[0]+w*.44,(z0+xs[1])/2+.018)),.004))
    in_=lambda a,c:tl.buffer(-.001).intersection(box(xs[0]+w*a,z0,xs[0]+w*c,z1))
    low.append(('seam',in_(0,.86).buffer(.002).intersection(tl),.004)); low.append(('slat',in_(0,.86),.010)); low.append(('tail2',in_(.60,.84),.008)); low.append(('tail2',in_(.24,.29),.008))
    pad=[Cl(*p) for p in T((400,992),(432,1034),(600,1036),(850,1036))]; top=[Cl(*p) for p in T((850,1001),(600,997),(408,990))]; low.append(('trim',Polygon([(-1,pad[-1][1]-.004)]+[tuple(p) for p in pad[::-1]]+[tuple(p) for p in top[::-1]]+[(-1,top[0][1]+.004)]).buffer(0),-.004))
    low.append(('seam',line(Cl,T((327,915),(338,938),(362,968),(402,992)),G),0)); low.append(('seam',Polygon([(-1,top[0][1]+.003),(top[-1][0],top[-1][1]+.003),(top[-1][0],top[-1][1]+.009),(-1,top[0][1]+.009)]).buffer(0),0))
    rec=[Cl(*p) for p in T((533,694),(538,760),(556,825),(580,868),(620,893),(700,904))]; low.append(('paint',Polygon(rnd([(-1,rec[0][1])]+[tuple(p) for p in rec]+[(-1,rec[-1][1])],3)).buffer(0),.016))
    ga=[Cl(*p) for p in T((800,632),(700,634),(548,641),(525,655),(523,688),(540,694),(700,693))]; g=Polygon(rnd([(-1,ga[0][1]+.004)]+[tuple(p) for p in ga]+[(-1,ga[-1][1])],3)).buffer(0); low.append(('seam',g.buffer(.002),0)); low.append(('paint',g,-.012))
    # ---- nose: grille panel with three slots, lamps, intakes
    q=[Cl(*p) for p in N((1120,770),(1150,777),(1168,803),(1160,870),(1146,935),(1136,975),(1108,985))]; E=LEN+.02; g=Polygon(rnd([(E,q[0][1])]+[tuple(p) for p in q]+[(E,q[-1][1])],3)).buffer(0); b['GRILLE']=g; low.append(('seam',g.buffer(.0025),0)); low.append(('paint',g,-.004))
    b['SLOTS']=[]
    for a,x in(((786,820),1146),((859,887),1142),((928,951),1134)):
        zu,zd=(Cl(*N((950,y))[0])[1] for y in a); u=Cl(*N((x,sum(a)/2))[0])[0]; r=box(u,zd,E,zu).buffer(-.006).buffer(.006); low.append(('trim',r,.028)); b['SLOTS'].append((u,zd,zu))
    lamp=poly(Cl,F1((930,967),(945,928),(965,878),(990,822),(1040,800),(1130,786),(1230,773),(1320,766),(1368,769),(1385,782),(1381,840),(1366,900),(1350,955),(1250,961),(1100,968),(1000,969)),3); b['LAMP']=lamp
    low.append(('seam',lamp.buffer(.006),.004)); low.append(('lampback',lamp,.075))
    dish=poly(Cl,F1((1020,1120),(1038,1082),(1085,1060),(1140,1058),(1176,1088),(1180,1140),(1155,1180),(1105,1194),(1058,1180),(1030,1152)),3); low.append(('paint',dish,.010)); f0=Cl(*F1((1130,1120))[0]); b['FOG']=f0
    fog=Point(*f0).buffer(.052); low.append(('seam',fog.buffer(.003),.012)); low.append(('paint',fog,.014)); [low.append(('trim',fog.buffer(-.008).intersection(box(0,f0[1]+k*.019-.0042,9,f0[1]+k*.019+.0042)),.022)) for k in(-1.5,-.5,.5,1.5)]
    zu,zd=Cl(*N((950,1240))[0])[1],Cl(*N((950,1262))[0])[1]; c=[Cl(*p) for p in N((1122,1241),(1142,1262))]; low.append(('trim',Polygon([(E,zu),(c[0][0],zu),(c[1][0],zd),(E,zd)]).buffer(0),.035))
    low.append(('trim',poly(Cl,F1((972,1279),(1262,1274),(1260,1294),(1012,1300)),1,False),.022))
    low.append(('seam',line(Cl,N((1252,800),(1205,803),(1165,800)),G),0))
    # ---- glasshouse: one black band with four windows in it, then both screens
    H=lambda px,n=3:poly(Cg,px,n)
    fr=H(B2((1046,506),(1015,425),(985,376))+S((722,150),(765,118),(820,96),(872,85),(1000,79),(1200,78),(1400,83),(1550,90),(1608,97),(1632,110),(1652,142),(1672,200),(1686,243),(1680,259),(1500,264),(1200,270),(1000,276),(820,283))+B2((850,502)))
    fw=H(B2((1026,496),(1006,440),(982,392))+S((742,160),(785,132),(838,112),(920,98),(1008,93),(1006,150),(1000,210),(990,266),(900,272),(820,276))+B2((850,494)))
    rw=H(S((1058,91),(1200,89),(1318,91),(1320,180),(1325,260),(1200,264),(1052,269),(1056,180))); fx=H(S((1333,92),(1402,94),(1420,160),(1440,256),(1380,258),(1339,260),(1335,180))); qw=H(S((1424,96),(1540,98),(1602,104),(1624,115),(1645,150),(1664,205),(1677,247),(1664,256),(1560,258),(1462,260),(1445,190)))
    fr=unary_union([fr.intersection(fw.buffer(.032)),fr.intersection(unary_union([rw,fx,qw]).buffer(.05))]).buffer(.03).buffer(-.03); gls.append(('trim',fr,.005))
    for w in(fw,rw,fx,qw): gls.append(('glass',w,.009))
    ws=[Cg(*p) for p in F2((272,560),(320,440),(362,335),(400,240))]; gm=[p[0] for p in ws]; e=GN*KG+.02
    tc=rnd([(gm[2],ws[2][1]),(gm[3]+.01,.86*KT),(gm[3]+.07,.915*KT),(gm[3]+.17,.935*KT),(9.9*KG,.94*KT)],5,False)          # rounded top corner
    scr=Polygon([(gm[0],.03*KT),(gm[1],ws[1][1]),*map(tuple,tc),(e,.94*KT),(e,.03*KT)]).buffer(-.004).buffer(.004)
    gls.append(('trim',box(gm[0]-.01,-.01,e,.05*KT),.004)); gls.append(('trim',scr.buffer(.008),.004)); gls.append(('glass',scr.difference(box(0,-1,e,.08*KT)),.006))
    q=[Cg(*p) for p in T((600,552),(400,547),(262,535),(244,518),(252,470),(275,405),(310,310),(342,238),(368,206),(430,189),(600,183))]; rs=Polygon(rnd([(-.4,q[0][1])]+[tuple(p) for p in q]+[(-.4,q[-1][1])],4)).buffer(0); gls.append(('trim',rs,.004)); gls.append(('glass',rs.buffer(-.018),.007))
    gls.append(('seam',line(Cg,B1((973,590),(975,520),(980,400),(982,240),(977,205),(964,188)),G),0))
    # ---- bonnet shut lines, black panel at the foot of the windscreen
    ug=under_glass(b); dck.append(('trim',ug.buffer(.050).intersection(box(.86,-1,1.6,.70)),.010))
    dck.append(('seam',line(Cd,F2((0,637),(100,607),(170,586),(222,567)),G),0)); dck.append(('seam',line(Cd,F1((1240,742),(1300,702),(1400,661),(1500,632),(1562,614)),G),0))
MAT=dict(paint=((.66,.66,.64),.30,0),seam=((.012,.012,.013),.8,0),trim=((.018,.018,.02),.62,0),chrome=((.78,.79,.80),.16,1),glass=((.035,.05,.05),.04,0),tail=((.36,.006,.014),.10,0),tail2=((.62,.63,.62),.18,0),tailin=((.15,.003,.007),.10,0),slat=((.045,.046,.050),.42,0),lampback=((.55,.56,.58),.22,.9),
  bowl=((.82,.83,.85),.12,1),amber=((.72,.13,.008),.2,0),lens=((.9,.93,.95),.03,0),rubber=((.045,.044,.043),.95,0),alloy=((.50,.51,.53),.46,.55),dark=((.006,.006,.007),.9,0),cloth=((.050,.049,.047),.95,0),plate=((.85,.85,.82),.4,0),ink=((.02,.06,.28),.5,0))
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
    import mathutils; from mathutils.geometry import delaunay_2d_cdt; from mathutils import Vector; from shapely import contains_xy,distance,points; from scipy.interpolate import PchipInterpolator
    f,plan,LEN=b['f_low'],b['plan'],b['LEN']; nl=lambda U:b['nrm'](f,U,b['o_side']); P1=lambda s,z:f(np.array([[s,z]]))[0]; N1=lambda s,z:nl(np.array([[s,z]]))[0]; sx=b['s_of_x']; Cl=b['C_low']; roof=lambda x,y:float(b['roof'](np.array([x]),np.array([y]))[0])
    def patch(kit,poly,m,h,off):                                         # a skin following the body over a traced outline
        c=np.array(poly.exterior.segmentize(h).coords)[:-1]; u0,v0,u1,v1=poly.bounds; G=np.stack(np.meshgrid(np.arange(u0,u1,h),np.arange(v0,v1,h)),-1).reshape(-1,2); G=G[contains_xy(poly.buffer(-h*.4),G[:,0],G[:,1])]; n=len(c)
        r=delaunay_2d_cdt([Vector(p) for p in np.r_[c,G]],[(i,(i+1)%n) for i in range(n)],[],1,1e-6); U=np.array([tuple(v) for v in r[0]]); Q=f(U); W=nl(U); F=[tuple(t) for t in r[2]]
        a=[np.dot(np.cross(Q[t[1]]-Q[t[0]],Q[t[2]]-Q[t[0]]),W[t[0]]) for t in F]; F=[t if k>0 else t[::-1] for t,k in zip(F,a)]; return kit.raw(Q+W*off,F,m)
    def tube(kit,path,ry,rz,m,n=10):                                     # an oval bar along a path; ry, rz: half width and half height at each point
        path=np.array(path,float); t=np.gradient(path,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); up=np.array([0,0,1.]) if abs(t[len(t)//2][2])<.9 else np.array([1.,0,0]); si=np.cross(up,t); si/=np.linalg.norm(si,axis=1,keepdims=True); u=np.cross(t,si); a=np.linspace(0,math.tau,n,endpoint=False); k=len(path); ry=np.broadcast_to(ry,k); rz=np.broadcast_to(rz,k)
        V=[path[i]+si[i]*ry[i]*math.cos(w)+u[i]*rz[i]*math.sin(w) for i in range(k) for w in a]; F=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)]+[tuple(range(n))[::-1],tuple((k-1)*n+j for j in range(n))]; return kit.raw(V,F,m)
    # ---- headlamp: clear cover, two bowls, amber wedge
    k=Kit(); patch(k,b['LAMP'],'lens',.05,.001); k.join('lens',True)
    k=Kit()
    for px,r in((F1((1015,895))[0],.050),(F1((1150,868))[0],.082)):
        s,z=Cl(*px); p=P1(s,z)-N1(s,z)*.050; n=np.array([.95,.30,.02]); n/=np.linalg.norm(n); o=k.lathe([(r,.045),(r*.93,.02),(r*.75,.006),(r*.45,0),(.0001,-.002)],(0,0,0),'bowl',22)
        o.matrix_world=mathutils.Matrix.Translation(p)@Vector((0,1,0)).rotation_difference(Vector(n)).to_matrix().to_4x4(); bpy.ops.mesh.primitive_uv_sphere_add(radius=r*.3,segments=12,ring_count=8,location=tuple(p+n*.022)); k.add(bpy.context.object,'bowl')
    k.join('headlight',True)
    F=lambda *L:[((480+x/2.933,580+y/2.933),'front') for x,y in L]; k=Kit()
    for px in (F((528,138),(570,132),(606,160),(622,220),(612,280),(580,308),(520,300),(530,225)),F((636,186),(703,160),(700,230),(690,284),(636,302),(642,240))): patch(k,b['poly'](Cl,px,3),'amber',.05,-.020)
    k.join('indicator',True)
    # ---- mirrors, handles, mud flaps
    k=Kit(); at=(.645,.925,1.243); k.box((.125,.185,.165),at,'paint',.050,(0,0,math.radians(-12)),4); k.box((.006,.150,.128),(at[0]-.064,at[1]-.012,at[2]),'chrome',.002,(0,0,math.radians(-12))); k.box((.080,.14,.040),(.665,.845,1.180),'paint',.016)
    for xm,z in((-.073,1.064),(-1.004,1.092)):
        p=[0,max(P1(sx(xm+dx),z+dz)[1] for dx in(-.09,0,.09) for dz in(-.015,.015))]; k.box((.205,.026,.030),(xm,p[1]+.016,z),'paint',.0115,(0,math.radians(2),0),3)
    for x,z0,z1,l,th in((.872,.285,.52,.095,.12),(-1.798,.335,.55,.095,.14)): y=float(P1(sx(x),z0+.12)[1]); k.box((l,.026,z1-z0),(x,y-.004,(z0+z1)/2),'paint',.010,(math.radians(-4),th,0))
    k.join('trimparts',True)
    # ---- wheel wells, floor, cabin
    k=Kit()
    for _,r,cx in b['ARCH']:
        X,Z=curve(r,WR,22); X=np.r_[X[0],X,X[-1]]; Z=np.r_[b['ZBOT'](X[0])+.002,Z,b['ZBOT'](X[-1])+.002]; n=len(X); y0=f(np.c_[sx(X),Z])[:,1]
        Q=np.r_[np.c_[X,y0,Z],np.c_[r[0]+(X-r[0])*.985,y0-.022,WR+(Z-WR)*.985],np.c_[r[0]+(X-r[0])*1.03,0*X+.50,WR+(Z-WR)*1.03]]
        k.raw(Q[:2*n],[(i,i+1,n+i+1,n+i) for i in range(n-1)],'paint'); k.raw(Q[n:],[(i,i+1,n+i+1,n+i) for i in range(n-1)]+[tuple(range(n,2*n))],'dark')
    U=np.linspace(0,LEN,70); E=f(np.c_[U,b['ZBOT'](plan(U)[:,0])]); hole=lambda x:any(abs(x-c)<WR+.075 for c in(AX,-AX)); fl=[(p[0],min(max(p[1]-.02,0),.50) if hole(p[0]) else max(p[1]-.02,0),p[2]+.012) for p in E]; k.raw(fl+[(p[0],0,p[2]) for p in fl],[(i,i+1,70+i+1,70+i) for i in range(69)],'dark')
    for x in(.10,-.78):
        k.box((.50,.50,.16),(x+.12,.37,.66),'cloth',.05); k.box((.13,.48,.60),(x-.16,.37,.96),'cloth',.05,(0,math.radians(-14),0)); k.box((.09,.25,.17),(x-.255,.37,1.30),'cloth',.035,(0,math.radians(-10),0))
    k.box((.40,.74,.20),(.72,.37,1.06),'trim',.05); k.box((2.9,.70,.05),(-.55,.36,.42),'dark'); k.box((.75,.72,.06),(-1.62,.36,.95),'cloth',.02); k.box((1.7,.04,.55),(-.05,.79,.78),'cloth',.015); k.join('inside',True)
    # ---- roof rails: a bar on three feet each side
    k=Kit(); y=.575; X=np.array([.115,.085,.03,-.05,-.18,-.40,-.65,-.90,-1.15,-1.40,-1.57,-1.68,-1.76,-1.80,-1.815]); Zt=np.array([1.612,1.632,1.658,1.680,1.699,1.710,1.716,1.717,1.714,1.704,1.686,1.664,1.640,1.622,1.606]); zr=np.array([roof(x,y) for x in X]); Z=np.maximum(Zt,zr+.004)
    tube(k,np.c_[X,0*X+y,Z],.019,.015,'trim'); 
    for i,j in((0,5),(9,15)): x=X[i:j]; k.raw(np.r_[np.c_[x,0*x+y-.017,Z[i:j]],np.c_[x,0*x+y+.017,Z[i:j]],np.c_[x,0*x+y-.022,zr[i:j]-.012],np.c_[x,0*x+y+.022,zr[i:j]-.012]],[(m*(j-i)+q,m*(j-i)+q+1,(m+2)*(j-i)+q+1,(m+2)*(j-i)+q) for m in(0,1) for q in range(j-i-1) if (q<3 if i==0 else q>1)]+[(0 if i==0 else j-i-1,(j-i)+(0 if i==0 else j-i-1),3*(j-i)+(0 if i==0 else j-i-1),2*(j-i)+(0 if i==0 else j-i-1))],'trim')
    k.box((.075,.034,.075),(-.578,y,1.680),'trim',.008); k.join('rails',True)
    # ---- single parts: cross bars, wheel, plates, wipers, badge, high brake lamp, exhaust
    k=Kit(); [tube(k,[(x,yy,z+.012*(1-(yy/.57)**2)) for yy in np.linspace(-.57,.57,9)],.020,.010,'trim',8) for x,z in((-.40,1.722),(-1.22,1.726))]
    bpy.ops.mesh.primitive_torus_add(major_radius=.19,minor_radius=.014,major_segments=28,minor_segments=6,location=(.46,.37,1.13),rotation=(0,math.radians(-62),0)); k.add(bpy.context.object,'trim'); k.box((.02,.10,.35),(.465,.37,1.13),'trim',.008,(0,math.radians(28),0))
    zf=.560; p=P1(LEN-.001,zf); k.box((.012,.40,.13),(p[0]+.010,0,zf),'plate',.003); zb=.850; q=P1(.001,zb); k.box((.012,.40,.13),(q[0]-.004+.012,0,zb),'plate',.003)
    for x,zz,rz in((p[0]+.017,zf-.032,90),(q[0]+.0015,zb-.032,-90)):
        bpy.ops.object.text_add(location=(x,0,zz),rotation=(math.radians(90),0,math.radians(rz))); t=bpy.context.object; t.data.body='CTA 104'; t.data.size=.092; t.data.align_x='CENTER'; t.data.resolution_u=2; bpy.ops.object.convert(target='MESH'); k.add(bpy.context.object,'ink',False)
    gl=lambda g,t:b['glass'](np.array([float(g)]),np.array([float(t)]))[0]
    def bar(A,B,w,h,m): d=B-A; o=k.box((np.linalg.norm(d),w,h),tuple((A+B)/2),m); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((1,0,0)).rotation_difference(Vector(d))
    gx=lambda y,t:np.array([*(lambda v:(v[0],y,v[2]))(gl(np.interp(abs(y),[0,.25,.50,.70],[12,11,10,9]),t))])
    for y0,y1 in((.60,-.02),(.00,-.56)): bar(gx(y0,.05)+[.020,0,.010],gx(y1,.10)+[.020,0,.022],.012,.014,'trim')
    gr=lambda y,t,o:np.array([*(lambda v:(v[0]-o,y,v[2]))(gl(np.interp(abs(y),[0,.30,.54],[0,1,2]),t))]); p0,p1,p2=gr(.085,.0,.020)-[0,0,.045],gr(-.02,.11,.040),gr(-.40,.12,.034); bar(p0,p1,.022,.018,'trim'); bar(p1,p2,.014,.020,'trim'); bpy.ops.mesh.primitive_cylinder_add(radius=.020,depth=.045,vertices=14,location=tuple(p0+[.012,0,0]),rotation=(0,math.radians(90),0)); k.add(bpy.context.object,'trim')
    c=gl(0,.985); xr=c[0]+.030; h=roof(xr,0.); k.box((.050,.28,.034),(c[0]+.012,0,h+.004),'tail',.008)
    for at,s in((P1(LEN-.001,Cl(*N((773,872))[0])[1])+[.012,0,0],1),(P1(.001,Cl(*T((850,655))[0])[1])-[.016,0,0],-1)):         # plain oval badges, no maker's mark
        bpy.ops.mesh.primitive_cylinder_add(radius=.046,depth=.010,vertices=28,location=at,rotation=(0,math.radians(80*s),0)); o=bpy.context.object; o.scale=(.70,1.35,1); k.add(o,'slat'); bpy.ops.mesh.primitive_torus_add(major_radius=.047,minor_radius=.0050,major_segments=28,minor_segments=6,location=at+[.004*s,0,0],rotation=(0,math.radians(80*s),0)); o=bpy.context.object; o.scale=(.70,1.35,1); k.add(o,'chrome')
    o=k.lathe([(.034,.0),(.034,-.16),(.028,-.16),(.028,-.02),(.0001,-.02)],(0,0,0),'trim',16); o.rotation_euler=(0,0,math.radians(90)); o.location=(-2.17,-.44,.355)
    k.join('details')
    # ---- wheel: 225/70R16 tyre with tread grooves, six flared spokes, five nuts (outer face +y)
    k=Kit(); w=.1125; g=.018; dg=.007; R=WR; FACE=CAR['face']
    k.lathe([(.212,-w*.8),(.30,-w),(.343,-w*.92),(R-.003,-w*.64),(R,-w*.38),(R-dg,-w*.38+g/2),(R,-w*.38+g),(R,w*.38-g),(R-dg,w*.38-g/2),(R,w*.38),(R-.003,w*.64),(.343,w*.92),(.322,w*1.0),(.292,w*1.03),(.262,w*1.0),(.248,w*1.02),(.234,w*.98),(.224,w*.88),(.216,w*.66)],(0,0,0),'rubber',40)
    top=w*.86; prof=PchipInterpolator([0,.036,.041,.050,.075,.120,.160,.186,.194,.205,.2175],np.array([0,-1,-9,-11,-11,-13,-15,-13,-9,-1,0])/1000+top); BV=.009; R0=.2175; disc=Point(0,0).buffer(R0,quad_segs=14); win=[]
    for i in range(6):
        w0=Polygon(b['smoothpoly']([(.083,0),(.091,.019),(.130,.034),(.165,.050),(.180,.050),(.189,.030),(.191,0),(.189,-.030),(.180,-.050),(.165,-.050),(.130,-.034),(.091,-.019)],2)); win.append(affinity.rotate(w0,102+i*60-24,origin=(0,0)))
    W=unary_union(win); nuts=[(.057*math.cos(math.radians(a)),.057*math.sin(math.radians(a))) for a in range(0,360,72)]; face=disc.difference(W); lip=unary_union([q.buffer(BV,quad_segs=2).simplify(.0006) for q in win])
    def height(U):                                                       # a soft bevel at every opening, a crown across each spoke
        d=distance(points(U),W); e=np.clip(1-d/BV,0,1); return prof(np.minimum(np.hypot(*U.T),R0))-.0075*e**1.6+.0032*np.clip((d-BV)/.014,0,1)**.7
    circ=lambda r,n:[(r*math.cos(t),r*math.sin(t)) for t in np.linspace(0,math.tau,n,endpoint=False)]; pts=[];E=[]
    rings=[list(face.exterior.coords)[:-1]]+[list(q.exterior.coords)[:-1] for q in win]+[list(q.exterior.coords)[:-1] for q in getattr(lip,'geoms',[lip])]+[circ(.036,20),circ(.042,20),circ(.068,24),circ(.206,48)]
    for c in rings: n0=len(pts); pts+=c; E+=[(n0+i,n0+(i+1)%len(c)) for i in range(len(c))]
    r=delaunay_2d_cdt([Vector(p) for p in pts],E,[],0,1e-6); U=np.array([tuple(v) for v in r[0]]); Tt=[t for t in r[2] if contains_xy(face,*U[list(t)].mean(0))]; k.raw(np.c_[U[:,0],height(U),U[:,1]],[t[::-1] for t in Tt],'alloy')
    for ww in win:                                                       # spoke sides, running back into the dark
        c=np.array(ww.exterior.coords)[:-1]; n=len(c); A=np.c_[c[:,0],height(c),c[:,1]]; k.raw(np.r_[A,A-[0,.034,0]],[(n+i,n+(i+1)%n,(i+1)%n,i) for i in range(n)],'alloy')
    for x,z in nuts: k.lathe([(.0145,-.0005),(.0115,-.0012),(.0001,-.0012)],(x,top-.0065,z),'trim',10); k.lathe([(.0085,-.002),(.0085,.008),(.0001,.009)],(x,top-.0065,z),'alloy',6)
    k.lathe([(.2175,top),(.2205,top-.004),(.217,top-.02)],(0,0,0),'alloy',40); k.lathe([(.212,w*.60),(.205,w*.28),(.150,w*.02),(.060,w*.10),(.0001,w*.10)],(0,0,0),'trim',28); k.join('wheel')
    bpy.context.view_layer.update()
