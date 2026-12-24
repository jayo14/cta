# Finds every camera and the landmarks they share. Car axes: forward +x, left +y, up +z; x=0 midway between the axles, ground z=0.
# Sizes: TVS Nigeria (King Deluxe Plus): length 2647, width 1329, height 1740, wheelbase 1990, rear track 1150, tyres 4.00-8.
import json,sys,numpy as np; from scipy.optimize import least_squares
WB,TR,R=1.99,.575,.205
SIZE={'left':(1767,1200),'fl':(1200,1270),'front':(1200,1564),'rear':(1200,1500)}
def rot(yaw,pitch,roll):
    f=np.array([np.cos(pitch)*np.cos(yaw),np.cos(pitch)*np.sin(yaw),np.sin(pitch)]); r=np.array([np.sin(yaw),-np.cos(yaw),0]); u=np.cross(r,f); c,s=np.cos(roll),np.sin(roll); return np.array([c*r+s*u,-s*r+c*u,f])
def project(k,P):
    q=(np.atleast_2d(P)-k[:3])@rot(*k[3:6]).T; return np.c_[k[7]+k[6]*q[:,0]/q[:,2],k[8]-k[6]*q[:,1]/q[:,2]]
def ray(k,uv):
    uv=np.atleast_2d(uv).astype(float); d=np.c_[(uv[:,0]-k[7])/k[6],-(uv[:,1]-k[8])/k[6],np.ones(len(uv))]@rot(*k[3:6]); return k[:3],d/np.linalg.norm(d,axis=1,keepdims=True)
def on(k,uv,axis,v):
    """Where the sight line of a pixel meets the plane x/y/z = v."""
    o,d=ray(k,uv); return o+d*((v-o[axis])/d[:,axis])[:,None]
# name: (first guess, {photo: (left pixel, right pixel or None)}, sigma px)
L={
 'fhub':((WB/2,.05,R),{'left':((162,1018),None),'fl':((218,1066),None)},3),'fbot':((WB/2,0,0),{'left':((156,1144),None),'front':((602,1472),None)},4),
 'rhub':((-WB/2,.61,R),{'left':((1423,1036),None),'fl':((1104,1064),None)},3),'rbot':((-WB/2,TR,0),{'rear':((128,1444),(1060,1444)),'front':((978,1258),(216,1258))},4),
 'fender':((1.2,0,.42),{'left':((36,879),None),'front':((600,1088),None)},5),
 'plateT':((.7,.62,1.02),{'left':((350,498),None),'fl':((725,426),None),'front':((1032,552),(166,560))},4),'plateB':((.7,.62,.9),{'left':((350,568),None),'fl':((725,506),None),'front':((1032,648),(166,650))},4),
 'visor':((.65,.55,1.6),{'fl':((718,43),None),'front':((1004,76),(192,76))},8),'post':((-.05,.6,.88),{'left':((832,591),None),'fl':((921,623),None)},4),
 'skirtF':((-.65,.62,.95),{'left':((1214,530),None),'fl':((1043,632),None)},4),'skirtR':((-1.3,.6,1.0),{'left':((1632,500),None),'rear':((72,644),(1106,638)),'fl':((1109,657),None)},5),
 'lampT':((-1.33,.5,.9),{'left':((1655,559),None),'rear':((162,708),(1007,702))},6),'lampB':((-1.36,.5,.68),{'left':((1668,705),None),'rear':((162,900),(1007,898))},6),
 'bumT':((-1.45,.66,.45),{'left':((1738,850),None),'rear':((30,1090),(1142,1088))},5),'bumB':((-1.45,.66,.36),{'left':((1738,909),None),'rear':((30,1160),(1142,1160))},5),
 'grB':((1.0,0,.68),{'front':((600,882),None),'fl':((225,706),None)},4),'grT':((.98,.2,.88),{'front':((774,716),(428,716)),'fl':((370,537),None)},4),
 'npT':((.95,.1,1.0),{'front':((688,616),(510,616)),'fl':((295,456),(170,464))},3),'npB':((.97,.1,.9),{'front':((688,700),(510,700)),'fl':((293,530),(166,539))},3),
 'bez':((.8,.58,.95),{'front':((1026,640),(172,650)),'fl':((704,507),None),'left':((336,582),None)},7),'wip':((.93,0,1.07),{'front':((598,562),None),'fl':((239,418),None),'left':((150,507),None)},4),
 'tab':((.6,.6,1.55),{'left':((400,156),None),'front':((1022,146),(164,160))},6),'foldK':((-1.15,.33,1.65),{'left':((1532,91),None),'rear':((328,98),(888,98))},8),'foldL':((-1.25,.33,1.55),{'left':((1586,166),None),'rear':((316,198),(890,196))},8),
}
G={'left':[0,6.3,1.0,-np.pi/2,-.03,0,3900,883,600],'fl':[4.2,2.6,1.0,np.pi+.6,0,0,1900,600,635],'front':[5,0,1.0,np.pi,0,0,2700,600,782],'rear':[-6,0,1.0,0,0,0,3600,600,750]}
V=list(G); N=list(L); C0=['fhub','fbot','fender','grB','wip']
if __name__=='__main__':
    x0=np.r_[np.concatenate([G[v] for v in V]),np.concatenate([L[n][0] for n in N])]
    def split(x): return {v:x[i*9:i*9+9] for i,v in enumerate(V)},{n:x[36+3*i:39+3*i] for i,n in enumerate(N)}
    def res(x,full=False):
        K,P=split(x); out=[]; tag=[]
        for n in N:
            _,ob,s=L[n]
            for v,(l,r) in ob.items():
                e=(project(K[v],P[n])[0]-l)/s; out+=list(e); tag.append((n,v,e*s))
                if r is not None: e=(project(K[v],P[n]*[1,-1,1])[0]-r)/s; out+=list(e); tag.append((n,v+"'",e*s))
        if full: return tag
        p=P; h=lambda a,b,s: out.append((a-b)/s)
        h(p['fhub'][0],WB/2,.001); h(p['rhub'][0],-WB/2,.001); h(p['fhub'][2],R,.004); h(p['rhub'][2],R,.004); h(p['rhub'][1],TR+.035,.012); h(p['fhub'][1],.04,.01)
        h(p['fbot'][0],WB/2,.004); h(p['fbot'][1],0,.004); h(p['fbot'][2],0,.002); h(p['rbot'][0],-WB/2,.01); h(p['rbot'][1],TR,.003); h(p['rbot'][2],0,.002)
        h(p['fender'][0]-p['bumT'][0],2.647,.012); h(p['bumT'][1],1.329/2,.01)
        for c in C0[2:]: h(p[c][1],0,.002)
        for n in N: out.extend((p[n]-L[n][0])/.25)
        for v in V: k=K[v]; w,ht=SIZE[v]; h(k[7],w/2,120); h(k[8],ht/2,120); h(k[5],0,.02); h(np.log(k[6]/G[v][6]),0,.5)
        return np.array(out)
    r=least_squares(res,x0,loss='soft_l1',x_scale='jac',max_nfev=400); K,P=split(r.x)
    for v in V: e=np.array([t[2] for t in res(r.x,True) if t[1].rstrip("'")==v]); print(v,'rms px %.1f'%np.sqrt((e**2).sum(1).mean()),np.round(K[v],3).tolist())
    for t in res(r.x,True):
        if np.hypot(*t[2])>8: print('  off',t[0],t[1],np.round(t[2],1))
    for n in N: print(n,np.round(P[n],3).tolist())
    json.dump({'cam':{v:K[v].tolist() for v in V},'pts':{n:P[n].tolist() for n in N}},open('cams.json','w'),indent=0)
