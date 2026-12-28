import numpy as np, bpy, os
S=os.environ.get('PLOT','.')+'/'
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
def iris(N=1024):
    yy,xx=np.mgrid[0:N,0:N]; e=np.stack([(xx+.5)/N-.5,.5-(yy+.5)/N],-1); r=np.hypot(e[...,0],e[...,1])*2; a=np.arctan2(e[...,1],e[...,0]); f=.5+.5*np.sin(a*61+3*np.sin(a*17)); g=.5+.5*np.sin(a*23+np.sin(a*7)*3); c=np.array([.015,.0062,.0035])*((1.25-.95*sm(.26,.49,r))*(.62+.30*f*g+.25*g)*(1+.9*sm(.05,-.22,e[...,1])))[...,None]
    w=np.array([.52,.48,.45])*(1-.42*sm(.55,1.1,r))[...,None]; k=sm(.80,1.15,r)[...,None]*.5; w=w*(1-k)+np.array([.42,.20,.17])*k; t=sm(.470,.505,r)[...,None]; c=c*(1-t)+w*t; t=sm(.195,.225,r)[...,None]; c=.0025*(1-t)+c*t; c*=(1-.60*sm(.03,.22,e[...,1]))[...,None]; gl=(sm(-.105,-.085,e[...,0])*sm(-.012,-.032,e[...,0])*sm(.055,.075,e[...,1])*sm(.165,.145,e[...,1])*(1-.5*(np.abs(e[...,0]+.058)<.004))+.35*sm(.05,.02,np.hypot(e[...,0]-.085,e[...,1]+.085)))[...,None]; c=c*(1-gl*.8)+gl*.62; im=bpy.data.images.new('iris',N,N,float_buffer=False); im.pixels.foreach_set(np.flipud(np.dstack([np.clip(c,0,1)**(1/2.2),np.ones((N,N))])).astype(np.float32).ravel()); im.pack(); return im
def build(mesh,mat,M,B,mode):
    out=[]; R=float(B['R']); im=iris(); V=M['V']
    for s,c,rim in((1,B['BL'],M['rims'][0]),(-1,B['BR'],M['rims'][1])):
        a=np.radians(np.linspace(0,78,14)); t=np.arange(48)/48*2*np.pi; d=[np.array([[0,0,1.]])]+[np.stack([np.sin(k)*np.cos(t),np.sin(k)*np.sin(t),np.full(48,np.cos(k))],1) for k in a[1:]]; u=[np.array([[.5,.5]])]+[np.stack([.5+.5*k/np.radians(60)*np.cos(t),.5+.5*k/np.radians(60)*np.sin(t)],1) for k in a[1:]]; d=np.concatenate(d); u=np.concatenate(u); d[:,2]+=.05*np.exp(-((np.arccos(np.clip(d[:,2],-1,1))/.44)**4)); F=[[0,1+i,1+(i+1)%48] for i in range(48)]
        for j in range(12): o=1+j*48; F+=[w for i in range(48) for w in([o+i,o+48+i,o+48+(i+1)%48],[o+i,o+48+(i+1)%48,o+(i+1)%48])]
        m=mat('eye',(.6,.58,.56) if mode=='clay' else (.5,.5,.5),.35,coat=.45,spec=.08)
        if mode!='clay': k=m.node_tree.nodes; tx=k.new('ShaderNodeTexImage'); tx.image=im; m.node_tree.links.new(tx.outputs[0],k['Principled BSDF'].inputs['Base Color'])
        out.append(mesh('eye',(c+R*d)/100,F,m,u)); q=V[rim]; n=len(q); mid=c; back=q+(mid-q)/np.linalg.norm(mid-q,axis=1,keepdims=True)*1.5; X=np.r_[q,back]/100; F=[w for i in range(n) for w in([i,(i+1)%n,n+(i+1)%n],[i,n+(i+1)%n,n+i])]; F=F+[f[::-1] for f in F]; out.append(mesh('lid',X,[f for f in F[:len(F)//2]],mat('lid',(.42,.42,.43) if mode=='clay' else (.20,.085,.06),.4)))
    return out
