import sys;sys.path.insert(0,'/home/claude/look/w')
import numpy as np,json,mhlib,rt
from scipy.spatial import cKDTree
import scipy.sparse as sp
D='/home/claude/thirdparty/mh/makehuman/makehuman/data/'
V,U,F,FU,G=mhlib.base();V=mhlib.shape(V.copy(),eth=(.2,.6,.2),muscle=.75,ideal=.6,heavy=.1)
body=sorted({i for f,g in zip(F,G) if g=='body' for i in f});y0=V[body][:,1].min();V=(V-[0,y0,0])*.1;V[:,1]+=.028 # semelle
sk=json.load(open(D+'rigs/default.mhskel'));jn=sk['joints'];pt=lambda n:V[jn[n]].mean(0)
head=lambda b:pt(sk['bones'][b]['head']);tail=lambda b:pt(sk['bones'][b]['tail'])
W0=json.load(open(D+'rigs/default_weights.mhw'))['weights']
NB=16
def grp(b):
    s=7 if b.endswith('.R') else 4; l=10 if s==4 else 13
    if b.startswith(('upperarm','shoulder')): return s
    if b.startswith('lowerarm'): return s+1
    if b.startswith(('wrist','metacarpal','finger')): return s+2
    if b.startswith('upperleg'): return l
    if b.startswith('lowerleg'): return l+1
    if b.startswith(('foot','toe')): return l+2
    if b.startswith(('root','pelvis','spine05')): return 0
    if b.startswith(('spine04','spine03')): return 1
    if b.startswith(('spine02','spine01','clavicle','breast','neck01')): return 2
    return 3
W=np.zeros((len(V),NB))
for b,l in W0.items():
    for i,w in l: W[int(i),grp(b)]+=w
bw=W[body];bw/=np.maximum(bw.sum(1,keepdims=True),1e-9);bt=cKDTree(V[body])
def weights(P,k=4):
    d,i=bt.query(P,k);w=1/np.maximum(d,1e-4)**2;w/=w.sum(1,keepdims=True);return (bw[i]*w[...,None]).sum(1)
def part(sel):
    f=[x for x,g in zip(F,G) if sel(g,x)];u=sorted({i for x in f for i in x});m={v:k for k,v in enumerate(u)};return np.array(u),[[m[i] for i in x] for x in f]
def tri(q): return np.array([t for f in q for t in ([f[:3]] if len(f)==3 else [[f[0],f[1],f[2]],[f[0],f[2],f[3]]])])
def subdiv(P,T):
    e={};out=[];Q=list(P)
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in e: e[k]=len(Q);Q.append((Q[a]+Q[b])/2)
        return e[k]
    for a,b,c in T: x,y,z=mid(a,b),mid(b,c),mid(c,a);out+=[[a,x,z],[x,b,y],[z,y,c],[x,y,z]]
    return np.array(Q),np.array(out)
def lap(P,T,n,mask=None,k=.5):
    E=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);A=sp.coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(len(P),)*2).tocsr();A.data[:]=1;dg=np.asarray(A.sum(1)).ravel();m=(np.ones(len(P)) if mask is None else mask)[:,None]
    for _ in range(n): P=P+(A@P/np.maximum(dg,1)[:,None]-P)*k*m
    return P
parts=[] # (V,T,mat,W or None→calc)
def add(P,T,mat,w=None,ao=1): parts.append((np.asarray(P,float),np.asarray(T),mat,weights(P) if w is None else w))
one=lambda n,b:np.eye(NB)[np.full(n,b)]
def noise(P,f,s):
    r=np.random.RandomState(s);o=np.zeros(len(P))
    for _ in range(7): d=r.normal(size=3);o+=np.sin(P@d*f*r.uniform(.6,1.7)+r.uniform(0,6.28))
    return o/3.2
# --- combinaison de travail, à partir de l'enveloppe « tights »
iu,q=part(lambda g,f:g=='helper-tights');P=V[iu];T=tri(q);P,T=subdiv(P,T);hy=head('wrist.L');
wr=[head('wrist.L'),head('wrist.R')];el=[head('lowerarm01.L'),head('lowerarm01.R')]
w=weights(P);P=lap(P,T,5);N=rt.normals(P,T)
leg=w[:,10:16].sum(1);arm=w[:,[4,5,7,8]].sum(1);hand=w[:,[6,9]].sum(1);foot=w[:,[12,15]].sum(1);tor=w[:,0:3].sum(1)
loose=.010+.012*leg*np.clip((1.0-P[:,1])/.5,0,1)+.007*arm
# plis : marqués aux coudes, aux genoux, à la taille et au-dessus des bottes
near=lambda c,r:np.exp(-((P-c)**2).sum(1)/r**2)
cr=sum(near(head(b),.11) for b in ('lowerarm01.L','lowerarm01.R','lowerleg01.L','lowerleg01.R'))+np.exp(-((P[:,1]-.24)/.07)**2)*leg+np.exp(-((P[:,1]-1.02)/.06)**2)*tor
stretch=P*[1,2.6,1]
fold=noise(stretch,30,3)*(.0022+.0055*np.clip(cr,0,1))+noise(P,70,8)*.0008
P=P+N*(loose+fold)[:,None];P=lap(P,T,1)
keep=(P[:,1]>.215)&(hand<.55)&(P[:,1]<1.50)
T=T[keep[T].all(1)];add(P,T,0,w)
# --- mains gantées, doigts refermés
def rotm(a,t):
    a=a/np.linalg.norm(a);c,s=np.cos(t),np.sin(t);x,y,z=a;return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
Wd={b:dict((int(i),x) for i,x in l) for b,l in W0.items()}
def curl(P,ids,side,ang,thumb):
    P=P.copy();S='.'+side;idx={v:k for k,v in enumerate(ids)}
    k1,k2=head('finger2-1'+S),head('finger5-1'+S);ac=k2-k1;ac/=np.linalg.norm(ac) # axe des phalanges, de l'index à l'auriculaire
    w_=head('wrist'+S);fo=head('finger3-1'+S)-w_;pal=np.cross(ac,fo) # normale de la paume
    for f in range(1,6):
        nm=[f'finger{f}-{k}'+S for k in (1,2,3)];ch=list(nm);M=np.eye(4)
        for k,b in enumerate(nm):
            h=head(b);a=ac if f>1 else None
            if f==1: d=tail(nm[2])-head(nm[0]);a=np.cross(d,pal) if False else np.cross(fo,d)+.0*pal;a/=np.linalg.norm(a);t=thumb[k]
            else: t=ang[k]*(1+.06*(f-3))
            h4=(M@np.r_[h,1])[:3];a4=M[:3,:3]@a;R=rotm(a4,t)
            if f==1 and len(thumb)>3: R=rotm(M[:3,:3]@(fo/np.linalg.norm(fo)),thumb[3+k])@R
            X=np.eye(4);X[:3,:3]=R;X[:3,3]=h4-R@h4;M=X@M;ch[k]=(b,M.copy())
        acc=np.zeros((len(P),4,4));tw=np.zeros(len(P))
        for b,M in ch:
            for i,x in Wd[b].items():
                if i in idx: acc[idx[i]]+=x*M;tw[idx[i]]+=x
        s=tw>0;rest=1-np.clip(tw,0,1);A=acc+rest[:,None,None]*np.eye(4);H=np.c_[P,np.ones(len(P))];P[s]=np.einsum('nij,nj->ni',A[s],H[s])[:,:3]
    return P
def hand_mesh(side,ang,thumb,thick=.0028,lim=.25):
    b=6 if side=='L' else 9;iu,q=part(lambda g,f:g=='body' and W[f][:,b].mean()>lim);P=curl(V[iu],list(iu),side,ang,thumb);T=tri(q);P=lap(P,T,1,k=.3);return iu,P+rt.normals(P,T)*thick,T
if __name__=='__main__':
    for s in 'LR':
        iu,P,T=hand_mesh(s,(.75,.95,.6),(.25,.3,.3));add(P,T,1,bw[np.searchsorted(body,iu)])
    # manchettes
    for s,b in (('L',5),('R',8)):
        a,c=head('wrist.'+s),head('lowerarm01.'+s);d=(c-a)/np.linalg.norm(c-a);x=np.cross(d,[0,0,1]);x/=np.linalg.norm(x);z=np.cross(d,x);R=[];n=18
        for t,r in ((-.01,.036),(.0,.041),(.03,.043),(.05,.046),(.055,.040)):
            for k in range(n): u=2*np.pi*k/n;R.append(a+d*t+(x*np.cos(u)*.82+z*np.sin(u))*r)
        add(R,[[i*n+k,i*n+(k+1)%n,(i+1)*n+k] for i in range(4) for k in range(n)]+[[i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k] for i in range(4) for k in range(n)],1,one(5*n,b))
    # --- bottes : enveloppe convexe du pied, arrondie, tige et semelle
    from scipy.spatial import ConvexHull
    for s,b in (('L',12),('R',15)):
        iu,q=part(lambda g,f:g=='body' and V[f][:,1].max()<.42 and (V[f][:,0].mean()>0)==(s=='L') and W[f][:,[11,12,14,15]].sum()>.5);P0_=V[iu]
        f=P0_[P0_[:,1]<.118];H=ConvexHull(f);Q=f[H.simplices.ravel()];u,inv=np.unique(H.simplices.ravel(),return_inverse=True);Q=f[u];T=inv.reshape(-1,3);c=Q.mean(0);nn=np.cross(Q[T[:,1]]-Q[T[:,0]],Q[T[:,2]]-Q[T[:,0]]);fl=((Q[T].mean(1)-c)*nn).sum(1)<0;T[fl]=T[fl][:,::-1]
        for _ in range(2): Q,T=subdiv(Q,T)
        Q0=Q.copy();Q=lap(Q,T,22);Q=Q+rt.normals(Q,T)*.0165;Q[:,1]=np.maximum(Q[:,1],.03)+.002;toe=np.clip((Q[:,2]-Q[:,2].max()+.07)/.07,0,1);Q[:,1]-=toe*(Q[:,1]-.03)*.12;Q=Q+rt.normals(Q,T)*(.0016*np.clip(np.sin((Q[:,2]+Q[:,1]*.6)*150),0,1)*((Q[:,1]>.075)))[:,None];add(Q,T,2,one(len(Q),b))
        T=tri(q);P0_,T=subdiv(P0_,T);P=lap(P0_,T,20);N=rt.normals(P,T);P=P+N*(.014+.012*np.clip((P[:,1]-.2)/.05,0,1)+.0016*np.sin(P[:,1]*170)*(P[:,1]>.1))[:,None];k=(P[:,1]>.085)&(P[:,1]<.275);T=T[k[T].all(1)];add(P,T,2)
        ring=P[(P[:,1]>.215)&(P[:,1]<.25)];cc=ring.mean(0);n=24;R=[]
        for y,o in ((.205,-.004),(.209,.012),(.243,.014),(.248,.004)):
            for k_ in range(n): a_=2*np.pi*k_/n;d=np.array([np.sin(a_),0,np.cos(a_)]);R.append([cc[0]+d[0]*(np.percentile((ring-cc)@d,99)+o),y,cc[2]+d[2]*(np.percentile((ring-cc)@d,99)+o)])
        add(R,[t for i_ in range(3) for k_ in range(n) for t in ([i_*n+k_,i_*n+(k_+1)%n,(i_+1)*n+k_],[i_*n+(k_+1)%n,(i_+1)*n+(k_+1)%n,(i_+1)*n+k_])],3,bw[bt.query([cc])[1]].repeat(len(R),0))
        h=Q[Q[:,1]<.075];h=h[ConvexHull(h[:,[0,2]]).vertices][:,[0,2]];a_=np.linspace(0,2*np.pi,49)[:-1];c=h.mean(0);o=np.array([[np.sin(x),np.cos(x)] for x in a_]);E=[]
        for d in o: # bord de l'enveloppe dans la direction d
            best=9
            for k_ in range(len(h)):
                A_,B_=h[k_]-c,h[(k_+1)%len(h)]-c;e=B_-A_;de=d[0]*-e[1]+d[1]*e[0]
                if abs(de)<1e-9: continue
                t=(A_[0]*-e[1]+A_[1]*e[0])/de;v=(d[0]*A_[1]-d[1]*A_[0])/de
                if t>0 and -1e-6<=v<=1+1e-6: best=min(best,t)
            E.append(c+d*best)
        h=np.array(E);n=48;R=[]
        for y,k_ in ((0,.965),(.005,1.03),(.033,1.035),(.039,1.0)): R+=[[*(c+(p-c)*k_)[:1],y+(.014*np.clip((p[1]-c[1]-.09)/.05,0,1) if y<.01 else 0),(c+(p-c)*k_)[1]] for p in h]
        R+=[[c[0],0,c[1]]];TT=[t for i_ in range(3) for k_ in range(n) for t in ([i_*n+k_,i_*n+(k_+1)%n,(i_+1)*n+k_],[i_*n+(k_+1)%n,(i_+1)*n+(k_+1)%n,(i_+1)*n+k_])]+[[4*n,(k_+1)%n,k_] for k_ in range(n)];add(R,TT,3,one(len(R),b))
    # --- tête : cagoule lissée, casque rond de chantier, masque
    iu,q=part(lambda g,f:g=='body' and V[f][:,1].min()>1.435 and np.abs(V[f][:,0]).max()<.12);P=V[iu];T=tri(q);ear=(np.abs(P[:,0])>.068)*1.;P=lap(P,T,90);P=P+rt.normals(P,T)*(.010+.0015*np.sin(P[:,1]*210+6*P[:,0])*(P[:,1]<1.56))[:,None];hP=P;add(P,T,4,bw[np.searchsorted(body,iu)])
    top=V[body][:,1].max();hc=np.array([0,top-.088,.045]);print('sommet',top,'oeil',V[[i for f,g in zip(F,G) if g=='helper-l-eye' for i in f]][:,1].mean())
    def shell(c,r,fn,nu,nv,v0,v1,mat,bone,inner=.006):
        R=[];TT=[]
        for o in (0,1):
            for j in range(nv+1):
                v=v0+(v1-v0)*j/nv
                for i in range(nu): u=2*np.pi*i/nu;d=np.array([np.sin(u)*np.cos(v),np.sin(v),np.cos(u)*np.cos(v)]);R.append(c+d*(np.array(r)-o*inner)*fn(u,v))
        m=(nv+1)*nu
        for j in range(nv):
            for i in range(nu): a,b_,c_,d_=j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+i,(j+1)*nu+(i+1)%nu;TT+=[[a,b_,c_],[b_,d_,c_],[m+a,m+c_,m+b_],[m+b_,m+c_,m+d_]]
        for i in range(nu): a,b_=i,(i+1)%nu;TT+=[[a,m+a,b_],[b_,m+a,m+b_]]
        add(R,TT,mat,one(len(R),bone));return np.array(R)
    brim=lambda u,v:1+.16*np.clip(np.cos(u),0,1)**3*np.exp(-((v+.06)/.13)**2)+.05*np.exp(-((v+.12)/.07)**2)+.02*(np.abs(np.sin(u))<.12)*np.clip(np.sin(v),0,1)
    shell(hc+[0,.022,-.008],(.103,.115,.128),brim,40,12,-.14,1.5,5,3)
    # visière-lunettes et masque
    def patch(c,r,u0,u1,v0,v1,mat,nu=18,nv=7,th=.01,fn=lambda u,v:1):
        R=[];TT=[]
        for o in (0,1):
            for j in range(nv+1):
                for i in range(nu+1):
                    u=u0+(u1-u0)*i/nu;v=v0+(v1-v0)*j/nv;ed=min(i,nu-i,j,nv-j);d=np.array([np.sin(u)*np.cos(v),np.sin(v),np.cos(u)*np.cos(v)]);R.append(c+d*(np.array(r)*fn(u,v)-(th if o else (.004 if ed==0 else 0))))
        m=(nv+1)*(nu+1);g=lambda j,i:j*(nu+1)+i
        for j in range(nv):
            for i in range(nu): a,b_,c_,d_=g(j,i),g(j,i+1),g(j+1,i),g(j+1,i+1);TT+=[[a,b_,c_],[b_,d_,c_]]
        ring=[g(0,i) for i in range(nu)]+[g(j,nu) for j in range(nv)]+[g(nv,i) for i in range(nu,0,-1)]+[g(j,0) for j in range(nv,0,-1)]
        for k in range(len(ring)): a,b_=ring[k],ring[(k+1)%len(ring)];TT+=[[a,m+a,b_],[b_,m+a,m+b_]]
        add(R,TT,mat,one(len(R),3))
    fzz=hP[(np.abs(hP[:,1]-1.66)<.03)&(np.abs(hP[:,0])<.03)][:,2].max();mz=fzz-hc[2];print('face',fzz,hP.max(0),hP.min(0));patch(hc+[0,-.025,0],(.094,.11,mz+.022),-1.2,1.2,-.36,.3,6,24,8,.014)
    patch(hc+[0,-.035,0],(.092,.115,mz+.016),-1.05,1.05,-1.0,-.24,5,22,9,.014,lambda u,v:1+.09*np.exp(-(u/.35)**2-((v+.42)/.25)**2))
    for sx in (-1,1): # filtres
        c=hc+[sx*.062,-.098,mz-.022];ax=np.array([sx*.75,-.25,.6]);ax/=np.linalg.norm(ax);x=np.cross(ax,[0,1,0]);x/=np.linalg.norm(x);z=np.cross(ax,x);n=16;R=[c+ax*t+(x*np.cos(2*np.pi*k/n)+z*np.sin(2*np.pi*k/n))*r for t,r in ((-.02,.024),(.012,.026),(.016,.023),(.016,0.)) for k in range(n)];add(R,[t for i in range(3) for k in range(n) for t in ([i*n+k,i*n+(k+1)%n,(i+1)*n+k],[i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k])],3,one(len(R),3))
    # --- gilet : le torse lissé, épaissi, plaques et poches
    P,T,_,w=parts[0];hy=P[:,1]
    sel=(hy>1.035)&(hy<1.415)&(w[:,[4,5,7,8,6,9]].sum(1)<.42);TT=T[sel[T].all(1)];u=np.unique(TT);m=-np.ones(len(P),int);m[u]=range(len(u));TT=m[TT];Q=lap(P[u],TT,25,mask=np.full(len(u),.9));
    E=np.sort(np.vstack([TT[:,[0,1]],TT[:,[1,2]],TT[:,[2,0]]]),1);ue,cn=np.unique(E,axis=0,return_counts=True);bd=np.zeros(len(u),bool);bd[ue[cn==1].ravel()]=1
    N=rt.normals(Q,TT);fr=np.exp(-((Q[:,0])/.12)**4);Q=Q+N*(np.where(bd,.004,.022)+.012*fr*(~bd))[:,None];add(Q,TT,7,w[u]*0+np.eye(NB)[2]*np.clip((Q[:,1:2]-1.02)/.14,0,1)+np.eye(NB)[1]*(1-np.clip((Q[:,1:2]-1.02)/.14,0,1)))
    def rbox(c,s,mat,bone,r=.006,rot=None,nz=3):
        g=np.linspace(-1,1,nz+2);R=[];TT=[]
        for ax in range(3):
            for sg in (-1,1):
                b0=len(R);o=[(ax+1)%3,(ax+2)%3]
                for a_ in g:
                    for b_ in g: p=np.zeros(3);p[ax]=sg;p[o[0]]=a_;p[o[1]]=b_;h=np.array(s)/2;x=p*h;inn=np.clip(x,-(h-r),h-r);d=x-inn;l=np.linalg.norm(d);x=inn+(d/l*r if l>1e-9 else 0);R.append(x)
                k=len(g)
                for i in range(k-1):
                    for j in range(k-1): a_,b_,c_,d_=b0+i*k+j,b0+(i+1)*k+j,b0+i*k+j+1,b0+(i+1)*k+j+1;TT+=([[a_,b_,c_],[b_,d_,c_]] if sg>0 else [[a_,c_,b_],[b_,c_,d_]])
        R=np.array(R);R=R@rot.T if rot is not None else R;add(R+c,TT,mat,one(len(R),bone) if not isinstance(bone,np.ndarray) else np.tile(bone,(len(R),1)))
    fz=lambda y,x=0:Q[(np.abs(Q[:,1]-y)<.03)&(np.abs(Q[:,0]-x)<.04)][:,2].max();bz=lambda y,x=0:Q[(np.abs(Q[:,1]-y)<.03)&(np.abs(Q[:,0]-x)<.05)][:,2].min()
    rbox([0,1.27,fz(1.27)-.002],[.235,.225,.03],7,2,.012);rbox([0,1.26,bz(1.26)+.002],[.25,.28,.03],7,2,.012)
    mixw=np.eye(NB)[2]*.5+np.eye(NB)[1]*.5
    for x in (-.088,0,.088): rbox([x,1.115,fz(1.115,x)+.016],[.074,.125,.036],8,mixw,.008);rbox([x,1.162,fz(1.115,x)+.02],[.078,.045,.038],8,mixw,.006)
    rbox([.095,1.325,fz(1.3,.07)+.0],[.058,.085,.03],8,2,.007);rbox([.095,1.39,fz(1.3,.07)-.01],[.012,.08,.012],3,2,.004);rbox([-.07,1.335,fz(1.3)+.014],[.085,.038,.006],9,2,.002)
    rbox([0,1.30,bz(1.26)-.04],[.2,.2,.07],8,2,.02);rbox([0,1.345,bz(1.26)-.078],[.16,.07,.02],8,2,.008)
    P0=parts[0][0];n=36;R=[];nk=P0[(P0[:,1]>1.44)&(np.abs(P0[:,0])<.1)];cc=np.array([0,0,nk[:,2].mean()])
    for y,rx,rz in ((1.435,.128,.112),(1.470,.112,.104),(1.505,.090,.092),(1.540,.082,.088),(1.545,.075,.081)):
        for k in range(n): a_=2*np.pi*k/n;R.append([np.sin(a_)*rx,y-.022*np.cos(a_),-.012+np.cos(a_)*rz+(y-1.45)*.25])
    add(R,[t for i in range(4) for k in range(n) for t in ([i*n+k,i*n+(k+1)%n,(i+1)*n+k],[i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k])],0,one(len(R),2))
    vv,tt=zip(*[(p[0],p[1]) for p in (parts[0],[q for q in parts if q[2]==7][0])]);rt.setup(np.vstack([v[t] for v,t in zip(vv,tt)]))
    for sx in (-1,1):
        x=sx*.1;ct=np.array([x,1.33,-.02]);R=[];m=22;ds=[np.array([0,np.sin(a_),np.cos(a_)]) for a_ in np.pi*(.10+.80*np.arange(m+1)/m)]
        rr=np.array([[.6-t if t>0 else np.nan for t in rt.first([ct+[o,0,0]+d*.6 for d in ds],[-d for d in ds])] for o in (-.024,0,.024)]);rr=np.nanmax(rr,0);rr=np.convolve(np.pad(rr,1,'edge'),[.25,.5,.25],'valid')+.003
        for d,q_ in zip(ds,rr):
            for xo,h in ((-.026,-.006),(-.024,.010),(.024,.010),(.026,-.006)): R.append(ct+d*(q_+h)+[xo,0,0])
        add(R,[t for i in range(m) for k in range(3) for t in ([i*4+k,i*4+k+1,(i+1)*4+k],[i*4+k+1,(i+1)*4+k+1,(i+1)*4+k])],7,one(len(R),2))
    # ceinture et sacoches
    n=36;R=[]
    for y,o in ((.985,.008),(.99,.014),(1.022,.014),(1.027,.008)):
        ring=P0[(np.abs(P0[:,1]-y)<.022)&(np.abs(P0[:,0])<.24)];c=ring.mean(0)
        for k in range(n): u=2*np.pi*k/n;d=np.array([np.sin(u),0,np.cos(u)]);pr=(ring-c)@d;R.append([*(c+d*(np.percentile(pr,99.5)+o))[[0]],y,(c+d*(np.percentile(pr,99.5)+o))[2]])
    add(R,[t for i in range(3) for k in range(n) for t in ([i*n+k,i*n+(k+1)%n,(i+1)*n+k],[i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k])],3,one(len(R),0))
    bx=max(abs(R[n//4][0]),.15);rbox([bx+.02,.965,-.01],[.05,.13,.1],8,0,.012);rbox([-bx-.02,.96,0],[.045,.15,.085],8,0,.012);rbox([-.06,.985,min(r[2] for r in R)-.012],[.11,.085,.04],8,0,.012)
    # genouillères
    for s,b in (('L',11),('R',14)):
        c=head('lowerleg01.'+s);pz=P0[(np.abs(P0[:,1]-c[1])<.03)&(np.abs(P0[:,0]-c[0])<.05)][:,2].max();rbox([c[0],c[1]-.015,pz-.004],[.105,.16,.034],3,b,.016)
    VV=np.vstack([p[0] for p in parts]);o=np.cumsum([0]+[len(p[0]) for p in parts]);TT=np.vstack([p[1]+k for p,k in zip(parts,o)]);M=np.concatenate([np.full(len(p[0]),p[2]) for p in parts]);WW=np.vstack([p[3] for p in parts]);NN=np.vstack([rt.normals(p[0],p[1]) for p in parts])
    rt.setup(VV[TT]);A=rt.ao(VV+NN*.003,NN,200,.35,.002);A=.25+.75*A
    J={k:head(b) for k,b in dict(pel='root',sp='spine04',ch='spine02',hd='neck03',uaL='upperarm01.L',laL='lowerarm01.L',hL='wrist.L',uaR='upperarm01.R',laR='lowerarm01.R',hR='wrist.R',thL='upperleg01.L',shL='lowerleg01.L',ftL='foot.L',thR='upperleg01.R',shR='lowerleg01.R',ftR='foot.R').items()}
    J['gL'],J['gR']=(head('finger3-1.L')+head('finger5-1.L'))/2,(head('finger3-1.R')+head('finger5-1.R'))/2;J['kL'],J['kR']=head('finger2-1.L')-head('finger5-1.L'),head('finger2-1.R')-head('finger5-1.R')
    np.savez('soldier.npz',V=VV,T=TT,M=M,W=WW,N=NN,A=A,J=json.dumps({k:list(v) for k,v in J.items()}))
    print(len(VV),'sommets',len(TT),'triangles',VV.min(0),VV.max(0),{k:np.round(v,3).tolist() for k,v in J.items()})
    col=np.array([[.36,.36,.33],[.16,.16,.16],[.22,.17,.13],[.1,.1,.11],[.27,.28,.27],[.78,.74,.64],[.10,.13,.17],[.3,.29,.25],[.25,.24,.2],[.85,.45,.15]])[M]
    from PIL import Image
    ims=[rt.view(VV,TT,col,e,[0,.93,0],32,520,900,A) for e in ([0.,1.1,3.6],[2.5,1.3,2.5],[-1.5,1.5,-3.2])];S=Image.new('RGB',(1560,900))
    for k,i in enumerate(ims): S.paste(i,(k*520,0))
    S.save('soldier.png');rt.view(VV,TT,col,[.55,1.72,1.1],[0,1.55,0],32,620,620,A).save('tete.png');rt.view(VV,TT,col,[.9,.5,1.1],[0,.15,.03],30,620,620,A).save('pied.png')
