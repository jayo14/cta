# TVS HLX 125, the commercial motorcycle, as an okada. Read off TVS Nigeria's own photos (side, front, both quarters).
# Published sizes: length 2000, width 745, height 1030 (without mirrors), wheelbase 1260 mm, tyres 2.75-17 and 3.00-17.
# M() turns a pixel of the side photo into metres in the middle plane of the bike: the two wheels fix scale and tilt. Widths come from the front photo.
# GUESS marks what no photo shows. No maker's name or logo anywhere.
import sys; from shapes import *; import shapes as K
OUT=sys.argv[1] if len(sys.argv)>1 else 'out'
MAT.update(paint=((.33,.012,.016),.30,0),silver=((.55,.56,.58),.38,.55),black=((.016,.016,.018),.42,0),trim=((.020,.020,.022),.70,0),seat=((.022,.022,.024),.78,0),engine=((.36,.37,.38),.45,.6),fins=((.20,.205,.21),.55,.5),alloy=((.52,.53,.55),.38,.6),
  steel=((.60,.61,.63),.25,.9),rubber=((.022,.022,.023),.92,0),lens=((.75,.80,.82),.06,0),bowl=((.82,.83,.85),.15,1),amber=((.80,.22,.01),.22,0),tail=((.42,.008,.014),.14,0),plate=((.80,.80,.77),.45,0),mirror=((.62,.66,.70),.05,1))
WB,RF,RR=1.26,.286,.292
def M(px,py,y=None):
    dx,dy=px-384,507-py; a=(dx*.99910-dy*.04252)/448; b=(dx*.04252+dy*.99910)/462; x,z=a-WB/2,RR+b-.006*a/WB; return (x,z) if y is None else (x,y,z)
def line(pts,y): return [M(px,py,y) for px,py in pts]
def prism(pts,y0,y1,m,bev=.006,smooth=.6):
    """A flat plate or block with the outline of `pts` (pixels), from y0 to y1, its edges softened."""
    import bmesh; p=[M(*q) for q in pts]; bm=bmesh.new(); a=[bm.verts.new((x,y0,z)) for x,z in p]; b=[bm.verts.new((x,y1,z)) for x,z in p]; n=len(p); bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i],b[i],b[(i+1)%n],a[(i+1)%n])) for i in range(n)]; bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=2,affect='EDGES',profile=.5)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4]); bm.verts.index_update(); V=[v.co[:] for v in bm.verts]; F=[[v.index for v in f.verts] for f in bm.faces]; bm.free(); return raw(V,F,m,smooth)
def table(pts): p=np.array([M(*q) for q in pts]); o=np.argsort(p[:,0]); return PC(p[o,0],p[o,1])

# ==== tank: at each place along it an oval between the top and the bottom line
top=table([(596,300),(606,276),(622,256),(655,239),(700,229),(745,231),(778,243),(796,262),(806,292)]); bot=table([(596,312),(610,328),(640,338),(690,346),(735,350),(765,342),(790,322),(806,300)]); tx0,tx1=M(596,306)[0],M(806,296)[0]
wide=PC(tx0+(tx1-tx0)*np.array([0,.06,.2,.45,.7,.88,.97,1]),[.045,.078,.112,.138,.142,.122,.080,.030])
def tank(U,off=0):
    """U: (x, angle) -> skin; angle 0 at the top, pi at the bottom, to the left."""
    x,a=U[:,0],U[:,1]; zt,zb,w=top(x),bot(x),wide(x)+off; c,h=(zt+zb)/2-.006,(zt-zb)/2+off; s,k=np.sin(a),np.cos(a); e=.78; return np.c_[x,np.sign(s)*np.abs(s)**e*w,c+np.sign(k)*np.abs(k)**.86*h]
xs=tx0+(tx1-tx0)*(.5-.5*np.cos(np.linspace(0,math.pi,22))); an=np.linspace(0,math.tau,30); U=np.array([(x,a) for x in xs for a in an]); P=tank(U); n=len(an); raw(P,[(i*n+j,(i+1)*n+j,(i+1)*n+j+1,i*n+j+1) for i in range(len(xs)-1) for j in range(n-1)],'paint',.9,ref=M(700,290,0)); [raw([P[i*n+j] for j in range(n-1)],[tuple(range(n-1))],'paint',.3,ref=M(700,290,0)) for i in(0,len(xs)-1)]
def onside(pts,m,off=.0022):
    """A stripe laid on the side of the tank."""
    g=Polygon([M(*q) for q in pts]).buffer(0)
    for q in getattr(g,'geoms',[g]):
        u,F=mesh2d(q,.018); x,z=u[:,0],u[:,1]; zt,zb,w=top(np.clip(x,tx0,tx1)),bot(np.clip(x,tx0,tx1)),wide(np.clip(x,tx0,tx1)); t=np.clip((z-((zt+zb)/2-.006))/((zt-zb)/2),-.985,.985); k=np.sign(t)*np.abs(t)**(1/.86); y=np.sqrt(1-k*k)**.78*(w+off)+off
        with both(): raw(np.c_[x,y,z],F,m,.9,ref=(0,0,.7))
onside([(712,232),(744,239),(790,292),(800,301),(752,340),(716,326),(600,299),(612,293),(722,314),(754,328),(776,304),(730,262)],'silver'); onside([(604,303),(716,331),(742,345),(700,345),(640,336),(608,322)],'black')
lathe([(.0001,.016),(.030,.016),(.034,.010),(.036,-.012)],M(716,229,0),'steel',18,axis=(-.03,0,1))
# ==== seat
st=table([(282,262),(288,243),(300,238),(340,243),(400,252),(470,261),(540,264),(600,261),(622,257),(632,262)]); sb=table([(282,270),(292,304),(330,315),(400,325),(470,332),(560,335),(592,322),(612,295),(632,266)]); sx0,sx1=M(282,266)[0],M(632,264)[0]
sw=PC(sx0+(sx1-sx0)*np.array([0,.04,.15,.45,.7,.88,1]),[.095,.122,.135,.138,.122,.095,.055])
def seat(U):
    x,a=U[:,0],U[:,1]; zt,zb,w=st(x),sb(x),sw(x); s,k=np.sin(a),np.cos(a); c,h=(zt+zb)/2,(zt-zb)/2; return np.c_[x,np.sign(s)*np.abs(s)**.52*w,c+np.sign(k)*np.abs(k)**.62*h]
xs=sx0+(sx1-sx0)*(.5-.5*np.cos(np.linspace(0,math.pi,24))); an=np.linspace(0,math.tau,26); P=seat(np.array([(x,a) for x in xs for a in an])); n=len(an); raw(P,[(i*n+j,(i+1)*n+j,(i+1)*n+j+1,i*n+j+1) for i in range(len(xs)-1) for j in range(n-1)],'seat',1.0,ref=M(450,290,0)); [raw([P[i*n+j] for j in range(n-1)],[tuple(range(n-1))],'seat',.3,ref=M(450,290,0)) for i in(0,len(xs)-1)]
for px in(400,452,504,556): x=M(px,0)[0]; p=seat(np.array([(x,a) for a in np.linspace(-1.05,1.05,13)])); tube(p+[0,0,.0012],.0022,'trim',4)          # seams across the seat
# ==== side panels, tail, frame
with both():
    prism([(478,334),(560,348),(640,331),(656,374),(636,402),(610,406),(602,446),(528,442),(500,396),(480,362)],.082,.118,'black',.010); prism([(570,353),(641,347),(655,376),(618,404),(597,376)],.112,.128,'silver',.007); prism([(478,333),(560,344),(600,332),(640,331),(570,352),(565,356)],.112,.1225,'paint',.003)
    tube(line([(812,300),(790,372),(752,452),(716,520),(640,545),(560,535)],.045),.014,'trim',8); tube(line([(560,535),(520,470),(470,345),(360,322),(280,306)],.075),.012,'trim',8); tube(line([(384,507),(470,502),(590,496)],.098),.019,'trim',8)
    tube(line([(596,500),(640,470),(640,420)],.10),.010,'trim',6)
prism([(262,304),(330,316),(470,332),(480,350),(390,347),(300,330),(262,326)],-.085,.085,'black',.008); prism([(246,302),(272,300),(272,331),(252,334),(247,322)],-.058,.058,'tail',.008); prism([(272,322),(334,330),(306,378),(268,420),(242,441),(196,449),(194,444),(222,431),(232,398),(258,352)],-.052,.052,'black',.006); prism([(226,392),(248,340),(254,342),(232,394)],-.085,.085,'plate',.002)
with both(): tube(line([(262,350),(262,350)],.05)[:1]+[M(262,350,.115)],.007,'trim',6); lathe([(.0001,-.034),(.017,-.030),(.026,-.010),(.027,.012),(.018,.026),(.0001,.030)],M(256,351,.140),'amber',12,axis=(-1,0,0))
# carrier over the tail
with both():
    tube(line([(200,238),(206,236),(280,250),(296,262),(330,292),(362,322),(400,334)],.128),.0095,'trim',8); tube(line([(216,239),(262,312),(330,322)],.128),.0085,'trim',8); tube(line([(246,245),(286,312)],.128),.0075,'trim',8)
for q in((201,238),(222,240),(246,246)): tube([M(*q,-.128),M(*q,.128)],.0085,'trim',8)
tube(line([(394,336),(330,424),(286,436),(300,452),(420,462)],-.150),.0085,'trim',8); tube(line([(340,338),(300,430)],-.150),.0075,'trim',8)                                                    # the guard beside the back wheel (right)
tube(line([(394,336),(330,424),(286,436),(300,452),(420,462)],.150),.0085,'trim',8)
tube(line([(806,246),(832,336)],0),.030,'trim',12); prism([(772,330),(806,300),(836,318),(838,344),(800,340)],-.050,.050,'trim',.008)                                 # steering head
# shock absorbers
with both():
    a,b=np.array(M(458,338,.142)),np.array(M(410,446,.142)); d=b-a; L=np.linalg.norm(d); d/=L; lathe([(.0001,0),(.020,0),(.022,.02),(.020,.07),(.010,.075),(.010,L*.7),(.016,L*.72),(.017,L),(.0001,L)],a,'trim',10,axis=d); t=np.linspace(0,1,64); u=np.cross(d,[0,1,0]); u/=np.linalg.norm(u); w=np.cross(d,u); th=t*math.tau*8; tube(a+d*(.035+t[:,None]*(L*.70))+.027*(u*np.cos(th)[:,None]+w*np.sin(th)[:,None]),.0045,'steel',5)
# ==== engine: crankcase with round covers, a leaning cylinder with fins, and what hangs on it
prism([(598,455),(640,440),(700,452),(722,478),(716,520),(680,538),(612,540),(592,510)],-.095,.095,'engine',.014); lathe([(.118,-.095),(.118,-.128),(.108,-.142),(.060,-.146),(.056,-.140),(.0001,-.140)],M(647,500,0),'engine',28); lathe([(.098,.095),(.098,.132),(.088,.146),(.050,.149),(.0001,.149)],M(660,498,0),'engine',26); lathe([(.052,-.095),(.052,-.126),(.044,-.134),(.0001,-.134)],M(716,510,0),'engine',18)
c0,c1=np.array(M(668,448,0)),np.array(M(716,378,0)); up=(c1-c0)/np.linalg.norm(c1-c0); fw=np.cross([0,1,0],up); H=np.linalg.norm(c1-c0)
def slab(at,l,w,h,m,bev=.004):
    V=[]; q=c0+up*at; lo=[q+fw*sx*l+np.array([0,1,0])*sy*w-up*h for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))]; hi=[p+up*2*h for p in lo]; hexa(lo,hi,m,bev)
slab(H*.42,.050,.052,H*.45,'fins',.004)
for i in range(8): slab(.018+i*H*.086,.071,.078,.0026,'fins',.0012)
slab(H*.86,.060,.066,.030,'engine',.008); slab(H*1.10,.050,.055,.020,'engine',.008); [slab(H*.80+i*.013,.072,.074,.0022,'fins',.001) for i in range(4)]
prism([(628,382),(662,372),(668,402),(634,412)],-.032,.032,'fins',.006); tube(line([(610,380),(632,392),(664,390),(690,396)],0),.017,'trim',10); tube(line([(664,405),(612,470)],-.05),.006,'trim',5)                                    # carburettor and its pipe
# exhaust, on the right
tube(line([(732,424),(760,438),(774,470),(764,500),(730,524),(680,533),(600,531),(548,520)],-.10)[:3]+line([(764,500),(730,524),(680,533),(600,531),(548,520)],-.145),.0175,'black',10,smooth=26)
a,b=np.array(M(552,520,-.160)),np.array(M(268,460,-.175)); L=np.linalg.norm(b-a); lathe([(.0001,0),(.024,.002),(.043,.055),(.0465,.11),(.0475,L-.03),(.043,L-.004),(.030,L),(.016,L-.004),(.015,L-.03),(.0001,L-.03)],a,'black',18,axis=(b-a)/L); s=(b-a)/L; tube([a+s*.10+[0,-.044,.022],a+s*(L-.06)+[0,-.044,.022]],.0055,'trim',5)
# chain cover on the left, footrests, pedals, kick starter
prism([(352,486),(372,474),(470,470),(590,470),(600,524),(470,530),(372,534),(352,520)],.098,.122,'fins',.010)
for y,q in((-1,(604,520)),(1,(604,520)),(-1,(430,470)),(1,(430,470))):
    p=np.array(M(*q,0)); f=1 if q[0]>500 else .85; tube([p+[0,y*.10,0],p+[0,y*.17*f,0]],.009,'trim',6); boxy((.040,.105,.022),p+[0,y*.225*f,.004],'rubber',.006)
tube([M(604,528,-.15),M(660,540,-.165),M(690,526,-.175)],.0065,'steel',6); boxy((.045,.040,.012),M(692,524,-.180),'steel',.004); tube([M(612,528,.15),M(660,534,.160),M(690,540,.165)],.0065,'steel',6); boxy((.024,.040,.016),M(692,540,.180),'rubber',.004)
tube([M(622,496,-.150),M(616,440,-.160),M(608,410,-.165)],.008,'steel',6); tube([M(608,410,-.165),M(608,410,-.225)],.009,'rubber',6)
# ==== what turns with the handlebar: written round the steering axis' lower end, the front hub
node('bar'); ax=np.array(M(948,531,0)); tp=np.array(M(818,240,0)); up=(tp-ax)/np.linalg.norm(tp-ax)
with both():
    f=lambda k,y=.082: ax+(tp-ax)*k+np.array([0,y,0]); lathe([(.0001,0),(.020,0),(.021,.004),(.021,.205),(.0165,.215),(.0165,.70),(.0001,.70)],f(0),'silver',12,axis=up); L=np.linalg.norm(tp-ax); lathe([(.0165,L)]+[((.027 if i%2 else .0215),L*(.545+.0125*i)) for i in range(18)][::1]+[(.017,L*.775)],f(0),'trim',12,axis=up); lathe([(.0170,L*.62),(.0170,L*1.02),(.0001,L*1.02)],f(0),'steel',10,axis=up)
for k in(.80,.985): p=ax+(tp-ax)*k; boxy((.050,.215,.026),p,'trim',.008,(0,math.atan2(up[0],up[2]),0))
bar=[M(812,226,.030),M(806,210,.075),M(792,172,.155),M(776,163,.215),M(752,162,.290),M(728,162,.3725)]
with both():
    tube(bar,.0115,'trim',8,smooth=22); g0,g1=np.array(M(757,162,.262)),np.array(M(727,162,.3725)); tube([g0,g1],.0175,'rubber',10); lathe([(.020,0),(.020,.004),(.0001,.004)],g1,'trim',10,axis=(g1-g0)/np.linalg.norm(g1-g0)); boxy((.045,.055,.040),M(768,163,.232),'trim',.010)
    tube([M(774,170,.225),M(782,178,.285),M(770,182,.350)],.0055,'steel',6)                                                       # levers
    tube([M(777,158,.225),M(775,112,.235),M(773,96,.262)],.0050,'trim',6); c=np.array(M(766,72,.275)); V=[];F=[]                    # mirrors: a shell and its glass
    for i in range(7):
        r=math.sin(i/6*math.pi/2); d=math.cos(i/6*math.pi/2)
        for j in range(18): a=j/18*math.tau; V.append(c+[.030*d,.054*r*math.cos(a)+.012*r*math.sin(a),.070*r*math.sin(a)])
    F=[(i*18+j,i*18+(j+1)%18,(i+1)*18+(j+1)%18,(i+1)*18+j) for i in range(6) for j in range(18)]; raw(V,F,'black',.9,ref=c); raw([V[6*18+j]+np.array([-.001,0,0]) for j in range(18)],[tuple(range(18))],'mirror',.3,ref=c+[.05,0,0])
tube([M(812,226,-.030),M(812,226,.030)],.0115,'trim',8); boxy((.040,.090,.030),M(815,232,0),'trim',.006)
# lamp, dial, indicators, blank plate
with both(): prism([(834,238),(846,232),(898,236),(900,286),(858,292)],.088,.093,'trim',.0015)                                # lamp brackets
lf=np.array([.955,0,-.296]); lf/=np.linalg.norm(lf); lc=np.array(M(903,260,0)); lathe([(.0001,-.085),(.040,-.080),(.072,-.055),(.090,-.010),(.0935,.012),(.0935,.030),(.088,.036)],lc,'black',26,axis=lf); lathe([(.086,.032),(.070,-.005),(.030,-.030),(.0001,-.032)],lc,'bowl',24,axis=lf); lathe([(.088,.034),(.060,.046),(.030,.051),(.0001,.0525)],lc,'lens',24,axis=lf)
prism([(836,232),(850,205),(870,194),(886,200),(884,228),(868,242)],-.088,.088,'black',.020); da=np.array([-.50,0,.866]); lathe([(.044,0),(.044,.010),(.038,.014),(.0001,.014)],np.array(M(862,208,.038)),'trim',16,axis=da); lathe([(.030,0),(.030,.010),(.025,.014),(.0001,.014)],np.array(M(862,208,-.046)),'trim',14,axis=da)
with both(): tube([M(880,268,.06),M(884,266,.142)],.007,'trim',6); lathe([(.0001,-.026),(.018,-.024),(.027,-.008),(.028,.010),(.020,.024),(.0001,.029)],M(890,264,.168),'amber',12,axis=(1,0,0))
prism([(886,322),(894,320),(898,340),(890,342)],-.110,.110,'plate',.003)
# front mudguard: a curved strip that follows the wheel
g=np.array([M(*q) for q in((1040,386),(1010,370),(980,361),(950,358),(920,363),(892,377),(864,402),(842,430),(824,464),(812,500),(806,538),(794,571))]); t=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))]; q=np.linspace(0,t[-1],22); gx,gz=PC(t,g[:,0])(q),PC(t,g[:,1])(q); dx,dz=np.gradient(gx),np.gradient(gz); l=np.hypot(dx,dz); nx,nz=dz/l,-dx/l; s=np.sign(np.mean((gx-ax[0])*nx+(gz-ax[2])*nz)); nx,nz=nx*s,nz*s; hw=np.interp(q/t[-1],[0,.08,.3,.8,1],[.040,.056,.062,.060,.048]); an=np.linspace(-1,1,9); V=[(gx[i]-nx[i]*.040*abs(a)**2.6,hw[i]*a,gz[i]-nz[i]*.040*abs(a)**2.6) for i in range(22) for a in an]; F=[(i*9+j,i*9+j+1,(i+1)*9+j+1,(i+1)*9+j) for i in range(21) for j in range(8)]
raw(V,F,'black',.9,ref=ax); raw(np.array(V)-np.array([(nx[i]*.003,0,nz[i]*.003) for i in range(22) for a in an]),F,'trim',.9,ref=ax,away=False)
with both(): tube([M(892,382,.055),M(905,430,.076)],.0060,'steel',6); tube([M(818,482,.058),M(900,505,.078),M(944,528,.080)],.0050,'steel',6)
# ==== centre stand, down (kept apart so that a moving bike can leave it out)
node('stand'); g0=-.000
with both(): tube([M(590,545,.060),(M(596,650,0)[0],.105,.012)],.0105,'trim',8); boxy((.050,.026,.012),(M(598,650,0)[0],.106,.007),'trim',.003)
tube([(M(593,590,0)[0],-.085,M(593,590,0)[1]),(M(593,590,0)[0],.085,M(593,590,0)[1])],.008,'trim',6); tube([M(592,612,.08),M(575,636,.105),M(572,636,.150)],.007,'trim',6)
# ==== wheel, round its hub: five pairs of spokes, brake drum
node('wheel'); R=RF
lathe([(.224,-.026),(.232,-.030),(.252,-.0345),(.272,-.030),(.2825,-.016),(R,0),(.2825,.016),(.272,.030),(.252,.0345),(.232,.030),(.224,.026)],(0,0,0),'rubber',44); lathe([(.226,.027),(.216,.029),(.206,.022),(.200,.010),(.200,-.010),(.206,-.022),(.216,-.029),(.226,-.027)],(0,0,0),'alloy',40); lathe([(.0001,-.052),(.030,-.052),(.062,-.044),(.070,-.030),(.070,.030),(.062,.044),(.030,.052),(.0001,.052)],(0,0,0),'alloy',26); lathe([(.0001,-.070),(.012,-.070),(.012,.070),(.0001,.070)],(0,0,0),'steel',8)
for k in range(5):
    a=k/5*math.tau+.31; r=np.array([math.cos(a),0,math.sin(a)]); s=np.array([-math.sin(a),0,math.cos(a)]); y=np.array([0,1,0])
    for q in(-1,1): lo=[r*.060+s*(q*.022+i*.011)+y*j*.024 for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]; hi=[r*.205+s*(q*.030+i*.009)+y*j*.013 for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]; hexa(lo,hi,'alloy',.003)
N=44; V=[];F=[]                                                                                                              # tread: two rows of blocks
for k in range(N):
    for j,(y,o) in enumerate(((-.0115,0),(.0115,.5))): a=(k+o)/N*math.tau; b=len(V); V+=[((R+.0005)*math.cos(a+da_),y+v,(R+.0005)*math.sin(a+da_)) for da_,v in((-.045,-.008),(.045,-.008),(.045,.008),(-.045,.008))]; F.append((b,b+3,b+2,b+1))
raw(V,F,'rubber',0,ref=(0,0,0)); finish(OUT)
