import numpy as np,json,rt,sys
import soldier as S,gun
from PIL import Image
u=lambda v:np.array(v,float)/np.linalg.norm(v)
def frame(f,k): # colonnes : doigts, paume, axe des phalanges
    f=u(f);k=np.array(k,float);k=u(k-f*(k@f));return np.c_[f,np.cross(k,f),k]
def arm(side,ang,th,F,K,at,elbow,len_=.27):
    s='.'+side;iu,P,T=S.hand_mesh(side,ang,th,.0032,.12);w=S.head('wrist'+s);k=S.head('finger2-1'+s)-S.head('finger5-1'+s);f=S.head('finger3-1'+s)-w;c=(S.head('finger2-1'+s)+S.head('finger5-1'+s))/2
    A=frame(f,k);B=frame(F,K);R=B@A.T;X=(P-c)@R.T+at;wr=(w-c)@R.T+at;out=[(X,T,4)]
    # le poignet plie : la manche part du poignet vers le coude
    d=u(np.array(elbow)-wr);x=u(np.cross(d,[0,1,0]));z=np.cross(d,x);n=40;R_=[];rng=np.random.RandomState(3 if side=='L' else 5);ph=rng.uniform(0,6.28,(6,2))
    ts=[-.012,-.008,.0,.018,.022]+list(np.linspace(.024,len_,34))
    def ringz(ts,rad,m):
        R_=[]
        for t in ts:
            for q in range(n):
                a=2*np.pi*q/n;r=rad(t,a);R_.append(wr+d*t+x*np.cos(a)*r*1.0+z*np.sin(a)*r*.86)
        T_=[t for i in range(len(ts)-1) for q in range(n) for t in ([i*n+q,i*n+(q+1)%n,(i+1)*n+q],[i*n+(q+1)%n,(i+1)*n+(q+1)%n,(i+1)*n+q])];out.append((np.array(R_),np.array(T_),m))
    ringz([-.020,-.016,.030,.034],lambda t,a:.0335 if -.018<t<.032 else .0300,4) # gant, manchette serrée
    fold=lambda t,a:sum(np.sin(a*(1+i%3)+ph[i,0]+t*(38+17*i))*np.cos(t*(60+22*i)+ph[i,1]) for i in range(6))/6
    ringz(list(np.linspace(.022,len_,44)),lambda t,a:(.037+.014*np.clip((t-.02)/.2,0,1)+.0035*np.exp(-((t-.03)/.012)**2))+fold(t,a)*.0062*np.clip((t-.02)/.03,.2,1),5)
    return out
TH=eval(sys.argv[1]) if len(sys.argv)>1 else (.30,.12,.2)
def build():
    grip=np.array([0,-.066,-.040]);up=(0,.94,.36)
    r=arm('R',(.95,1.25,.75),(.55,.35,.45),(.22,-.0,1),up,grip+[-.030,.004,.022],(-.17,-.24,-.33))
    l=arm('L',(.42,.62,.5),TH,(-1,.05,.12),(.10,.0,1),np.array([.016,-.040,.262]),(.24,-.25,-.02))
    return r,l
if __name__=='__main__':
    r,l=build();P=[*gun.parts,*r,*l];V=np.vstack([p[0] for p in P]);o=np.cumsum([0]+[len(p[0]) for p in P]);T=np.vstack([p[1]+k for p,k in zip(P,o)]);M=np.concatenate([np.full(len(p[0]),p[2]) for p in P])
    # sommets : arêtes vives pour l'arme, lissées pour le tissu
    gV=[];gT=[];gM=[];gN=[];gA=[];ofs=0;grp=[]
    for i,(v,t,m) in enumerate(P):
        fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);fl=np.linalg.norm(fn,axis=1,keepdims=True);t=t[fl[:,0]>1e-13];fn=fn[fl[:,0]>1e-13];fu=fn/np.linalg.norm(fn,axis=1,keepdims=True);lim=.5 if m<4 else -1
        by={};q=np.round(v*1e6).astype(int)
        for f,tr in enumerate(t):
            for c in tr: by.setdefault(tuple(q[c]),[]).append(f)
        N=np.zeros((len(t)*3,3))
        for f,tr in enumerate(t):
            for c in range(3): fs=by[tuple(q[tr[c]])];k=fu[fs]@fu[f]>lim;N[f*3+c]=fn[fs][k].sum(0)
        N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12);gV.append(v[t].reshape(-1,3));gN.append(N);gM.append(np.full(len(N),m));grp.append(np.full(len(N),1 if gun.MAG0<=i<gun.MAG1 else 0 if i<gun.NG else 2 if i<gun.NG+3 else 3))
    V=np.vstack(gV);N=np.vstack(gN);M=np.concatenate(gM);G=np.concatenate(grp);T=np.arange(len(V)).reshape(-1,3);rt.setup(V[T]);A=.18+.82*rt.ao(V,N,220,.06,.0012)
    np.savez('fp.npz',V=V,N=N,M=M,A=A,G=G,T=T);import packs
    W=np.zeros((len(V),16));W[np.arange(len(V)),G]=1;packs.pack(V,T,M,W,N,A,{},'rifle.bin.gz',G=G,meta={'grip':[0,-.066,-.04],'hand':[.016,-.04,.262]})
    s=(G==0);print(len(T))
    col=np.array([[.42,.44,.46],[.15,.16,.17],[.3,.31,.33],[.3,.8,.9],[.2,.2,.21],[.45,.44,.38],[.1,.2,.3]])[M]
    eye=np.array([.155,.175,-.42]) # œil par rapport à l'arme
    a=rt.view(V,T,col,eye,eye+[0,0,1],54,1280,720,A);b=rt.view(V,T,col,[.75,.0,.35],[0,-.03,.1],40,640,500,A);c=rt.view(V,T,col,[-.65,-.05,.05],[0,-.03,.05],40,640,500,A)
    I=Image.new('RGB',(1280,1220));I.paste(a,(0,0));I.paste(b,(0,720));I.paste(c,(640,720));I.save(sys.argv[2] if len(sys.argv)>2 else 'fp.png')
