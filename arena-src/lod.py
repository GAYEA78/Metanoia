import numpy as np,json,packs,rt,fast_simplification as fs
from scipy.spatial import cKDTree
d=np.load('soldier.npz');V,T,M,W,N,A=[d[k] for k in 'VTMWNA'];key=np.round(V*4000).astype(int);_,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);v=V[f].astype(np.float32);t=inv.ravel()[T];t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
p,q=fs.simplify(v,t.astype(np.int32),target_reduction=1-9500/len(t));p=p.astype(float);q=np.asarray(q)
# chaque triangle garde la matière de la surface d'origine : sommets dédoublés
c0=V[T].mean(1);fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-12);fm=M[T[:,0]];K=cKDTree(np.c_[c0,fn*.02]);qn=np.cross(p[q[:,1]]-p[q[:,0]],p[q[:,2]]-p[q[:,0]]);qn/=np.maximum(np.linalg.norm(qn,axis=1,keepdims=True),1e-12);m=fm[K.query(np.c_[p[q].mean(1),qn*.02])[1]]
KV=cKDTree(V);nn=KV.query(p)[1];nr=rt.normals(p,q);P=p[q].reshape(-1,3);I=q.ravel();packs.pack(P,np.arange(len(P)).reshape(-1,3),np.repeat(m,3),W[nn][I],nr[I],A[nn][I],json.loads(str(d['J'])),'manlo.bin.gz')
