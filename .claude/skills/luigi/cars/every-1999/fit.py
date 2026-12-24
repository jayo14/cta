# Fits the skin to the outlines traced in the three photos and to the landmarks of cam.py.
import json,numpy as np; from scipy.optimize import least_squares; from scipy.spatial import cKDTree; from cam import project; from skin import *
import os; C=json.load(open(os.environ.get('CAMS','cams.json'))); K={v:np.array(k) for v,k in C['cam'].items()}
O={'side':[(60,484),(62,465),(72,454),(81.5,445),(100,426),(125,408),(147,393),(160,380),(181,359),(205,338),(220,320),(235,309),(260,289),(281,272),(303,259),(318,249),(339,238.5),(362,229),(389,222),(420,218.5),(458,216),(501,213.5),(580,212.5),(640,210.5),(700,208.8),(800,205.8),(900,203.8),(979,203.8),(1002,205.4),(1014,210),(1027,220),(1037,230),(1056,253),(1075,284),(1093,322),(1106,361),(1114,395),(1118,426)],
 'fl':[(209,377),(220,358),(240,333),(260,311),(276,299),(295,271),(320,242.5),(340,219),(360,199),(376,177),(395,153),(417,135),(436,121),(454,106.5),(479,92.5),(514,80),(545,71),(582,63),(620,57),(660,50),(702,44.5),(753,41.3),(799,41.3),(828,44.5),(844,51),(876,72),(908,96),(940,122),(963,141),(978,157),(990,178),(1003,217),(1010,256),(1015,298),(1016,352),(1015,385)],
 'rl':[(208,462),(209,435),(260,256),(280,236),(301,220),(322,203),(345,188),(368,173),(392,157.6),(419,141),(443,127),(468,112),(495,97),(522,83),(537,76),(556,70.6),(580,68.5),(634,70.3),(680,75),(727,81),(759,87),(790,95),(821,103.8),(852,115),(871,125),(884,137.5),(895,155),(909,181),(923,212.5),(937,250),(949,294),(960,340),(967,381),(970,418)]}
ON=['fend','lampBO','bonB','badge','rep','doorF','bumT','hF','hS','seamT','railF','railR','gutR','tlTO','tlBO','rwT','rwB','tgS','tgB','sill','wsT']; LP=np.array([C['pts'][n] for n in ON])
ns,nv=np.linspace(0,LEN,90),np.r_[np.linspace(.62,ZE,36),ZE+KR*np.linspace(.04,1,18)]; G=np.stack(np.meshgrid(ns,nv,indexing='ij'),-1).reshape(-1,2); G2=np.stack(np.meshgrid(ns,np.linspace(.3,.62,8),indexing='ij'),-1).reshape(-1,2)
N={}
for v,p in O.items():
    p=np.array(p,float); t=np.gradient(p,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); N[v]=(p,t,np.c_[t[:,1],-t[:,0]])      # traced clockwise in the image: outward is to the left of travel
def sil(P):
    e={}
    for v,(p,t,n) in N.items():
        q=project(K[v],P); a=q@n.T-(p*n).sum(1); b=np.abs(q@t.T-(p*t).sum(1)); a[(b>14)|(np.abs(a)>90)]=-90; j=np.argsort(-a,0)[:1]; e[v]=np.take_along_axis(a,j,0).mean(0)
    return e
x0=pack(P0); Q=float(os.environ.get('Q',2))
def res(x,full=False):
    p=unpack(x); f=Skin(p); P=f(G); A=np.r_[P,P*[1,-1,1]]; e=sil(A); d=cKDTree(np.r_[P,f(G2)]).query(LP)[0]
    if full: return e,d
    o=[np.clip(q,-60,60)/2.5 for q in e.values()]+[np.maximum(d-.012,0)/.006]
    for k,s,z in(('xf',.12,ZF),('xb',.10,ZB),('w',.08,ZW)): g=np.diff(p[k])/np.diff(z); o.append(np.diff(g)/(6*Q if k=='xf' else 1.2)); o.append((p[k]-P0[k])/s)
    for k,s in(('af',.10*Q),('nf',1.5*Q),('ab',.06*Q),('nb',.8*Q),('h',[.02,.03,.03]),('sp',.2),('bow',.012),('wt',.35)): o.append((p[k]-P0[k])/s)
    for k in('af','nf','ab','nb'): o.append(np.diff(p[k])/(.08*Q if k[0]=='a' else 1.*Q))
    return np.concatenate(o)
lo,hi=x0-1.,x0+1.; i=0
for k in KEYS:
    n=len(P0[k]); 
    if k[0]=='n': lo[i:i+n],hi[i:i+n]=2.05,9.
    if k in('af','ab'): lo[i:i+n],hi[i:i+n]=.05,.6
    if k=='wt': lo[i:i+n],hi[i:i+n]=.4,3
    if k=='bow': lo[i],hi[i]=0,.04
    i+=n
r=least_squares(res,x0,bounds=(lo,hi),loss='soft_l1',f_scale=2,x_scale=np.maximum(np.abs(x0)*.1,.02),diff_step=1e-3,max_nfev=40); e,d=res(r.x,True); p=unpack(r.x)
for v in e: k=K[v]; mm=np.linalg.norm(k[:3]-[0,.4,1])/k[6]*1000; print(v,'outline mean %.0f max %.0f mm'%(np.abs(e[v]).mean()*mm,np.abs(e[v]).max()*mm),np.round(e[v]).astype(int).tolist())
print('landmarks off the skin, mm:',{n:round(q*1000) for n,q in zip(ON,d) if q>.02}); [print(k,np.round(p[k],3).tolist()) for k in KEYS]
json.dump({k:v.tolist() for k,v in p.items()},open(os.environ.get('SKIN','skin.json'),'w'))
