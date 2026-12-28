# What was read off the enlarged photos (grid pictures); writes photos.json and outline.json
import json
C=dict(front=(60,150,2.3),side=(40,210,2.05),nose=(120,40,2.),tail=(140,40,2.),rear=(90,60,2.))
WIDE=1069/950       # the photos taken indoors were squeezed sideways in the report (3:2 into 4:3): photo_*.jpg are stretched back, and so are the numbers read off them
def p(v,x,y): a,b,z=C[v]; return [round((a+x/z)*(1 if v=='front' else WIDE),1),round(b+y/z,1)]
def wh(v,l,r,t,b,hub,g): a=p(v,l,t); c=p(v,r,b); return dict(l=a[0],r=c[0],t=a[1],b=c[1],hub=p(v,*hub),ground=p(v,0,g)[1])
S=[950,713]; T=[1069,713]
ph=dict(front=dict(file='photo.jpg',size=S,side=1,start=[5.4,3.2,1.6,950,0,0],wheels=dict(f=wh('front',1085,1242,683,1033,(1152,857),1087),r=wh('front',1641,1700,462,683,(1673,574),718))),
 rear=dict(file='photo_rear.jpg',size=T,side=1,start=[-4.6,2.9,1.7,950,0,0],wheels=dict(r=wh('rear',462,615,690,1050,(545,868),1112),f=wh('rear',75,123,403,607,(101,499),637))),
 side=dict(file='photo_side.jpg',size=T,side=1,start=[-.1,5.4,1.4,950,0,0],wheels=dict(f=wh('side',132,356,527,780,(245,652),812),r=wh('side',1320,1549,556,811,(1436,682),846))),
 nose=dict(file='photo_nose.jpg',size=T,side=1,start=[5.2,0,1.7,950,0,0]),tail=dict(file='photo_tail.jpg',size=T,side=1,start=[-5.3,0,1.7,950,0,0]))
def pt(at,w=1,**px): return dict(at=at,w=w,px={v:{k:p(v,*xy) for k,xy in d.items()} for v,d in px.items()})
pts=dict(
 lamp_in=pt([2.22,.42,.62],nose=dict(L=(1062,887),R=(325,884)),front=dict(L=(590,748))),
 lamp_tip=pt([1.75,.85,.92],nose=dict(L=(1312,588),R=(82,575)),front=dict(L=(1022,532)),side=dict(L=(78,393))),
 badge=pt([2.25,0,.80],nose=dict(L=(687,704)),front=dict(L=(341,567))),
 grl_up=pt([2.12,.50,.82],nose=dict(L=(1124,684),R=(262,675)),front=dict(L=(690,577),R=(143,528))),
 grl_lo=pt([2.22,.40,.62],nose=dict(L=(1048,888),R=(331,886)),front=dict(L=(583,750),R=(150,682))),
 intake=pt([2.25,.42,.38],nose=dict(L=(1042,1097),R=(330,1090)),front=dict(L=(562,905),R=(130,820))),
 screen_lo=pt([1.15,.70,1.05],.6,nose=dict(L=(1152,372)),front=dict(L=(1133,362))),
 screen_up=pt([.30,.52,1.53],.5,nose=dict(L=(995,98),R=(440,92)),front=dict(L=(1250,128))),
 fog=pt([2.12,.70,.42],nose=dict(L=(1262,1017),R=(128,1015)),front=dict(L=(858,907))),
 tl_apex=pt([-2.1,.62,1.05],tail=dict(L=(127,436),R=(1212,464)),rear=dict(L=(905,415))),
 tl_in=pt([-2.33,.50,.76],tail=dict(L=(285,718),R=(1055,722)),rear=dict(L=(1165,655))),
 tl_out=pt([-1.95,.88,.95],tail=dict(L=(47,553)),rear=dict(L=(707,520)),side=dict(L=(1662,362))),
 tl_low=pt([-2.1,.84,.78],tail=dict(L=(55,646)),rear=dict(L=(772,645)),side=dict(L=(1695,433))),
 tbadge=pt([-2.33,0,.98],tail=dict(L=(666,603)),rear=dict(L=(1419,490))),
 refl_o=pt([-2.2,.74,.42],tail=dict(L=(133,1070),R=(1200,1090)),rear=dict(L=(1012,1040))),
 refl_i=pt([-2.33,.58,.40],tail=dict(L=(257,1092),R=(1077,1110)),rear=dict(L=(1130,1008))),
 rw_lo=pt([-2.1,.60,1.03],.7,tail=dict(L=(165,466),R=(1204,463)),rear=dict(L=(972,432))),
 hdl_f=pt([-.12,.95,.94],side=dict(L=(866,385)),front=dict(L=(1510,380)),rear=dict(L=(240,362))),
 hdl_r=pt([-.98,.95,.97],side=dict(L=(1306,366)),front=dict(L=(1633,318)),rear=dict(L=(437,412))),
 q_tip=pt([-1.5,.78,1.12],side=dict(L=(1552,288)),rear=dict(L=(668,355)),front=dict(L=(1655,240))),
 a_foot=pt([1.0,.86,1.04],side=dict(L=(430,308)),front=dict(L=(1238,367))),
 fuel=pt([-1.7,.93,.82],side=dict(L=(1587,428)),rear=dict(L=(620,577))),
 mirror=pt([.75,1.03,1.13],.6,nose=dict(L=(1250,287),R=(186,283)),front=dict(L=(1462,303)),rear=dict(L=(80,232))))
json.dump(dict(source='US government photographs, NHTSA crash test 6602 (2009 Toyota Venza, side impact, 2009): undamaged views. Kept out of the repository.',same_zoom=[],centre=3,bend=.03,photos=ph,points=pts),open('photos.json','w'))
O=dict(front=[[(940,1030),(800,1033),(650,1028),(500,1015),(370,985),(250,955),(165,918)],[(110,860),(82,805),(72,740),(72,660),(83,600)],[(240,405),(320,365),(430,325),(480,285),(550,230),(620,185),(700,145),(790,112),(850,97),(900,88)],[(1000,76),(1100,70),(1200,69),(1300,73),(1400,82),(1500,98),(1570,115),(1620,150),(1660,200),(1700,262)],[(1300,830),(1400,765),(1500,700)]],
 side=[[(440,718),(700,722),(900,728),(1100,733),(1240,740)],[(470,232),(540,190),(600,150),(660,118),(720,95),(780,78),(850,68),(950,62),(1050,62),(1150,66),(1250,73),(1350,82),(1450,95),(1530,112),(1600,133)],[(1630,205),(1700,280),(1745,300),(1765,340)],[(1772,450),(1790,500),(1795,560),(1790,620),(1775,680),(1750,712)],[(1700,722),(1610,728)]],
 rear=[[(690,1030),(730,1060),(800,1085),(880,1094),(1000,1095),(1120,1085),(1250,1055),(1380,1010),(1480,950),(1560,870),(1585,810)],[(1590,740),(1592,680),(1580,600),(1568,540),(1565,450),(1555,390),(1525,335)],[(1520,335),(1440,235),(1365,150)],[(1360,115),(1280,90),(1200,72),(1100,55),(1000,42),(900,33),(800,28),(700,22),(600,21),(500,27),(400,40),(330,55),(290,72),(240,110),(190,155)],[(200,640),(300,725),(400,810)]])
json.dump({k:[[p(k,*q) for q in s] for s in v] for k,v in O.items()},open('outline.json','w'))
json.dump(dict(axle=1.386,track=[.8155,.818],radius=.370,high=.12,rim=.262,face=.11,size=dict(length=4.804,front=2.33,rear=-2.474,half_width=.9505),on_skin=['lamp_in','lamp_tip','badge','grl_up','grl_lo','screen_lo','tl_apex','tl_in','tl_out','tl_low','tbadge','refl_o','refl_i','rw_lo','q_tip','a_foot','fuel']),open('car.json','w'))
