# Everything specific to this car: panels traced from the photos (pixels), colours, and the bolt-on parts.
import bpy, math, numpy as np
from shapely.geometry import Polygon, LineString, box, Point
from shapely.ops import unary_union
from shapely import affinity
import json; CAR=json.load(open('car.json')); AX,WR=CAR['axle'],CAR['radius']
def under_glass(b): return Polygon(np.r_[b['_b'](np.linspace(0,b['GN'],120))]).buffer(-.012)
# Points were read off enlarged crops; these turn a crop reading into (photo pixel, photo name). A '-' reads the car's other side.
def crop(x0,y0,k,view): return lambda *L:[((x0+x/k,y0+y/k),view) for x,y in L]
CA=crop(130,130,2.4,'front'); CB=crop(640,120,2.4,'front'); CC=crop(40,280,2.4,'side'); CD=crop(700,270,2.4,'side'); CF=crop(540,90,1.95,'rear'); CH=crop(230,70,1.75,'nose'); CI=crop(280,110,1.85,'tail')
ARCH={AX:CC((210,960),(212,900),(222,840),(245,770),(285,715),(340,682),(420,673),(530,671),(620,680),(690,710),(740,755),(785,830),(815,920),(835,1010)),-AX:CD((690,1010),(705,940),(735,880),(790,825),(860,785),(960,766),(1080,763),(1170,773),(1240,800),(1290,850),(1325,920),(1345,1000))}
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
    poly,line,Cl,Cg,Cd,LEN,KG,KT,GN=(b[k] for k in('poly','line','C_low','C_gls','C_dck','LEN','KG','KT','GN')); low,gls,dck=R['low'],R['gls'],R['dck']; rnd=b['smoothpoly']; E=LEN+.02
    G=.0030; half=lambda px,u,n=3:Polygon(rnd([(u,Cl(*px[0])[1])]+[tuple(Cl(*p)) for p in px]+[(u,Cl(*px[-1])[1])],n)).buffer(0)      # a shape that runs across the centre line: u just beyond it
    # ---- doors, fuel flap, bumper joints
    for px in (CC((880,505),(857,570),(848,650),(850,730),(857,810),(870,885),(890,965),(918,1045)),CD((133,470),(120,560),(113,650),(112,760),(118,860),(124,960),(127,1040),(133,1100)),CD((905,460),(921,505),(934,560),(938,620),(935,690),(926,772)),
               CB((222,1016),(320,1040),(430,1070)),CF((405,900),(600,895),(775,888),(815,862)),CI((257,822),(278,890),(300,942),(330,980),(368,1000))): low.append(('seam',line(Cl,px,G),0))
    cap=poly(Cl,CD((1205,612),(1218,601),(1290,602),(1358,607),(1372,620),(1373,700),(1362,722),(1290,723),(1220,718),(1206,700)),3); low.append(('seam',cap.buffer(.0018).difference(cap.buffer(-.0022)),0))
    # ---- tail: lamps in three colours, tailgate edge, step pad, garnish, plate recess, black valance
    tl=poly(Cl,CF((617,657),(650,632),(700,607),(760,594),(900,589),(1000,595),(1086,603),(1112,650),(1127,720),(1136,800),(1135,884),(1060,891),(960,889),(890,881),(820,856),(770,812),(720,757),(668,704)),3); b['TL']=tl
    p,q=Cl(*CF((1113,652))[0]),Cl(*CF((617,660))[0]); d=(q-p)/np.linalg.norm(q-p); p,q=p-d*.1,q+d*.1; up=Polygon([p,q,q+[0,.4],p+[0,.4]]); lens=tl.buffer(-.001)
    low.append(('seam',tl.buffer(.004),.004)); low.append(('tail',lens.difference(up),.003)); low.append(('tailin',poly(Cl,CF((905,664),(1100,662),(1108,698),(945,714),(985,772),(1000,795),(935,800),(912,740)),2).intersection(lens),.004))
    low.append(('amber',poly(Cl,CF((948,722),(1040,712),(1118,706),(1122,768),(1060,774),(1000,772)),2).intersection(lens),.004)); low.append(('tail2',lens.intersection(up.buffer(-.002)),.003))
    pad=CI((875,1062),(600,1059),(400,1047),(376,1020),(368,1000),(600,1018),(875,1022)); low.append(('trim',half(pad,-1,1),-.004)); z=[Cl(*p)[1] for p in CI((875,1010),(875,1022))]; low.append(('seam',box(-1,z[1],Cl(*CI((372,1005))[0])[0],z[0]),0))
    low.append(('paint',half(CI((875,700),(660,712),(560,830),(460,912),(600,918),(875,916)),-1),.016))
    g=half(CI((875,632),(700,632),(568,634),(545,652),(510,716),(700,711),(875,710)),-1); low.append(('seam',g.buffer(.002),0)); low.append(('alloy',g,-.008))
    r=Point(*Cl(*CI((145,1155))[0])); b['REFL']=r; low.append(('paint',r.buffer(.050),.006)); low.append(('seam',r.buffer(.034),.010)); low.append(('tail',r.buffer(.030),.008))
    va=[Cl(*p) for p in CF((1105,1378),(1180,1290),(1255,1240))]+[Cl(*p) for p in CI((600,1218),(875,1222))]; low.append(('trim',Polygon([(va[0][0]+.03,.2),(va[0][0],va[0][1]-.01)]+[tuple(p) for p in va[1:]]+[(-1,va[-1][1]),(-1,.2)]).buffer(0),.012))
    # ---- nose: silver grille with bars, lamps, fog openings, slots under the bumper
    g=half(CH((910,735),(1200,732),(1335,737),(1374,746),(1450,868),(1479,945),(1468,976),(1385,1030),(1100,1040),(910,1042)),E); b['GRILLE']=g; low.append(('seam',g.buffer(.004),0)); low.append(('alloy',g,-.004))
    o=half(CH((910,774),(1290,774),(1340,782),(1384,852),(1420,920),(1434,960),(1370,997),(1100,1005),(910,1007)),E); low.append(('trim',o,.030))
    for ya,yb in((806,836),(870,903),(932,960)):
        zu,zd=(Cl(*CH((950,y))[0])[1] for y in(ya,yb)); low.append(('alloy',o.intersection(box(0,zd,E,zu)),.006))
    lamp=poly(Cl,CA((850,862),(920,835),(1000,818),(1120,806),(1245,800),(1400,801),(1475,812),(1538,834),(1530,872),(1502,922),(1464,978),(1330,1030),(1200,1050),(1050,1065),(975,1070),(948,1062),(925,1010),(885,930)),3); b['LAMP']=lamp
    low.append(('seam',lamp.buffer(.006),.004)); low.append(('lampback',lamp,.075))
    fog=poly(Cl,CA((998,1418),(1065,1415),(1120,1400),(1138,1376),(1200,1370),(1280,1385),(1325,1415),(1335,1440),(1315,1475),(1250,1492),(1180,1490),(1150,1466),(1040,1463)),3); low.append(('trim',fog,.035))
    for u0,u1 in((910,1070),(1142,1398)):
        a_,c_=Cl(*CH((u0,1330))[0]),Cl(*CH((u1,1332))[0]); low.append(('trim',box(a_[0] if u0>910 else c_[0],a_[1]-.010,c_[0] if u0>910 else E,a_[1]+.004),.022)) if a_[0]<c_[0] else low.append(('trim',box(c_[0],a_[1]-.010,E if u0==910 else a_[0],a_[1]+.004),.022))
    low.append(('seam',line(Cl,CH((1480,768),(1450,785),(1414,806)),G),0))
    # ---- glasshouse: one black band with four windows in it, then both screens
    H=lambda px,n=3:poly(Cg,px,n)
    fr=H(CC((882,452),(892,425),(960,375),(1040,320),(1100,270),(1200,190),(1300,141),(1400,123),(1500,115))+CD((20,120),(240,125),(600,130),(860,140),(1100,155),(1222,167),(1247,186),(1286,260),(1311,340),(1318,400),(1306,426),(1200,436),(920,455),(600,458),(20,462))+CC((1500,455),(1200,456)))
    fw=H(CC((1034,446),(1038,382),(1100,302),(1200,222),(1300,168),(1400,149),(1500,141))+CD((30,146),(134,152),(126,250),(110,350),(96,446),(20,449))+CC((1500,447),(1250,448)))
    rw=H(CD((238,145),(480,146),(715,152),(710,260),(697,443),(450,447),(206,452),(222,300))); fx=H(CD((722,152),(835,157),(860,260),(878,390),(884,439),(790,442),(706,444),(713,300))); qw=H(CD((858,160),(1000,162),(1120,168),(1203,172),(1231,187),(1270,270),(1296,342),(1308,396),(1298,420),(1200,431),(1050,438),(916,445),(900,380),(880,270)))
    fr=unary_union([fr,unary_union([fw,rw,fx,qw]).buffer(.012)]).buffer(.03).buffer(-.03); gls.append(('trim',fr,.005))
    for w in(fw,rw,fx,qw): gls.append(('glass',w,.009))
    ws=[Cg(*p) for p in CB((652,498),(695,410),(745,280),(797,138))]; gm=[p[0] for p in ws]; e=GN*KG+.02
    tc=rnd([(gm[2],ws[2][1]),(gm[3]+.01,.86*KT),(gm[3]+.07,.915*KT),(gm[3]+.17,.935*KT),(9.9*KG,.94*KT)],5,False)          # rounded top corner
    scr=Polygon([(gm[0],.03*KT),(gm[1],ws[1][1]),*map(tuple,tc),(e,.94*KT),(e,.03*KT)]).buffer(-.004).buffer(.004)
    gls.append(('trim',box(gm[0]-.01,-.01,e,.05*KT),.004)); gls.append(('trim',scr.buffer(.008),.004)); gls.append(('glass',scr.difference(box(0,-1,e,.08*KT)),.006))
    q=[Cg(*p) for p in CI((875,497),(700,489),(500,474),(300,462),(243,452),(231,438),(238,400),(262,315),(295,220),(322,145),(338,122),(400,114),(600,110),(875,108))]; rs=Polygon(rnd([(-.4,q[0][1])]+[tuple(p) for p in q]+[(-.4,q[-1][1])],4)).buffer(0); gls.append(('trim',rs,.004)); gls.append(('glass',rs.buffer(-.018),.007))
    gls.append(('seam',line(Cg,CF((1046,484),(985,345),(925,208),(868,96)),G),0))
    # ---- bonnet shut lines, black panel at the foot of the windscreen
    ug=under_glass(b); dck.append(('trim',ug.buffer(.050).intersection(box(1.0,-1,1.7,.70)),.010))
    dck.append(('seam',line(Cd,[((x,y),'front') for x,y in((651,461),(660,452),(675,438),(690,427),(705,416.5),(750,397),(800,378),(850,356),(872,344),(885,332))],G),0))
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
    for px,r in((CA((1080,930))[0],.060),(CA((1320,925))[0],.052)):
        s,z=Cl(*px); p=P1(s,z)-N1(s,z)*.054; n=np.array([.95,.30,.02]); n/=np.linalg.norm(n); o=k.lathe([(r,.045),(r*.93,.02),(r*.75,.006),(r*.45,0),(.0001,-.002)],(0,0,0),'bowl',22)
        o.matrix_world=mathutils.Matrix.Translation(p)@Vector((0,1,0)).rotation_difference(Vector(n)).to_matrix().to_4x4(); bpy.ops.mesh.primitive_uv_sphere_add(radius=r*.3,segments=12,ring_count=8,location=tuple(p+n*.022)); k.add(bpy.context.object,'bowl')
    k.join('headlight',True)
    k=Kit(); patch(k,b['poly'](Cl,CA((1452,868),(1500,846),(1530,838),(1522,876),(1496,918),(1470,948),(1444,955),(1446,910)),2),'amber',.05,-.012)
    k.join('indicator',True)
    # ---- mirrors, handles, mud flaps
    k=Kit(); at=(.700,.937,1.258); k.box((.125,.190,.155),at,'paint',.050,(0,0,math.radians(-12)),4); k.box((.006,.150,.128),(at[0]-.064,at[1]-.012,at[2]),'chrome',.002,(0,0,math.radians(-12))); k.box((.080,.16,.040),(.715,.860,1.180),'paint',.016)
    for xm,z in((-.063,1.018),(-1.056,1.044)):
        p=[0,max(P1(sx(xm+dx),z+dz)[1] for dx in(-.09,0,.09) for dz in(-.015,.015))]; k.box((.205,.026,.030),(xm,p[1]+.016,z),'paint',.0115,(0,math.radians(2),0),3)
    k.join('trimparts',True)
    # ---- wheel wells, floor, cabin
    k=Kit()
    for _,r,cx in b['ARCH']:
        X,Z=curve(r,WR,22); X=np.r_[X[0],X,X[-1]]; Z=np.r_[b['ZBOT'](X[0])+.002,Z,b['ZBOT'](X[-1])+.002]; n=len(X); y0=f(np.c_[sx(X),Z])[:,1]
        Q=np.r_[np.c_[X,y0,Z],np.c_[r[0]+(X-r[0])*.985,y0-.022,WR+(Z-WR)*.985],np.c_[r[0]+(X-r[0])*1.03,0*X+.50,WR+(Z-WR)*1.03]]
        k.raw(Q[:2*n],[(i,i+1,n+i+1,n+i) for i in range(n-1)],'paint'); k.raw(Q[n:],[(i,i+1,n+i+1,n+i) for i in range(n-1)]+[tuple(range(n,2*n))],'dark')
    U=np.linspace(0,LEN,70); E=f(np.c_[U,b['ZBOT'](plan(U)[:,0])]); hole=lambda x:any(abs(x-c)<WR+.075 for c in(AX,-AX)); fl=[(p[0],min(max(p[1]-.02,0),.50) if hole(p[0]) else max(p[1]-.02,0),p[2]+.012) for p in E]; k.raw(fl+[(p[0],0,p[2]) for p in fl],[(i,i+1,70+i+1,70+i) for i in range(69)],'dark')
    for x in(.10,-.78):
        k.box((.50,.50,.16),(x+.12,.37,.71),'cloth',.05); k.box((.13,.48,.60),(x-.16,.37,1.01),'cloth',.05,(0,math.radians(-14),0)); k.box((.09,.25,.17),(x-.255,.37,1.35),'cloth',.035,(0,math.radians(-10),0))
    k.box((.40,.74,.20),(.72,.37,1.10),'trim',.05); k.box((2.9,.70,.05),(-.55,.36,.42),'dark'); k.box((.75,.72,.06),(-1.62,.36,1.0),'cloth',.02); k.box((1.7,.04,.55),(-.05,.79,.78),'cloth',.015); k.join('inside',True)
    # ---- roof rails: one long bar each side that sinks into the roof at both ends
    k=Kit(); y=.575; X=np.array([-.13,-.17,-.26,-.38,-.67,-.94,-1.19,-1.36,-1.54,-1.665,-1.72,-1.78,-1.85,-1.90]); Zt=np.array([1.655,1.672,1.700,1.716,1.720,1.721,1.720,1.717,1.714,1.708,1.695,1.672,1.645,1.622])      # tops read off the side photo
    zr=np.array([roof(x,y) for x in X]); Z=np.maximum(Zt-.012,zr-.004); n=len(X); tube(k,np.c_[X,0*X+y,Z],.020,.013,'trim')
    k.raw(np.r_[np.c_[X,0*X+y-.017,Z],np.c_[X,0*X+y+.017,Z],np.c_[X,0*X+y-.022,zr-.012],np.c_[X,0*X+y+.022,zr-.012]],[(m*n+q,m*n+q+1,(m+2)*n+q+1,(m+2)*n+q) for m in(0,1) for q in range(n-1) if q<3 or q>7]+[(e,n+e,3*n+e,2*n+e) for e in(3,8)],'trim')
    k.join('rails',True)
    # ---- spoiler over the rear window, with the high brake lamp in it
    k=Kit(); yy=np.linspace(-.575,.575,25); e=np.abs(yy/.575); xt=-2.195+.20*e**2; top_=np.array([roof(-1.90,v) for v in yy]); lip=1.632-.022*e**2; mid=(top_+lip)/2+.006
    A=[np.c_[0*yy-1.90,yy,top_+.001],np.c_[.5*(xt-1.90),yy,mid],np.c_[xt+.012,yy,lip+.006],np.c_[xt,yy,lip-.004],np.c_[xt+.004,yy,lip-.040],np.c_[xt+.05,yy,lip-.052],np.c_[np.maximum(xt+.06,-2.02),yy,lip-.050]]; n=len(yy); m=len(A)
    k.raw(np.concatenate(A),[(i*n+j,(i+1)*n+j,(i+1)*n+j+1,i*n+j+1) for i in range(m-1) for j in range(n-1)]+[tuple(i*n for i in range(m))[::-1],tuple(i*n+n-1 for i in range(m))],'paint'); k.box((.016,.27,.020),(-2.190,0,1.606),'tail',.004); k.join('spoiler')
    # ---- single parts: cross bars, wheel, plates, wipers, badge, high brake lamp, exhaust
    k=Kit();
    bpy.ops.mesh.primitive_torus_add(major_radius=.19,minor_radius=.014,major_segments=28,minor_segments=6,location=(.50,.38,1.17),rotation=(0,math.radians(-62),0)); k.add(bpy.context.object,'trim'); k.box((.02,.10,.35),(.505,.38,1.17),'trim',.008,(0,math.radians(28),0))
    zf=.545; p=P1(LEN-.001,zf); k.box((.012,.40,.13),(p[0]+.010,0,zf),'plate',.003); zb=.865; q=P1(.001,zb); k.box((.012,.40,.13),(q[0]-.004+.012,0,zb),'plate',.003)
    for x,zz,rz in((p[0]+.017,zf-.032,90),(q[0]+.0015,zb-.032,-90)):
        bpy.ops.object.text_add(location=(x,0,zz),rotation=(math.radians(90),0,math.radians(rz))); t=bpy.context.object; t.data.body='CTA 104'; t.data.size=.092; t.data.align_x='CENTER'; t.data.resolution_u=2; bpy.ops.object.convert(target='MESH'); k.add(bpy.context.object,'ink',False)
    gl=lambda g,t:b['glass'](np.array([float(g)]),np.array([float(t)]))[0]
    def bar(A,B,w,h,m): d=B-A; o=k.box((np.linalg.norm(d),w,h),tuple((A+B)/2),m); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((1,0,0)).rotation_difference(Vector(d))
    gx=lambda y,t:np.array([*(lambda v:(v[0],y,v[2]))(gl(np.interp(abs(y),[0,.25,.50,.70],[12,11,10,9]),t))])
    for y0,y1 in((.60,-.02),(.00,-.56)): bar(gx(y0,.05)+[.020,0,.010],gx(y1,.10)+[.020,0,.022],.012,.014,'trim')
    gr=lambda y,t,o:np.array([*(lambda v:(v[0]-o,y,v[2]))(gl(np.interp(abs(y),[0,.30,.54],[0,1,2]),t))]); p0,p1,p2=gr(.01,.10,.012),gr(-.05,.16,.040),gr(-.42,.20,.034); bar(p0,p1,.022,.018,'trim'); bar(p1,p2,.014,.020,'trim'); bpy.ops.mesh.primitive_cylinder_add(radius=.020,depth=.045,vertices=14,location=tuple(p0+[.012,0,0]),rotation=(0,math.radians(90),0)); k.add(bpy.context.object,'trim')
    for at,s,R1 in((P1(LEN-.001,Cl(*CH((910,878))[0])[1])+[.016,0,0],1,.059),(P1(.001,Cl(*CI((875,577))[0])[1])-[.004,0,0],-1,.046)):         # plain oval badges, no maker's mark
        bpy.ops.mesh.primitive_cylinder_add(radius=R1,depth=.012,vertices=28,location=at,rotation=(0,math.radians((66 if s>0 else -80)),0)); o=bpy.context.object; o.scale=(.90,1.36,1); k.add(o,'slat'); bpy.ops.mesh.primitive_torus_add(major_radius=R1,minor_radius=.0065,major_segments=28,minor_segments=6,location=at+[.005*s,0,0],rotation=(0,math.radians((66 if s>0 else -80)),0)); o=bpy.context.object; o.scale=(.90,1.36,1); k.add(o,'chrome')
    o=k.lathe([(.034,.0),(.034,-.16),(.028,-.16),(.028,-.02),(.0001,-.02)],(0,0,0),'trim',16); o.rotation_euler=(0,0,math.radians(90)); o.location=(-2.20,-.50,.325)
    k.join('details')
    # ---- wheel: 245/65R17 tyre with tread grooves, six broad spokes, five nuts (outer face +y)
    k=Kit(); w=.1225; g=.018; dg=.007; R=WR; FACE=CAR['face']
    k.lathe([(.230,-w*.8),(.30,-w),(.343,-w*.92),(R-.003,-w*.64),(R,-w*.38),(R-dg,-w*.38+g/2),(R,-w*.38+g),(R,w*.38-g),(R-dg,w*.38-g/2),(R,w*.38),(R-.003,w*.64),(.343,w*.92),(.325,w*1.0),(.303,w*1.03),(.280,w*1.0),(.266,w*1.02),(.253,w*.98),(.243,w*.88),(.235,w*.66)],(0,0,0),'rubber',40)
    top=w*.86; prof=PchipInterpolator([0,.036,.041,.050,.075,.120,.170,.203,.212,.223,.236],np.array([0,-1,-9,-11,-11,-13,-15,-13,-9,-1,0])/1000+top); BV=.009; R0=.236; disc=Point(0,0).buffer(R0,quad_segs=14); win=[]
    for i in range(6):
        w0=Polygon(b['smoothpoly']([(.090,0),(.095,.018),(.145,.043),(.194,.066),(.205,.060),(.211,.030),(.213,0),(.211,-.030),(.205,-.060),(.194,-.066),(.145,-.043),(.095,-.018)],2)); win.append(affinity.rotate(w0,i*60,origin=(0,0)))
    W=unary_union(win); nuts=[(.057*math.cos(math.radians(a)),.057*math.sin(math.radians(a))) for a in range(0,360,72)]; face=disc.difference(W); lip=unary_union([q.buffer(BV,quad_segs=2).simplify(.0006) for q in win])
    def height(U):                                                       # a soft bevel at every opening, a crown across each spoke
        d=distance(points(U),W); e=np.clip(1-d/BV,0,1); return prof(np.minimum(np.hypot(*U.T),R0))-.0075*e**1.6+.0032*np.clip((d-BV)/.014,0,1)**.7
    circ=lambda r,n:[(r*math.cos(t),r*math.sin(t)) for t in np.linspace(0,math.tau,n,endpoint=False)]; pts=[];E=[]
    rings=[list(face.exterior.coords)[:-1]]+[list(q.exterior.coords)[:-1] for q in win]+[list(q.exterior.coords)[:-1] for q in getattr(lip,'geoms',[lip])]+[circ(.036,20),circ(.042,20),circ(.068,24),circ(.224,48)]
    for c in rings: n0=len(pts); pts+=c; E+=[(n0+i,n0+(i+1)%len(c)) for i in range(len(c))]
    r=delaunay_2d_cdt([Vector(p) for p in pts],E,[],0,1e-6); U=np.array([tuple(v) for v in r[0]]); Tt=[t for t in r[2] if contains_xy(face,*U[list(t)].mean(0))]; k.raw(np.c_[U[:,0],height(U),U[:,1]],[t[::-1] for t in Tt],'alloy')
    for ww in win:                                                       # spoke sides, running back into the dark
        c=np.array(ww.exterior.coords)[:-1]; n=len(c); A=np.c_[c[:,0],height(c),c[:,1]]; k.raw(np.r_[A,A-[0,.034,0]],[(n+i,n+(i+1)%n,(i+1)%n,i) for i in range(n)],'alloy')
    for x,z in nuts: k.lathe([(.0145,-.0005),(.0115,-.0012),(.0001,-.0012)],(x,top-.0065,z),'trim',10); k.lathe([(.0085,-.002),(.0085,.008),(.0001,.009)],(x,top-.0065,z),'alloy',6)
    k.lathe([(.236,top),(.239,top-.004),(.2355,top-.02)],(0,0,0),'alloy',40); k.lathe([(.230,w*.60),(.222,w*.28),(.150,w*.02),(.060,w*.10),(.0001,w*.10)],(0,0,0),'trim',28); k.join('wheel')
    bpy.context.view_layer.update()
