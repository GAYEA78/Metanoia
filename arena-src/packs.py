# Sommets : x y z (i16, 1/16000 m), bras os1 os2 os3, poids, normale, matière, occlusion → 20 octets ; indices u32
import numpy as np,json,gzip,struct
def pack(V,T,M,W,N,A,J,out,meta={},G=None):
    V=np.asarray(V);key=np.c_[np.round(V*8000),np.round(N*12),M[:,None],(np.zeros((len(V),1)) if W is None or G is None else G[:,None])].astype(int);_,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);T=inv.ravel()[T];T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])];V,M,N,A=V[f],M[f],N[f],A[f];n=len(V)
    b=np.zeros((n,20),np.uint8);b[:,:6]=np.round(V*16000).astype('<i2').view(np.uint8).reshape(n,6)
    if W is not None:
        W=W[f];o=np.argsort(-W,1)[:,:3];w=np.take_along_axis(W,o,1);w=w/w.sum(1,keepdims=True);q=np.round(w*255).astype(int);q[:,0]+=255-q.sum(1);b[:,6]=M;b[:,7]=np.round(A*255);b[:,8:11]=o;b[:,12:15]=q
    else: b[:,6]=M;b[:,7]=np.round(A*255)
    b[:,16:19]=np.round(N*127).astype(np.int8).view(np.uint8)
    # ordre des triangles : voisins ensemble, pour mieux compresser
    o=np.argsort(T.min(1),kind='stable');T=T[o];col=b.T.tobytes() # par colonnes
    d=np.diff(np.r_[0,T.ravel()]).astype('<i4');z=((d<<1)^(d>>31)).astype('<u4').view(np.uint8).reshape(-1,4).T.tobytes()
    h=json.dumps({**meta,'n':n,'t':len(T),'j':J}).encode();raw=struct.pack('<I',len(h))+h+col+z;open(out,'wb').write(gzip.compress(raw,9,mtime=0));print(out,n,'sommets',len(T),'triangles',len(gzip.compress(raw,9))//1024,'Ko')
if __name__=='__main__':
    d=np.load('soldier.npz');pack(d['V'],d['T'],d['M'],d['W'],d['N'],d['A'],json.loads(str(d['J'])),'man.bin.gz')
