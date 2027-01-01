import ctypes as C,numpy as np
L=C.CDLL('/home/claude/look/s/ray.so');f=np.ctypeslib.ndpointer(np.float32,flags='C');keep=[]
L.setup.argtypes=[f,C.c_int];L.ao.argtypes=[f,f,C.c_int,C.c_int,C.c_float,C.c_float,f];L.bake.argtypes=[f,f,C.c_int,C.c_int,f,f,f,C.c_int,f]
a=lambda x:np.ascontiguousarray(x,np.float32)
L.first.argtypes=[f,f,C.c_int,f]
def first(O,D): O,D=a(O),a(D);o=np.zeros(len(O),np.float32);L.first(O,D,len(O),o);return o
def setup(t): t=a(t).reshape(-1);keep.append(t);L.setup(t,len(t)//9)
def ao(P,N,rays=128,dist=.6,bias=.004): P,N=a(P),a(N);o=np.zeros(len(P),np.float32);L.ao(P,N,len(P),rays,dist,bias,o);return o
def bake(P,N,rays,alb,sun,sunc,b=3): P,N=a(P),a(N);o=np.zeros((len(P),4),np.float32);L.bake(P,N,len(P),rays,a(alb),a(sun),a(sunc),b,o);return o
def normals(V,T):
    n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);o=np.zeros_like(V)
    for k in range(3): np.add.at(o,T[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
# image de contrôle : normales + occlusion, caméra simple
def view(V,T,col,eye,at,fov,w,h,ao_=None):
    import math
    V=np.asarray(V,float);f_=np.array(at,float)-eye;f_/=np.linalg.norm(f_);r=np.cross(f_,[0,1,0]);r/=np.linalg.norm(r);u=np.cross(r,f_);q=V-np.array(eye);x,y,z=q@r,q@u,q@f_;k=h/2/math.tan(math.radians(fov/2));sx=w/2+x/z*k;sy=h/2-y/z*k
    N=normals(V,T);L_=np.array([.45,.75,.5]);L_/=np.linalg.norm(L_);sh=.35+.65*np.clip(N@L_,0,1)+.12*N[:,1]
    if ao_ is not None: sh=sh*ao_
    C_=np.clip(col*sh[:,None],0,1);img=np.full((h,w,3),.78);Z=np.full((h,w),1e9);o=(z>.05)
    for t in T:
        if not o[t].all(): continue
        X,Y=sx[t],sy[t];d=(X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0])
        if d>=0: continue
        x0,x1=max(0,int(X.min())),min(w-1,int(X.max())+1);y0,y1=max(0,int(Y.min())),min(h-1,int(Y.max())+1)
        if x1<x0 or y1<y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5);a_=((X[1]-gx)*(Y[2]-gy)-(X[2]-gx)*(Y[1]-gy))/d;b_=((X[2]-gx)*(Y[0]-gy)-(X[0]-gx)*(Y[2]-gy))/d;c_=1-a_-b_;m=(a_>=0)&(b_>=0)&(c_>=0);zz=a_*z[t[0]]+b_*z[t[1]]+c_*z[t[2]];s=Z[y0:y1+1,x0:x1+1];m&=zz<s
        if m.any(): s[m]=zz[m];img[y0:y1+1,x0:x1+1][m]=(a_[...,None]*C_[t[0]]+b_[...,None]*C_[t[1]]+c_[...,None]*C_[t[2]])[m]
    from PIL import Image
    return Image.fromarray((np.clip(img,0,1)**.8*255).astype('uint8'))
