# Bolt-on parts of the Every: lamps, mirrors, wipers, handles, gutter, cabin, wheel wells and wheel.
import bpy,math,numpy as np; from mathutils import Vector; from mathutils.geometry import delaunay_2d_cdt; from shapely.geometry import Polygon,Point; from shapely import contains_xy; from shapely.ops import unary_union; from scipy.optimize import least_squares; from kit import Kit; from cam import project; import trace as T; from skin import LEN,ZE
def parts(b):
    f,n_wal,W_,K,PT,AX,WR,TR,RIM,FB,RB,F_,unit=(b[k] for k in('f_wal','n_wal','W_','K','PT','AX','WR','TR','RIM','FB','RB','F_','unit')); at=lambda v,p,o=0:(lambda u:f(u)[0]+n_wal(u)[0]*o)(np.abs(W_(v,p))[None]); sg=lambda v,p,o=0:at(v,p,o)*[1,np.sign(W_(v,p)[0]) or 1,1]
    tri=lambda d,g:least_squares(lambda P:np.concatenate([project(K[v],P)[0]-p for v,p in d.items()]),g).x      # a point seen in two photos
    def patch(k,g,m,h,off,F=f,Nn=n_wal):
        c=np.array(g.exterior.segmentize(h).coords)[:-1]; u0,v0,u1,v1=g.bounds; G=np.stack(np.meshgrid(np.arange(u0,u1,h),np.arange(v0,v1,h)),-1).reshape(-1,2); G=G[contains_xy(g.buffer(-h*.4),G[:,0],G[:,1])]; n=len(c)
        r=delaunay_2d_cdt([Vector(p) for p in np.r_[c,G]],[(i,(i+1)%n) for i in range(n)],[],1,1e-6); U=np.array([tuple(v) for v in r[0]]); Q=f(U); W=n_wal(U); F=[tuple(t) for t in r[2]]; a=[np.dot(np.cross(Q[t[1]]-Q[t[0]],Q[t[2]]-Q[t[0]]),W[t[0]]) for t in F]; return k.raw(Q+W*off,[t if q>0 else t[::-1] for t,q in zip(F,a)],m)
    # ---- headlamp: clear cover, one bowl, indicator below
    lamp=b['lamp']; k=Kit(); patch(k,lamp,'lens',.045,.004); k.join('lens',True); u=[np.abs(W_('fl',p)) for p in T.LAMP_CUT[1]]; a0=lamp.bounds
    cut=Polygon([(u[0][0]-.05,0),(u[0][0]-.05,u[0][1]),*map(tuple,u),(u[-1][0]+.01,0)]); ind=lamp.buffer(-.004).intersection(cut); ind=max(getattr(ind,'geoms',[ind]),key=lambda g:g.area)
    k=Kit(); patch(k,ind,'tail2',.04,-.004); k.join('indicator',True)
    k=Kit(); p=at('fl',(652,464),-.052); n=unit(np.array([1,.16,.02])); k.lathe([(.086,.046),(.080,.024),(.064,.010),(.040,.002),(.0001,-.002)],p,'bowl',26,n); bpy.ops.mesh.primitive_uv_sphere_add(radius=.018,segments=12,ring_count=8,location=tuple(p+n*.018)); k.add(bpy.context.object,'bowl'); p=at('fl',(733,470),-.030); k.lathe([(.034,.02),(.028,.008),(.0001,.0)],p,'bowl',16,unit(np.array([.85,.5,.02]))); k.join('headlight',True)
    # ---- mirror on its arm, door handles, gutter, mud flap
    k=Kit(); m=tri({'side':(217,364),'fl':(897,233)},[1.,.85,1.25]); print('mirror at',np.round(m,3)); foot=at('side',(214,406),.012)
    k.box((.066,.165,.205),m,'trim',.032,(0,0,math.radians(-8)),4); k.box((.006,.135,.170),(m[0]-.034,m[1]-.004,m[2]),'chrome',.002,(0,0,math.radians(-8))); k.box((.110,.050,.060),foot,'trim',.016); q=np.array([m[0]-.005,m[1]-.045,m[2]-.095]); k.tube([foot,(foot*.5+q*.5)+[0,.02,-.01],q],.020,.024,'trim')
    h=at('side',T.HANDLE_F[1],-.008); k.box((.140,.020,.028),h+[0,0,.008],'trim',.007); h=at('side',T.HANDLE_S[1],.002); k.box((.034,.024,.125),h,'trim',.008); p=at('side',T.KEYHOLE[1]); k.lathe([(.011,-.002),(.011,.003),(.0001,.003)],p,'chrome',14,n_wal(W_(*T.KEYHOLE)[None])[0])
    G=b['smooth']([W_(T.GUTTER[0],p) for p in T.GUTTER[1]],4,False); P=f(G); Nn=n_wal(G); e=np.ones(len(G)); e[0]=e[-1]=.3; k.tube(P+Nn*.004,.009*e,.009*e,'paint',8); k.tube(P+Nn*.002-[0,0,.013],.0045,.0045,'seam',6)
    x=AX-b['ARCH'][0][1][1]-.012; k.box((.012,.150,.21),(x-.005,TR+.012,.245),'trim',.003,(0,math.radians(-14),0)); k.join('trimparts',True)
    # ---- wheel wells, floor, cabin
    k=Kit()
    for _,r,cx in b['ARCH']:
        X,Z=b['arc'](r,24); X=np.r_[X[0],X,X[-1]]; Z=np.r_[.29,Z,.29]; n=len(X); y0=f(np.c_[b['s_of_x'](X,np.maximum(Z,.3)),np.maximum(Z,.3)])[:,1]; Q=np.r_[np.c_[X,y0,Z],np.c_[r[0]+(X-r[0])*.985,y0-.018,WR+(Z-WR)*.985],np.c_[r[0]+(X-r[0])*1.04,0*X+.42,WR+(Z-WR)*1.04]]
        k.raw(Q[:2*n],[(i,i+1,n+i+1,n+i) for i in range(n-1)],'grey'); k.raw(Q[n:],[(i,i+1,n+i+1,n+i) for i in range(n-1)]+[tuple(range(n,2*n))],'dark')
    U=np.linspace(0,LEN,60); E=f(np.c_[U,0*U+.33]); hole=lambda x:any(abs(x-c)<.34 for c in(AX,-AX)); fl=[(p[0],min(max(p[1]-.015,0),.42) if hole(p[0]) else max(p[1]-.015,0),.32) for p in E]; k.raw(fl+[(p[0],0,.32) for p in fl],[(i,i+1,61+i,60+i) for i in range(59)],'dark')
    k.box((2.55,.66,.04),(-.45,.33,.60),'dark')
    k.box((.44,.44,.14),(.33,.33,.72),'cloth',.05); k.box((.12,.43,.52),(.10,.33,1.00),'cloth',.045,(0,math.radians(-12),0)); k.box((.09,.26,.16),(.035,.33,1.34),'cloth',.035,(0,math.radians(-8),0))      # front seats
    k.box((.42,.60,.13),(-.62,.30,.84),'cloth',.045); k.box((.11,.60,.46),(-.86,.30,1.08),'cloth',.045,(0,math.radians(-12),0)); k.box((.42,.60,.13),(-1.24,.30,.84),'cloth',.045); k.box((.11,.60,.42),(-1.47,.30,1.08),'cloth',.045,(0,math.radians(-10),0))     # two benches: GUESS, as in the campus shuttle
    k.box((.34,.62,.30),(1.10,.31,.97),'trim',.06); k.join('inside',True)
    # ---- single parts
    k=Kit(); y=.33; k.lathe([(.178,.0),(.190,.012),(.202,.0),(.190,-.012),(.178,0)],(.72,y,1.10),'trim',30,(-.55,0,.84)); k.box((.02,.30,.045),(.722,y,1.095),'trim',.008,(0,math.radians(33),0)); k.tube([(.72,y,1.095),(1.0,y,.90)],.022,.022,'trim')      # left-hand drive, as in Nigeria
    q=[np.array([0,F_('fl',p)[1]]) for p in((405,650),(405,716))]; zf=.405; p=FB(np.array([[0,np.interp(-zf,-FB.z(np.linspace(0,FB.L,200)),np.linspace(0,FB.L,200))]]))[0]; k.box((.010,.33,.110),(p[0]+.010,0,zf),'plate',.003); zb=.800; r=f(np.array([[LEN,zb]]))[0]; k.box((.010,.33,.110),(r[0]+.012,0,zb),'plate',.003); print('front plate x %.3f, rear plate x %.3f'%(p[0],r[0]))
    for x,zz,rz in((p[0]+.0165,zf-.028,90),(r[0]+.0055,zb-.028,-90)):
        bpy.ops.object.text_add(location=(x,0,zz),rotation=(math.radians(90),0,math.radians(rz))); t=bpy.context.object; t.data.body='CTA 104'; t.data.size=.078; t.data.align_x='CENTER'; t.data.resolution_u=2; bpy.ops.object.convert(target='MESH'); k.add(bpy.context.object,'ink',False)
    g=b['grip']; u0,v0,u1,v1=g.bounds; s=np.linspace(u0,LEN,14); P=f(np.c_[s,0*s+(v0+v1)/2]); P=np.r_[P,(P*[1,-1,1])[::-1][1:]]; P[:,0]-=.012; e=np.ones(len(P)); e[0]=e[-1]=.55; k.tube(P,.026*e,(v1-v0)/2*e,'trim',12)
    at0=f(np.array([[0,PT['badge'][2]]]))[0]; na=n_wal(np.array([[1e-3,PT['badge'][2]]]))[0]; k.lathe([(.046,.0),(.044,.006),(.036,.008),(.0001,.007)],at0,'chrome',24,na)      # plain round badge, no maker's mark
    def wiper(v,L,r=.007): P=np.array([sg(v,p,o) for p,o in L]); k.tube(P,r,r*1.2,'trim',6)
    wiper('fl',[((468,291),.012),((525,268),.022),((660,253),.018),((768,262),.016)]); wiper('fl',[((300,296),.012),((350,276),.022),((420,263),.018),((520,266),.016)]); wiper('rl',[((822,416),.016),((780,392),.030),((730,372),.034),((626,358),.022)],.008); p=sg('rl',(822,416)); k.lathe([(.022,.0),(.020,.03),(.0001,.032)],p,'trim',14,n_wal(np.abs(W_('rl',(822,416)))[None])[0]*[1,-1,1])
    k.lathe([(.024,0),(.024,-.16),(.019,-.16),(.019,-.02),(.0001,-.02)],(-1.80,-.30,.29),'trim',14,(-1,0,0)); k.box((.10,1.10,.10),(-AX,0,WR),'dark',.03); k.join('details')
    # ---- wheel: 145R12 tyre on a plain steel rim with fourteen holes and four nuts (outer face +y)
    k=Kit(); w=.074; R=WR; g=.012; d=.006
    k.lathe([(.170,-w*.75),(.205,-w),(.240,-w*.94),(R-.006,-w*.72),(R,-w*.5),(R,-w*.30),(R-d,-w*.30+g*.4),(R-d,-w*.30+g*.8),(R,-w*.30+g),(R,-g/2),(R-d,-g/3),(R-d,g/3),(R,g/2),(R,w*.30-g),(R-d,w*.30-g*.8),(R-d,w*.30-g*.4),(R,w*.30),(R,w*.5),(R-.006,w*.72),(.240,w*.94),(.226,w*1.0),(.205,w*1.03),(.190,w*1.0),(.180,w*.90),(.172,w*.72)],(0,0,0),'rubber',36)
    k.lathe([(.1725,w*.70),(.1735,w*.80),(.1690,w*.83),(.1650,w*.76),(.1630,w*.52),(.1570,w*.44),(.1500,w*.40),(.1470,w*.10),(.1445,w*.02)],(0,0,0),'alloy',36)
    prof=lambda r:np.interp(r,[.0,.028,.031,.034,.056,.066,.078,.088,.096,.104,.132,.140,.1455],[.034,.034,.030,.012,.012,.016,.034,.038,.036,.029,.010,.004,.0015]); face=Point(0,0).buffer(.1455,quad_segs=11); H=[Point(.121*math.cos(a),.121*math.sin(a)).buffer(.0098,quad_segs=3) for a in np.arange(14)*math.tau/14]; H0=unary_union(H); fc=face.difference(H0); pts=[];E=[]
    circ=lambda r,n:[(r*math.cos(t),r*math.sin(t)) for t in np.linspace(0,math.tau,n,endpoint=False)]
    for c in [list(face.exterior.coords)[:-1]]+[list(h.exterior.coords)[:-1] for h in H]+[circ(r,n) for r,n in((.028,14),(.031,14),(.034,14),(.056,20),(.066,22),(.078,26),(.088,28),(.096,28),(.104,28),(.137,28))]: n0=len(pts); pts+=c; E+=[(n0+i,n0+(i+1)%len(c)) for i in range(len(c))]
    r=delaunay_2d_cdt([Vector(p) for p in pts],E,[],0,1e-6); U=np.array([tuple(v) for v in r[0]]); k.raw(np.c_[U[:,0],prof(np.hypot(*U.T)),U[:,1]],[t[::-1] for t in r[2] if contains_xy(fc,*U[list(t)].mean(0))],'alloy')
    for a in np.arange(4)*math.pi/2+math.pi/4: k.lathe([(.0105,.0),(.0105,.012),(.007,.016),(.0001,.016)],(.047*math.cos(a),.011,.047*math.sin(a)),'chrome',6)
    k.lathe([(.146,-.012),(.0001,-.012)],(0,0,0),'dark',18); k.join('wheel'); bpy.context.view_layer.update()
