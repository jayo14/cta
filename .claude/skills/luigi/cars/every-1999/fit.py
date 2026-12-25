# Fits the skin to the outlines traced in the three photos and to the landmarks of cam.py.
import json,numpy as np; from scipy.optimize import least_squares; import cam; from cam import ray; from skin import *
import os; C=json.load(open(os.environ.get('CAMS','cams.json'))); K={v:np.array(k) for v,k in C['cam'].items()}
O={'side':[(60,484),(62,465),(72,454),(81.5,445),(100,426),(125,408),(147,393),(160,380),(181,359),(205,338),(220,320),(235,309),(260,289),(281,272),(303,259),(318,249),(339,238.5),(362,229),(389,222),(420,218.5),(458,216),(501,213.5),(580,212.5),(640,210.5),(700,208.8),(800,205.8),(900,203.8),(979,203.8),(1002,205.4),(1014,210),(1027,220),(1037,230),(1056,253),(1075,284),(1093,322),(1106,361),(1114,395),(1118,426)],
 'fl':[(209,377),(220,358),(240,333),(260,311),(276,299),(295,271),(320,242.5),(340,219),(360,199),(376,177),(395,153),(417,135),(436,121),(454,106.5),(479,92.5),(514,80),(545,71),(582,63),(620,57),(660,50),(702,44.5),(753,41.3),(799,41.3),(828,44.5),(844,51),(876,72),(908,96),(940,122),(963,141),(978,157),(990,178),(1003,217),(1010,256),(1015,298),(1016,352),(1015,385)],
 'rl':[(208,462),(209,435),(260,256),(280,236),(301,220),(322,203),(345,188),(368,173),(392,157.6),(419,141),(443,127),(468,112),(495,97),(522,83),(537,76),(556,70.6),(580,68.5),(634,70.3),(680,75),(727,81),(759,87),(790,95),(821,103.8),(852,115),(871,125),(884,137.5),(895,155),(909,181),(923,212.5),(937,250),(949,294),(960,340),(967,381),(970,418)]}
ON=['fend','lampBO','bonB','badge','rep','doorF','bumT','hF','hS','seamT','railF','railR','gutR','tlTO','tlBO','rwT','rwB','tgS','tgB','sill','wsT','wsB']
def rays(K): return {v:ray(K[v],np.array(p,float)) for v,p in O.items()}
T=np.linspace(1.2,6.8,113)
def touch(f,R):
    """How far each traced sight line passes from the body, in metres: positive outside, negative when it cuts in. Zero means the outline fits."""
    out={}
    for v,(o,d) in R.items():
        P=o+d[:,None]*T[:,None]; q=f.d(P[...,0],np.abs(P[...,1]),P[...,2]); i=np.clip(q.argmin(1),1,len(T)-2); r=np.arange(len(d)); t=T[i]; h=T[1]-T[0]
        for _ in range(3):
            g=t[:,None]+h*np.linspace(-1,1,9); P=o+d[:,None]*g[...,None]; q=f.d(P[...,0],np.abs(P[...,1]),P[...,2]); j=np.clip(q.argmin(1),1,7); a,b,c=q[r,j-1],q[r,j],q[r,j+1]; t=g[r,j]; h/=4
        out[v]=b-(a-c)**2/np.maximum(8*(a-2*b+c),1e-9)*(np.abs(a-c)<4*np.abs(a-2*b+c)+1e-12)
    return out
# The cameras, the shared landmarks and the body are solved together: one photo alone cannot tell a big nose from a near one.
start=np.r_[np.concatenate([np.array(C['cam'][v])[:9] for v in cam.V]),C['cam']['side'][9],C['face'],np.concatenate([C['pts'][n] for n in cam.N])]; nk=len(start); x0=np.r_[pack(P0),start]
def res(x,full=False):
    p=unpack(x); f=Skin(p); K,_,Q=cam.split(x[-nk:]); LP=np.array([Q[n] for n in ON]); e=touch(f,rays(K)); d=np.abs(f.d(*LP.T))
    if full: return e,d
    o=[np.clip(q,-.15,.15)/.006 for q in e.values()]+[np.maximum(d-.006,0)/.008]
    for k,s,z,c in(('xf',.12,ZF,8.),('xb',.10,ZB,1.),('w',.08,ZW,.8)): g=np.diff(p[k])/np.diff(z); o.append(np.diff(g)/c); o.append((p[k]-P0[k])/s)
    for k,s in(('cf',.04),('cb',.03),('rf',.06),('rb',.04),('h',.03),('cr',.02),('rr',.05),('bow',.02)): o.append((p[k]-P0[k])/s)
    o.append([(max(p['h'])-1.868)/.004])                                    # factory height
    o.append(cam.res(x[-nk:])); return np.concatenate(o)
lo,hi=x0-1.,x0+1.; lo[-nk:],hi[-nk:]=-np.inf,np.inf; i=0
for k in KEYS:
    n=len(P0[k])
    if k[0]=='r': lo[i:i+n],hi[i:i+n]=.03,.40
    if k in('cf','cb','cr','bow'): lo[i:i+n],hi[i:i+n]=0,.25
    i+=n
r=least_squares(res,x0,bounds=(lo,hi),loss='soft_l1',f_scale=2,x_scale=np.maximum(np.abs(x0)*.1,.02),diff_step=2e-3,max_nfev=25); e,d=res(r.x,True); p=unpack(r.x)
for v in e: print(v,'outline mean %.0f max %.0f mm'%(np.abs(e[v]).mean()*1000,np.abs(e[v]).max()*1000),np.round(e[v]*1000).astype(int).tolist())
print('landmarks off the skin, mm:',{n:round(q*1000) for n,q in zip(ON,d) if q>.02}); [print(k,np.round(p[k],3).tolist()) for k in KEYS]
K,face,Q=cam.split(r.x[-nk:]); G=cam.res(r.x[-nk:],True); print('landmark px off:',{v:round(float(np.sqrt(np.mean(np.concatenate([t[2] for t in G if t[1].rstrip("'")==v])**2))),1) for v in K})
[print('  off',t[0],t[1],np.round(t[2],1).tolist()) for t in G if np.abs(t[2]).max()>7]; [print(v,np.round(K[v],3).tolist()) for v in K]
json.dump({'cam':{v:K[v].tolist() for v in K},'pts':{n:Q[n].tolist() for n in Q},'face':float(face)},open('cams_fit.json','w'),indent=0)
json.dump({k:v.tolist() for k,v in p.items()},open(os.environ.get('SKIN','skin.json'),'w'))
