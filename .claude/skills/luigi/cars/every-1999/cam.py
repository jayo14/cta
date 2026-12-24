# Finds where the three photos were taken from, and the landmarks they share. Forward +x, left +y, up +z; x=0 midway between the axles, ground z=0; metres.
# Sizes: Suzuki Every van DA52V high roof: 3395 x 1475 x 1870, wheelbase 2350, track 1290, tyres 145R12 (542 mm across, hub about 262 up under load), rim 12 inch.
import json,numpy as np; from scipy.optimize import least_squares
AX,TR,R,RIM=1.175,.645,.262,.1695; SIZE={'side':(1200,900),'fl':(1200,900),'rl':(1200,900)}
def rot(yaw,pitch,roll):
    f=np.array([np.cos(pitch)*np.cos(yaw),np.cos(pitch)*np.sin(yaw),np.sin(pitch)]); r=np.array([np.sin(yaw),-np.cos(yaw),0]); u=np.cross(r,f); c,s=np.cos(roll),np.sin(roll); return np.array([c*r+s*u,-s*r+c*u,f])
def project(k,P):
    q=(np.atleast_2d(P)-k[:3])@rot(*k[3:6]).T; u=q[:,:2]/q[:,2:]; u=u*(1+k[9]*(u**2).sum(1,keepdims=True)); return np.c_[k[7]+k[6]*u[:,0],k[8]-k[6]*u[:,1]]
def ray(k,uv):
    uv=np.atleast_2d(uv).astype(float); q=np.c_[(uv[:,0]-k[7])/k[6],-(uv[:,1]-k[8])/k[6]]; u=q
    for _ in range(12): u=q/(1+k[9]*(u**2).sum(1,keepdims=True))                        # straighten what the lens bent
    d=np.c_[u,np.ones(len(u))]@rot(*k[3:6]); return k[:3],d/np.linalg.norm(d,axis=1,keepdims=True)
def on(k,uv,axis,v): o,d=ray(k,uv); return o+d*((v-o[axis])/d[:,axis])[:,None]
# rim edge left/right/top/bottom, hub, where the tyre meets the floor
WH={'side':{'f':((87,201,645,758),(147,701),782),'r':((876,988,641,756),(930,698),781)},'fl':{'f':((783,835,644,816),(808,727),862),'r':(None,(990,522),581)},'rl':{'r':((388,431,693,832),(403,761),868),'f':((216.5,230,541,620),(223,577),634)}}
# name: (first guess, {photo: (left pixel, right pixel or None)}, sigma px)
L={
 'fend':((.95,.7,1.12),{'side':((174,393),None),'fl':((829,263),None)},3),'lampBO':((1.45,.65,.68),{'side':((63,561),None),'fl':((767,547),None)},4),
 'lampBI':((1.6,.4,.68),{'fl':((568,535),(279,503))},3),'bonB':((1.6,.4,.75),{'fl':((565,507),(279,480))},3),'grT':((1.65,.35,.55),{'fl':((545,592),(281,558))},4),'badge':((1.6,0,.85),{'fl':((401,459),None)},3),
 'rep':((1.2,.72,.8),{'side':((142,506),None),'fl':((825,437),None),'rl':((213,451),None)},3),'doorF':((1.1,.72,.57),{'side':((170,583),None),'fl':((839,542),None)},3),'bumT':((1.4,.7,.5),{'side':((71,610),None),'fl':((786,613),None)},4),
 'hF':((.25,.73,.9),{'side':((446,470),None),'fl':((930,366),None),'rl':((252,441),None)},4),'hS':((-.05,.73,.87),{'side':((550,481),None),'fl':((947,374),None),'rl':((274,458),None)},4),
 'seamT':((-.8,.65,1.6),{'side':((802,240),None),'rl':((381,200),None)},4),'railF':((-.87,.73,.88),{'side':((825,482),None),'rl':((343,487),None),'fl':((988,372),None)},4),'railR':((-1.7,.72,.88),{'side':((1098,480),None),'rl':((472,524),None)},3),
 'gutR':((-1.5,.65,1.6),{'side':((1030,235),None),'rl':((507,137),None)},4),'tlTO':((-1.7,.72,1.03),{'side':((1100,431),None),'rl':((476,453),None)},3),'tlBO':((-1.7,.72,.68),{'side':((1098,548),None),'rl':((476,629),None)},3),
 'rwT':((-1.6,.5,1.55),{'rl':((558,153),(903,189))},8),'rwB':((-1.75,.6,1.15),{'rl':((543,387),(945,373))},7),'tgS':((-1.8,.6,.85),{'rl':((543,521),(957,474))},3),'gar':((-1.8,.33,.8),{'rl':((679,516),(887,491))},3),'tgB':((-1.8,.6,.5),{'rl':((557,670),(951,588))},4),
 'sill':((-.8,.7,.3),{'side':((806,680),None),'rl':((371,697),None)},4),'wsT':((.4,.55,1.65),{'fl':((813,78),(422,131))},9),
}
G={'side':[-.05,4.3,1.1,-np.pi/2,0,0,1000],'fl':[3.6,1.3,1.5,np.pi+.25,-.1,0,850],'rl':[-3.8,1.4,1.5,-.3,-.1,0,850]}
import os; FS=float(os.environ.get('FS',832)); OUTJ=os.environ.get('CAMS','cams.json')
V=list(G); N=list(L); nv=len(V)*9
if __name__=='__main__':
    x0=np.r_[np.concatenate([np.r_[G[v],SIZE[v][0]/2,SIZE[v][1]/2] for v in V]),0,.03,np.concatenate([L[n][0] for n in N])]
    def split(x): return {v:np.r_[x[i*9:i*9+9],x[nv]] for i,v in enumerate(V)},x[nv+1],{n:x[nv+2+3*i:nv+5+3*i] for i,n in enumerate(N)}
    A=np.linspace(0,2*np.pi,73)
    def res(x,full=False):
        K,face,P=split(x); out=[]; tag=[]
        def put(n,v,e,s): out.extend(e/s); tag.append((n,v,e))
        for v,w in WH.items():
            for a,(ext,hub,g) in w.items():
                cx=AX if a=='f' else -AX; y=TR+face
                if ext: q=project(K[v],np.c_[cx+RIM*np.cos(A),0*A+y,R+RIM*np.sin(A)]); put('rim'+a,v,np.array([q[:,0].min(),q[:,0].max(),q[:,1].min(),q[:,1].max()])-ext,2.5)
                put('hub'+a,v,project(K[v],[cx,y-.02,R])[0]-hub,4); put('floor'+a,v,project(K[v],[cx,y+.02,.004])[0][1:]-g,5)
        for n in N:
            _,ob,s=L[n]
            for v,(l,r) in ob.items():
                put(n,v,project(K[v],P[n])[0]-l,s)
                if r is not None: put(n,v+"'",project(K[v],P[n]*[1,-1,1])[0]-r,s)
        if full: return tag
        out+=[P['badge'][1]/.002,x[nv]/.05,(face-.03)/.03]
        for n in N: out.extend((P[n]-L[n][0])/.25)
        for v in V: k=K[v]; out+=[(k[7]-600)/25,(k[8]-450)/25,k[5]/.03,(k[6]-(FS if v=='side' else 971))/12]
        return np.array(out)
    r=least_squares(res,x0,loss='soft_l1',x_scale='jac',max_nfev=300); K,face,P=split(r.x); T=res(r.x,True)
    for v in V: e=np.concatenate([t[2] for t in T if t[1].rstrip("'")==v]); print(v,'rms px %.1f'%np.sqrt((e**2).mean()),np.round(K[v],3).tolist())
    print('face %.3f'%face)
    for t in T:
        if np.abs(t[2]).max()>5: print('  off',t[0],t[1],np.round(t[2],1))
    for n in N: print(n,np.round(P[n],3).tolist())
    json.dump({'cam':{v:K[v].tolist() for v in V},'pts':{n:P[n].tolist() for n in N}},open(OUTJ,'w'),indent=0)
