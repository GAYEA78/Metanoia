# Les Salines : décor fixe, construit sur les boîtes du niveau (mêmes obstacles), puis éclairé par rayons
import numpy as np,json,subprocess,rt,sys,gzip,struct
from PIL import Image
from scipy import ndimage as nd
L=json.loads(subprocess.check_output(['node','-e',"const L=require('/home/claude/aronastan/level.js');console.log(JSON.stringify({R:L.ROOMS,T:L.THINGS}))"]))
ROOMS,THINGS=L['R'],L['T'];HT=dict(A=4.6,B=5,M=4.2,T=4.2,D=4.2);rng=np.random.RandomState(8)
SLAB,SALT,PLAS,BRICK,WOOD,CORR,TILE,STEEL,GLASS,PLAIN,LAMP,WATER=range(12)
ALB=np.vstack([np.load('albedo.npy'),[[.05,.06,.07],[.8,.8,.8],[1,.85,.6],[.3,.4,.42]]])
Q=[];VL=[] # grandes faces (carte de lumière) ; petites pièces (lumière par sommet)
n_=lambda v:np.array(v,float)/np.linalg.norm(v)
def quad(p,mat,tint=(1,1,1),uv=None,lm=None,den=12,rot=0):
    p=np.array(p,float);a,b=p[1]-p[0],p[3]-p[0];N=n_(np.cross(a,b));la,lb=np.linalg.norm(a),np.linalg.norm(b)
    if uv is None:
        if abs(N[1])>.9: uv=p[:,[0,2]].copy()
        elif abs(N[1])>.1: t=n_(np.cross([0,1,0],N));d=n_(np.cross(N,t));uv=np.c_[p@t,-(p@d)]
        else: t=n_(np.cross([0,1,0],N));uv=np.c_[p@t,-p[:,1]]
        if rot: uv=uv[:,::-1].copy()
    if lm is None: lm=la*lb>.5 and min(la,lb)>.3
    if lm: Q.append(dict(p=p,N=N,uv=uv,mat=mat,tint=tint,den=den,la=la,lb=lb))
    else:
        na,nb=max(1,int(np.ceil(la/.7))),max(1,int(np.ceil(lb/.7)))
        for i in range(na):
            for j in range(nb):
                f=lambda s,t:((1-s)*(1-t),s*(1-t),s*t,(1-s)*t);w=np.array([f(i/na,j/nb),f((i+1)/na,j/nb),f((i+1)/na,(j+1)/nb),f(i/na,(j+1)/nb)]);VL.append((w@p,np.repeat(N[None],4,0),w@uv,mat,tint,np.array([[0,1,2],[0,2,3]])))
def box(x0,y0,z0,x1,y1,z1,mat,tint=(1,1,1),skip='',rot=0,den=12,top=None):
    F={'x+':[(x1,y0,z1),(x1,y0,z0),(x1,y1,z0),(x1,y1,z1)],'x-':[(x0,y0,z0),(x0,y0,z1),(x0,y1,z1),(x0,y1,z0)],'z+':[(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],'z-':[(x1,y0,z0),(x0,y0,z0),(x0,y1,z0),(x1,y1,z0)],'y+':[(x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0)],'y-':[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)]}
    for k,p in F.items():
        if k in skip.split(): continue
        quad(p,top if top is not None and k=='y+' else mat,tint,rot=rot,den=den)
def frame_(a,b):
    d=n_(np.subtract(b,a));t=np.array([0,1.,0]) if abs(d[1])<.9 else np.array([1.,0,0]);x=n_(np.cross(t,d));return d,x,np.cross(d,x)
def cyl(a,b,r,n=10,mat=STEEL,tint=(1,1,1),r2=None,caps=True,step=1.2):
    a,b=np.array(a,float),np.array(b,float);d,x,y=frame_(a,b);l=np.linalg.norm(b-a);m=max(1,int(np.ceil(l/step)));r2=r if r2 is None else r2;an=np.arange(n+1)*2*np.pi/n;dr=np.cos(an)[:,None]*x+np.sin(an)[:,None]*y;V=[];U=[];N=[]
    for i in range(m+1): R=r+(r2-r)*i/m;V.append(a+d*l*i/m+dr*R);N.append(dr+d*(r-r2)/l);U.append(np.c_[an*max(r,.1),np.full(n+1,-l*i/m)])
    T=[t for i in range(m) for q in range(n) for t in ([i*(n+1)+q,i*(n+1)+q+1,(i+1)*(n+1)+q+1],[i*(n+1)+q,(i+1)*(n+1)+q+1,(i+1)*(n+1)+q])];N=np.vstack(N);N/=np.linalg.norm(N,axis=1,keepdims=True);VL.append((np.vstack(V),N,np.vstack(U),mat,tint,np.array(T)))
    if caps:
        for c,s,R in ((a,-1,r),(b,1,r2)):
            if R<.004: continue
            P=np.vstack([[c],c+dr*R]);T=[[0,q+1,q+2] if s>0 else [0,q+2,q+1] for q in range(n)];VL.append((P,np.repeat((d*s)[None],len(P),0),P[:,[0,2]] if abs(d[1])>.5 else P[:,[0,1]],mat,tint,np.array(T)))
def path(ps,r,mat=STEEL,tint=(1,1,1),n=8):
    for a,b in zip(ps,ps[1:]): cyl(a,b,r,n,mat,tint,caps=False,step=1.0)
# ---------- sol ----------
cells={}
for i,(nm,z,x0,z0,x1,z1) in enumerate(ROOMS):
    for x in range(x0,x1):
        for zz in range(z0,z1): cells[x,zz]=i
INDOOR={'A Stores','Mid Gate','Mid Kiln','B Pump Room','A Weir'}
FL={'A Site':(SLAB,(1.12,1.03,.94)),'B Site':(SLAB,(.98,1.03,1.06)),'A Stores':(WOOD,(.9,.9,.9)),'Mid Kiln':(BRICK,(.72,.72,.74)),'B Pump Room':(SLAB,(.8,.84,.88)),'Mid Gate':(SLAB,(.95,.93,.9)),'A Weir':(WOOD,(.85,.85,.85)),'B Dock':(WOOD,(.95,.95,.95)),'B Slip':(SLAB,(.95,.97,1)),'B Alley':(SLAB,(.9,.9,.9)),'B Lobby':(SLAB,(1.02,1,.97)),'A Lobby':(SLAB,(1.05,.98,.9))}
for nm,z,x0,z0,x1,z1 in ROOMS: m,t=FL.get(nm,(SALT,(.80,.755,.69)));quad([(x0,0,z1),(x1,0,z1),(x1,0,z0),(x0,0,z0)],m,t,den=14)
# ---------- murs ----------
STY={'A':(PLAS,(1.0,.93,.82),(.78,.40,.26)),'B':(PLAS,(.93,.97,.96),(.20,.47,.50)),'M':(PLAS,(1.0,.975,.93),(.62,.57,.50)),'T':(BRICK,(1,1,1),None),'D':(PLAS,(.88,.91,.98),(.28,.34,.50))}
BR={'A Stores','Mid Kiln','Mid Gate','B Pump Room'}
runs=[]
for (dx,dz) in ((1,0),(-1,0),(0,1),(0,-1)):
    S={}
    for (x,z),i in cells.items():
        if (x+dx,z+dz) in cells: continue
        S[(x,z)]=i
    while S:
        (x,z),i=min(S.items());S.pop((x,z));l=1;st=(0,1) if dx else (1,0)
        while S.get((x+st[0]*l,z+st[1]*l))==i: S.pop((x+st[0]*l,z+st[1]*l));l+=1
        runs.append((dx,dz,x,z,l,i))
class Wall: # repère du mur : s le long, y, e vers la pièce
    def __init__(w,dx,dz,x,z,l):
        N=np.array([-dx,0,-dz],float);w.N=N;w.T=np.cross([0,1,0],N);X=x+(dx>0) if dx else None;Z=z+(dz>0) if dz else None
        ends=[np.array([X,0,z],float),np.array([X,0,z+l],float)] if dx else [np.array([x,0,Z],float),np.array([x+l,0,Z],float)];w.o=min(ends,key=lambda p:p@w.T);w.l=l
    def P(w,s,y,e=0): return w.o+w.T*s+np.array([0,y,0])+w.N*e
    def face(w,s0,y0,s1,y1,e,mat,t=(1,1,1),**k): quad([w.P(s0,y0,e),w.P(s1,y0,e),w.P(s1,y1,e),w.P(s0,y1,e)],mat,t,**k)
    def slab(w,s0,y0,s1,y1,e,mat,t=(1,1,1),e0=0,**k):
        w.face(s0,y0,s1,y1,e,mat,t,**k);P=w.P
        quad([P(s0,y1,e),P(s1,y1,e),P(s1,y1,e0),P(s0,y1,e0)],mat,t,lm=False);quad([P(s0,y0,e0),P(s1,y0,e0),P(s1,y0,e),P(s0,y0,e)],mat,t,lm=False);quad([P(s1,y0,e),P(s1,y0,e0),P(s1,y1,e0),P(s1,y1,e)],mat,t,lm=False);quad([P(s0,y0,e0),P(s0,y0,e),P(s0,y1,e),P(s0,y1,e0)],mat,t,lm=False)
RES=np.array([(-34,-1.5),(-21,-14),(34,-5),(22,-16)],float);LAMPS=[];DW=(.62,.60,.56);IRON=(.55,.56,.58)
def window(w,s,y,ww,hh,z):
    w.face(s-ww/2,y,s+ww/2,y+hh,.012,GLASS,lm=False);c=(.93,.92,.88) if z!='B' else (.32,.55,.57)
    for a,b,c0,d in ((s-ww/2-.07,y-.0,s-ww/2+.03,y+hh),(s+ww/2-.03,y,s+ww/2+.07,y+hh),(s-ww/2-.07,y+hh-.03,s+ww/2+.07,y+hh+.07)): w.slab(a,b,c0,d,.055,WOOD,c,lm=False)
    for k in range(1,3): w.slab(s-ww/2+ww*k/3-.018,y,s-ww/2+ww*k/3+.018,y+hh,.035,WOOD,c,lm=False)
    w.slab(s-ww/2,y+hh*.55-.018,s+ww/2,y+hh*.55+.018,.035,WOOD,c,lm=False);w.slab(s-ww/2-.14,y-.10,s+ww/2+.14,y-.0,.10,SLAB,(1.25,1.22,1.16),lm=False);w.slab(s-ww/2-.16,y+hh+.07,s+ww/2+.16,y+hh+.27,.045,SLAB,(1.2,1.17,1.1),lm=False)
def door(w,s,ww,hh,t):
    w.slab(s-ww/2,0,s+ww/2,hh,.045,WOOD,t,den=16)
    for a,b in ((s-ww/2-.12,s-ww/2),(s+ww/2,s+ww/2+.12)): w.slab(a,0,b,hh+.12,.075,WOOD,(.6,.58,.55),lm=False)
    w.slab(s-ww/2,hh,s+ww/2,hh+.12,.075,WOOD,(.6,.58,.55),lm=False);w.slab(s-.008,.02,s+.008,hh-.02,.048,STEEL,(.3,.3,.3),lm=False)
    for y in (.35,hh*.5,hh-.35): w.slab(s-ww/2+.03,y-.04,s-.05,y+.04,.056,STEEL,IRON,lm=False);w.slab(s+.05,y-.04,s+ww/2-.03,y+.04,.056,STEEL,IRON,lm=False)
    w.slab(s+.06,1.0,s+.1,1.2,.085,STEEL,(.9,.9,.9),lm=False)
def lamp(w,s,y):
    a=w.P(s,y,0);path([a,w.P(s,y+.12,.14),w.P(s,y+.10,.30)],.014,STEEL,(.5,.5,.5),6);p=w.P(s,y-.02,.30);cyl(p+[0,.12,0],p,.045,12,STEEL,(.45,.5,.48),r2=.16,caps=False);cyl(p+[0,.02,0],p-[0,.045,0],.05,10,LAMP);LAMPS.append(p-[0,.08,0]+w.N*.05)
def pipe(w,s,H,t=(.9,.88,.84)):
    cyl(w.P(s,.15,.075),w.P(s,H-.1,.075),.05,10,STEEL,t,caps=False)
    for y in (.6,2.0,3.3): cyl(w.P(s,y-.025,.075),w.P(s,y+.025,.075),.062,10,STEEL,(.6,.6,.6))
for dx,dz,x,z,l,i in runs:
    nm,zn=ROOMS[i][:2];H=HT[zn];w=Wall(dx,dz,x,z,l);mat,t,band=STY[zn];brick=nm in BR
    if brick: mat,t=BRICK,(1,.98,.95) if nm!='B Pump Room' else (.86,.9,.95)
    corr=zn=='B' and not brick and nm in('B Main','B Dock','B Site') and (x+z)%3!=1
    if corr: mat,t=CORR,(.78,.93,.93) if nm!='B Dock' else (.95,.80,.66)
    if band and not brick and not corr: w.face(0,0,l,.0+1.15,0,PLAS,band);w.face(0,1.15,l,H,0,mat,t)
    elif corr: w.face(0,0,l,.9,0,BRICK,(.95,.93,.9));w.face(0,.9,l,H,0,mat,t);w.slab(0,.86,l,.94,.05,STEEL,(.8,.85,.85),lm=False)
    else: w.face(0,0,l,H,0,mat,t)
    w.slab(0,0,l,.26,.035,SLAB,(.86,.84,.8),den=10) # socle
    if nm not in INDOOR:
        w.slab(0,H-.34,l,H-.18,.05,SLAB,(1.25,1.2,1.12),lm=False);w.slab(0,H-.18,l,H,.12,SLAB,(1.28,1.24,1.16),lm=False) # corniche
        quad([w.P(0,H+.02,.42),w.P(l,H+.02,.42),w.P(l,H+.24,-.02),w.P(0,H+.24,-.02)],TILE,lm=False);quad([w.P(0,H+.0,-.02),w.P(l,H+.0,-.02),w.P(l,H+.0,.42),w.P(0,H+.0,.42)],WOOD,(.6,.58,.55),lm=False) # avant-toit
        cyl(w.P(0,H+.0,.46),w.P(l,H+.0,.46),.055,8,STEEL,(.95,.93,.9),caps=False) # gouttière
    if l>=8 and nm not in INDOOR and zn in 'TMAD':
        for s in np.arange(4,l-1,4.0): w.slab(s-.2,.26,s+.2,H-.34,.05,mat if mat==BRICK else PLAS,tuple(np.array(t)*.94),lm=True)
    # modules le long du mur
    if l>=3 and nm not in INDOOR:
        m=int(l//4) if l>=4 else 1;st=l/m;big=True
        for k in range(m):
            s=st*(k+.5);r=rng.uniform();pc=w.P(s,0)[[0,2]]
            if np.linalg.norm(RES-pc,axis=1).min()<2.7: continue
            if r<.46 and st>=3: window(w,s,2.05,1.25,1.25,zn)
            elif r<.62 and st>=3: door(w,s,1.9,2.5,[(.72,.9,.95),(.98,.72,.6),(.85,.85,.8)][rng.randint(3)])
            elif r<.72 and st>=3: [w.slab(s-.45,2.9+.09*q,s+.45,2.96+.09*q,.05,STEEL,(.95,.95,.95),lm=False) for q in range(6)]
            elif r<.86: lamp(w,s,2.95)
            if rng.uniform()<.45: pipe(w,st*k+.28,H)
        if l>=9 and rng.uniform()<.7: y=3.55 if H>4.3 else 3.45;cyl(w.P(.2,y,.09),w.P(l-.2,y,.09),.035,8,STEEL,(.75,.45,.3),caps=False);cyl(w.P(.2,y+.1,.07),w.P(l-.2,y+.1,.07),.018,6,STEEL,(.7,.7,.7),caps=False)
    if nm in INDOOR and l>=5:
        for s in np.arange(2.5,l-1,5.0): lamp(w,s,2.75)
    # congères de sel au pied des murs
    if nm not in INDOOR and nm!='B Alley':
        for k in range(int(l//5)):
            if rng.uniform()<.6:
                s=rng.uniform(1,l-1);a=rng.uniform(.6,1.0);e=rng.uniform(.28,.42);h=rng.uniform(.09,.15);g=9;us=np.linspace(-1,1,2*g+1);ts=np.linspace(0,1,g);V=np.array([[w.P(s+u*a,max(0,h*(1-u*u)**1.5*(1-tt)**1.6+rng.normal()*.002)+(.002),tt*e*(1-u*u*.6)) for tt in ts] for u in us]);G=V.reshape(-1,3);T=[]
                for p in range(2*g):
                    for q in range(g-1): A=p*g+q;T+=[[A,A+1,A+g+1],[A,A+g+1,A+g]]
                T=np.array(T);N=rt.normals(G,T)
                if N[:,1].mean()<0: T=T[:,::-1];N=-N
                VL.append((G,N,G[:,[0,2]],SALT,(1.08,1.08,1.08),T))
# ---------- plafonds des lieux couverts ----------
def ceil(nm,y,gaps,ax):
    _,z,x0,z0,x1,z1=next(r for r in ROOMS if r[0]==nm);lo,hi=(z0,z1) if ax=='z' else (x0,x1);a=lo;seg=[]
    for g0,g1 in gaps+[(hi,hi)]:
        if g0>a: seg.append((a,g0))
        a=g1
    for s0,s1 in seg:
        X=(x0,x1,s0,s1) if ax=='z' else (s0,s1,z0,z1);quad([(X[0],y,X[2]),(X[1],y,X[2]),(X[1],y,X[3]),(X[0],y,X[3])],WOOD,(.78,.76,.72),rot=ax=='z');quad([(X[0],y+.2,X[3]),(X[1],y+.2,X[3]),(X[1],y+.2,X[2]),(X[0],y+.2,X[2])],TILE)
    for g0,g1 in gaps:
        for e in (g0,g1):
            if ax=='z': box(x0,y-.05,e-.05,x1,y+.22,e+.05,WOOD,(.6,.58,.55))
            else: box(e-.05,y-.05,z0,e+.05,y+.22,z1,WOOD,(.6,.58,.55))
    L_=(z0,z1) if z1-z0>=x1-x0 else (x0,x1)
    for p in np.arange(L_[0]+1,L_[1],2.0):
        if z1-z0>=x1-x0: box(x0,y-.28,p-.09,x1,y-.02,p+.09,WOOD,(.66,.62,.58),rot=1)
        else: box(p-.09,y-.28,z0,p+.09,y-.02,z1,WOOD,(.66,.62,.58))
ceil('A Stores',4.25,[(-32.2,-30.9),(-27.4,-26.1)],'x');ceil('Mid Gate',4.0,[(5.3,6.7)],'z');ceil('Mid Kiln',4.0,[(-22.8,-21.4),(-18.2,-16.8),(-13.4,-12.0)],'z');ceil('B Pump Room',4.3,[(10.2,11.4),(14.8,16.0)],'x');ceil('A Weir',4.2,[(-12.9,-11.4)],'x')
# ---------- toits derrière les murs ----------
X0,X1,Z0,Z1=-46,44,-47,49;occ=np.zeros((X1-X0,Z1-Z0),bool);hz=np.zeros_like(occ,float)
for (x,z),i in cells.items(): occ[x-X0,z-Z0]=True;hz[x-X0,z-Z0]=HT[ROOMS[i][1]]
cn=np.zeros((X1-X0+1,Z1-Z0+1),bool) # sommets touchant le sol jouable
for a in (0,1):
    for b in (0,1): cn[a:a+occ.shape[0],b:b+occ.shape[1]]|=occ
D,(ia,ib)=nd.distance_transform_edt(~cn,return_indices=True);hc=np.zeros(cn.shape)
for a in (0,1):
    for b in (0,1): hc[a:a+occ.shape[0],b:b+occ.shape[1]]=np.maximum(hc[a:a+occ.shape[0],b:b+occ.shape[1]],hz)
Dc=nd.distance_transform_cdt(~cn,'chessboard');Y=hc[ia,ib]+.24+.46*np.minimum(Dc,7)
for a in range(occ.shape[0]):
    for b in range(occ.shape[1]):
        if occ[a,b] or D[a,b]>13: continue
        x,z=a+X0,b+Z0;p=[(x,Y[a,b+1],z+1),(x+1,Y[a+1,b+1],z+1),(x+1,Y[a+1,b],z),(x,Y[a,b],z)];p=np.array(p,float);tr=[[0,1,2],[0,2,3]] if abs(p[0,1]-p[2,1])<=abs(p[1,1]-p[3,1]) else [[0,1,3],[1,2,3]]
        for t in tr:
            v=p[t];N=n_(np.cross(v[1]-v[0],v[2]-v[0]));uv=(np.c_[v[:,2],v[:,0]*1.1] if abs(N[0])>abs(N[2]) else v[:,[0,2]]*[1,1.1]);VL.append((v,np.repeat(N[None],3,0),uv,TILE,(1,1,1),np.array([[0,1,2]])))
# ---------- bâtiments hauts et repères ----------
def tower(x0,z0,x1,z1,y0,y1,mat,t,roof=True):
    box(x0,y0,z0,x1,y1,z1,mat,t,skip='y-',den=5);box(x0-.12,y1-.3,z0-.12,x1+.12,y1,z1+.12,SLAB,(1.2,1.16,1.1),den=4);h=min(x1-x0,z1-z0)*.28;cx,cz=(x0+x1)/2,(z0+z1)/2;e=.5;c=[(x0-e,y1,z1+e),(x1+e,y1,z1+e),(x1+e,y1,z0-e),(x0-e,y1,z0-e)]
    for k in range(4):
        a,b=np.array(c[k]),np.array(c[(k+1)%4]);v=np.array([a,b,[cx,y1+h,cz]]);N=n_(np.cross(v[1]-v[0],v[2]-v[0]));t_=n_(b-a);d=n_(np.cross(N,t_));VL.append((v,np.repeat(N[None],3,0),np.c_[v@t_,-(v@d)],TILE,(1,1,1),np.array([[0,1,2]])))
    for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)):
        w=Wall(0,0,0,0,1);w.N=np.array([dx,0,dz],float);w.T=np.cross([0,1,0],w.N);co=[np.array(q,float)*[1,0,1] for q in ((x0,0,z0),(x1,0,z0),(x1,0,z1),(x0,0,z1))];f=max(q@w.N for q in co);co=[q for q in co if abs(q@w.N-f)<1e-6];w.o=min(co,key=lambda q:q@w.T);l=np.ptp([q@w.T for q in co]);m=max(1,int(l//2.6))
        for k in range(m): window(w,l/m*(k+.5),y1-2.3,1.1,1.3,'A')
tower(-20,10,-11,19,5,9.6,PLAS,(1,.93,.80));tower(-14,-21,-6,-10,5,10.2,BRICK,(1,1,1));tower(18.8,7,23.4,19,5,8.8,PLAS,(.9,.96,.97));tower(13,-47,24,-38,4,9,PLAS,(.88,.91,.98));tower(-30,-46,-16,-37,4,10,BRICK,(1,.96,.92));tower(-8,42,6,48,4,8.6,PLAS,(1,.95,.86));tower(36,-20,43,-6,5,9.5,BRICK,(.95,.95,1));tower(-45,-4,-37,10,5,9,PLAS,(1,.9,.76))
cyl((-9.4,8,-16),(-9.4,20,-16),1.15,20,BRICK,(1,1,1),r2=.8,step=1.5);cyl((-9.4,19.2,-16),(-9.4,20.1,-16),1.0,20,SLAB,r2=1.0) # cheminée du four
for k,(x,z) in enumerate(((7.2,-14),(11.4,-14.4),(9.4,-18.4))): cyl((x,4,z),(x,11.4,z),1.85,24,CORR,(.95,.97,.97),step=1.5);cyl((x,11.4,z),(x,12.6,z),1.95,24,STEEL,(1.5,1.5,1.5),r2=.25)
for a in range(4): q=np.pi/4+a*np.pi/2;cyl((11+1.5*np.cos(q),4,13+1.5*np.sin(q)),(11+1.2*np.cos(q),9.4,13+1.2*np.sin(q)),.09,8,STEEL)
cyl((11,9.4,13),(11,12.2,13),1.75,22,WOOD,(.85,.8,.75));cyl((11,12.2,13),(11,13.4,13),1.95,22,CORR,(.8,.85,.85),r2=.1)
# ---------- obstacles ----------
PW=[(1.02,.98,.92),(.92,.86,.78),(1.05,1.0,.9)]
def crate(x0,y0,z0,x1,y1,z1):
    nx,nz=max(1,round((x1-x0)/1.25)),max(1,round((z1-z0)/1.25));ny=1 if y1-y0<1.5 else 2
    for i in range(nx):
        for j in range(nz):
            a,b,c,d=x0+(x1-x0)*i/nx,x0+(x1-x0)*(i+1)/nx,z0+(z1-z0)*j/nz,z0+(z1-z0)*(j+1)/nz;t=PW[rng.randint(3)];e=.022;g=.006;box(a+e+g,y0,c+e+g,b-e-g,y1-e,d-e-g,WOOD,t,rot=rng.randint(2),den=14);f=tuple(np.array(t)*.82);w=.09
            for (s0,s1) in ((a+g,b-g),):
                for zz,dd in ((c+g,-1),(d-g,1)):
                    z_=(zz,zz+e) if dd<0 else (zz-e,zz)
                    for yy in (y0+.01,y1-w): box(s0,yy,z_[0],s1,yy+w-.004,z_[1],WOOD,f,rot=1)
                    for xx in (s0,s1-w): box(xx,y0+w,z_[0],xx+w,y1-w,z_[1],WOOD,f)
            for xx,dd in ((a+g,-1),(b-g,1)):
                x_=(xx,xx+e) if dd<0 else (xx-e,xx)
                for yy in (y0+.01,y1-w): box(x_[0],yy,c+g+e,x_[1],yy+w-.004,d-g-e,WOOD,f,rot=1)
                for zz in (c+g+e,d-g-e-w): box(x_[0],y0+w,zz,x_[1],y1-w,zz+w,WOOD,f)
            box(a+g,y1-e,c+g,b-g,y1,d-g,WOOD,t,skip='y-',rot=rng.randint(2),den=14)
def ribs(x0,y0,z0,x1,y1,z1,mat,t,ft,band=(0,.5,1)):
    e=.03;box(x0+e,y0,z0+e,x1-e,y1-e,z1-e,mat,t,den=14);w=.10
    for x in (x0,x1-w):
        for z in (z0,z1-w): box(x,y0,z,x+w,y1,z+w,STEEL,ft)
    for k in band:
        y=y0+(y1-y0-w)*k;box(x0+w,y,z0,x1-w,y+w,z0+e,STEEL,ft);box(x0+w,y,z1-e,x1-w,y+w,z1,STEEL,ft);box(x0,y,z0+w,x0+e,y+w,z1-w,STEEL,ft);box(x1-e,y,z0+w,x1,y+w,z1-w,STEEL,ft)
    box(x0+w,y1-e,z0+w,x1-w,y1-.004,z1-w,STEEL,ft,skip='y-')
def heap(x0,z0,x1,z1,y,h):
    g=14;us=np.linspace(0,1,g);V=np.array([[(x0+(x1-x0)*a,y+h*(np.sin(np.pi*a)*np.sin(np.pi*b))**.7+rng.normal()*.004,z0+(z1-z0)*b) for b in us] for a in us]).reshape(-1,3);T=[]
    for p in range(g-1):
        for q in range(g-1): A=p*g+q;T+=[[A,A+1,A+g+1],[A,A+g+1,A+g]]
    T=np.array(T);VL.append((V,rt.normals(V,T),V[:,[0,2]],SALT,(1.1,1.1,1.1),T))
for x0,y0,z0,x1,y1,z1,k in THINGS:
    i=cells.get((int(np.floor((x0+x1)/2)),int(np.floor((z0+z1)/2))));zn=ROOMS[i][1] if i is not None else 'M';B=(x0,y0,z0,x1,y1,z1)
    if k=='crate': crate(*B)
    elif k=='tank': ribs(*B,CORR,{'A':(1.0,.62,.42),'B':(.45,.78,.80),'M':(.95,.9,.78)}.get(zn,(1,1,1)),(.9,.88,.85));cyl(((x0+x1)/2,y1,(z0+z1)/2),((x0+x1)/2,y1+.25,(z0+z1)/2),.35,16,STEEL,(1,1,1))
    elif k=='silo': ribs(*B,CORR,(.85,.95,.95),(.55,.62,.64),(0,.33,.66,1));cyl(((x0+x1)/2,y1,(z0+z1)/2),((x0+x1)/2,y1+1.1,(z0+z1)/2),1.1,24,STEEL,(1.5,1.55,1.55),r2=.2)
    elif k=='post': box(x0,y0,z0,x1,y0+.35,z1,SLAB,(.95,.92,.86));box(x0+.03,y0+.35,z0+.03,x1-.03,y1-.25,z1-.03,BRICK,(1,1,1),den=14);box(x0,y1-.25,z0,x1,y1,z1,SLAB,(1.15,1.1,1.02))
    elif k=='trough':
        w=.16;box(x0,0,z0,x1,y1,z0+w,SLAB,(1.05,1,.94),den=14);box(x0,0,z1-w,x1,y1,z1,SLAB,(1.05,1,.94),den=14);box(x0,0,z0+w,x0+w,y1,z1-w,SLAB,(1.05,1,.94));box(x1-w,0,z0+w,x1,y1,z1-w,SLAB,(1.05,1,.94));heap(x0+w,z0+w,x1-w,z1-w,y1-.14,.13)
    elif k=='deck':
        quad([(x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0)],WOOD,(1,.96,.9),den=14,rot=1);e=.02
        box(x0,y1-.09,z0,x1,y1-.001,z1,WOOD,(.8,.76,.7),skip='y+ y-',rot=1);box(x0+e,0,z0+e,x1-e,y1-.09,z1-e,WOOD,(.62,.58,.52),skip='y+ y-')
    elif k=='rail':
        for s in np.linspace(x0+.05,x1-.05,4): box(s-.05,y0,z0,s+.05,y1,z1,WOOD,(.8,.76,.7))
        for y in (y0+.1,y0+.42,y1-.18): box(x0,y,z0+.03,x1,y+.17,z1-.03,WOOD,(.95,.9,.84),rot=1)
        box(x0,y0,z0+.07,x1,y1-.02,z1-.07,WOOD,(.5,.47,.43))
    elif k=='counter': box(x0+.03,0,z0+.03,x1-.03,y1-.07,z1-.03,BRICK,(.9,.94,.96),den=14);box(x0,y1-.07,z0,x1,y1,z1,WOOD,(.9,.85,.8),den=14)
    elif k=='beam': box(*B,BRICK if zn in 'MA' else SLAB,(1,1,1) if zn in 'MA' else (1,1.02,1.04),skip='',den=12);box(x0-.03,y0-.0,z0-.03,x1+.03,y0+.16,z1+.03,STEEL,(.9,.55,.38))
# ---------- lettres et lignes peintes ----------
def decal(ps,o,ux,uy,N,mat,t): # polygones convexes
    for poly in ps:
        V=np.array([np.array(o)+np.array(ux)*a+np.array(uy)*b+np.array(N)*.006 for a,b in poly]);g=n_(np.cross(V[1]-V[0],V[2]-V[0]));T=[[0,i,i+1] for i in range(1,len(V)-1)]
        if g@np.array(N)<0: T=[q[::-1] for q in T]
        VL.append((V,np.repeat(np.array(N,float)[None],len(V),0),V[:,[0,2]] if abs(N[1])>.5 else np.c_[V@np.array(ux),V[:,1]],mat,t,np.array(T)))
bar=lambda a,b,w:[(a[0]-w[0],a[1]-w[1]),(b[0]-w[0],b[1]-w[1]),(b[0]+w[0],b[1]+w[1]),(a[0]+w[0],a[1]+w[1])]
GA=[bar((-.38,0),(-.02,1),(.10,0)),bar((.38,0),(.02,1),(.10,0)),[(-.25,.26),(.25,.26),(.20,.42),(-.20,.42)]]
def arc(cx,cy,r0,r1,a0,a1,n=10): an=np.linspace(a0,a1,n+1);return [[(cx+r0*np.cos(p),cy+r0*np.sin(p)),(cx+r1*np.cos(p),cy+r1*np.sin(p)),(cx+r1*np.cos(q),cy+r1*np.sin(q)),(cx+r0*np.cos(q),cy+r0*np.sin(q))] for p,q in zip(an,an[1:])]
GB=[[(-.34,0),(-.15,0),(-.15,1),(-.34,1)],[(-.15,0),(.05,0),(.05,.17),(-.15,.17)],[(-.15,.44),(.05,.44),(.05,.58),(-.15,.58)],[(-.15,.83),(.05,.83),(.05,1),(-.15,1)]]+arc(.05,.29,.12,.29,-np.pi/2,np.pi/2)+arc(.05,.71,.12,.29,-np.pi/2,np.pi/2)
sc=lambda G,k:[[(a*k,b*k) for a,b in p] for p in G]
OR,TE=(.86,.42,.24),(.16,.50,.54)
decal(sc(GA,2.2),(-34,1.5,-1.5),(0,0,-1),(0,1,0),(1,0,0),PLAIN,OR);decal(sc(GA,2.2),(-21,1.6,-14),(1,0,0),(0,1,0),(0,0,1),PLAIN,OR);decal(sc(GB,2.2),(34,1.6,-5),(0,0,1),(0,1,0),(-1,0,0),PLAIN,TE);decal(sc(GB,2.2),(22,1.7,-16),(1,0,0),(0,1,0),(0,0,1),PLAIN,TE)
decal(sc(GA,2.4),(-27,0,3.2),(1,0,0),(0,0,-1),(0,1,0),PLAIN,OR);decal(sc(GB,2.4),(28,0,1.6),(1,0,0),(0,0,-1),(0,1,0),PLAIN,TE)
def zone(x0,z0,x1,z1,t,w=.10):
    for a,b,c,d in ((x0,z0,x1,z0+w),(x0,z1-w,x1,z1),(x0,z0+w,x0+w,z1-w),(x1-w,z0+w,x1,z1-w)):
        L_=max(c-a,d-b);n=int(L_/.9)
        for k in range(n):
            if c-a>d-b: decal([[(a+(c-a)*k/n,b),(a+(c-a)*(k+.72)/n,b),(a+(c-a)*(k+.72)/n,d),(a+(c-a)*k/n,d)]],(0,.0,0),(1,0,0),(0,0,1),(0,1,0),PLAIN,t)
            else: decal([[(a,b+(d-b)*k/n),(c,b+(d-b)*k/n),(c,b+(d-b)*(k+.72)/n),(a,b+(d-b)*(k+.72)/n)]],(0,.0,0),(1,0,0),(0,0,1),(0,1,0),PLAIN,t)
SITE={'A':[-29,-8,-20.4,0],'B':[20.6,-13.6,31.2,-2.4]};zone(*SITE['A'],OR);zone(*SITE['B'],TE)
# voiles d'ombre et câbles
def sail(c,t):
    g=9;c=np.array(c,float);V=[];
    for a in np.linspace(0,1,g):
        for b in np.linspace(0,1,g): p=(1-a)*(1-b)*c[0]+a*(1-b)*c[1]+a*b*c[2]+(1-a)*b*c[3];s=1-.22*np.sin(np.pi*a)*(abs(b-.5)*2)**4-.0;V.append(p-[0,.45*np.sin(np.pi*a)*np.sin(np.pi*b),0])
    V=np.array(V);T=[]
    for p in range(g-1):
        for q in range(g-1): A=p*g+q;T+=[[A,A+1,A+g+1],[A,A+g+1,A+g]]
    T=np.array(T);N=rt.normals(V,T);up=N[:,1].mean()>0
    for f in (1,-1): VL.append((V+N*.02*f,N*f,V[:,[0,2]],PLAIN,t,T if f>0 else T[:,::-1]))
sail([(-6,3.9,20),(8,4.0,22),(8,3.8,26.5),(-6,4.05,25)],(.90,.80,.62));sail([(-30,4.1,13),(-24,4.3,12),(-24,4.1,17),(-30,4.35,18)],(.85,.50,.34));sail([(14,4.5,7),(17,4.7,6),(17,4.5,12),(14,4.7,13)],(.42,.66,.68));sail([(-10,3.9,-28),(-1,4.0,-27),(1,3.8,-36),(-11,4.0,-36)],(.80,.80,.84))
def cable(a,b,sag,lights=0):
    a,b=np.array(a,float),np.array(b,float);ps=[a+(b-a)*t-np.array([0,sag*4*t*(1-t),0]) for t in np.linspace(0,1,13)];path(ps,.011,STEEL,(.35,.35,.35),5)
    for k in range(lights): p=ps[int((k+1)*12/(lights+1))];cyl(p,p-[0,.13,0],.03,8,STEEL,(.4,.4,.4));cyl(p-[0,.13,0],p-[0,.22,0],.045,10,LAMP)
cable((-34,4.5,-10),(-16,4.6,-3),.7,5);cable((-34,4.5,3),(-16,4.6,-9),.8,5);cable((18,4.9,-14),(34,4.9,0),.8,5);cable((-8,4.1,-8),(8,4.1,0),.5,4);cable((-12,4.1,36),(12,4.1,30),.7,5);cable((12,4.9,24),(31,4.9,31),.8,5)
# ---------- assemblage ----------
SUN=n_([.56,.74,.37]);SUNC=np.array([3.05,2.72,2.25])
def build():
    Vt=[];At=[]
    for q in Q: Vt+=[q['p'][[0,1,2]],q['p'][[0,2,3]]];At+=[ALB[q['mat']]*q['tint']]*2
    for v,N,uv,m,t,T in VL: Vt.append(v[T].reshape(-1,3));At+=[ALB[m]*t]*len(T)
    return np.vstack([x.reshape(-1,3) for x in Vt]).reshape(-1,3,3),np.clip(np.array(At),0,.92)
def lamps(P,N):
    o=np.zeros((len(P),3))
    for c in LAMPS:
        d=c-P;l=np.linalg.norm(d,axis=1);k=np.where((l<6.5)&((d*N).sum(1)>0))[0]
        if not len(k): continue
        u=d[k]/l[k,None];f=rt.first(P[k]+N[k]*.02,u);s=(f<0)|(f>l[k]-.16);o[k]+=(s*(u*N[k]).sum(1)*.42/(.25+l[k]**2)*np.clip(1-(l[k]/6.5)**2,0,1))[:,None]*[1,.72,.42]
    return o*3
if __name__=='__main__':
    TR,AL=build();rt.setup(TR);print(len(Q),'grandes faces',len(TR),'triangles',sum(q['la']*q['lb'] for q in Q),'m2',len(LAMPS),'lampes',flush=True)
    draft='draft' in sys.argv;rays=24 if draft else 72;kd=.5 if draft else 1;W=2048
    for q in Q: q['w'],q['h']=max(2,int(np.ceil(q['la']*q['den']*kd))+1),max(2,int(np.ceil(q['lb']*q['den']*kd))+1)
    x=y=sh=0
    for q in sorted(Q,key=lambda q:-q['h']):
        if x+q['w']+1>W: x=0;y+=sh+1;sh=0
        q['x'],q['y']=x,y;x+=q['w']+1;sh=max(sh,q['h'])
    Hh=int(np.ceil((y+sh)/64)*64);print('carte',W,Hh,flush=True);I=np.zeros((Hh,W,3),np.float32);Sv=np.zeros((Hh,W),np.float32);P=[];N=[]
    for q in Q: s,t=np.meshgrid(np.linspace(0,1,q['w']),np.linspace(0,1,q['h']));s=np.clip(s,.002,.998);t=np.clip(t,.002,.998);p=q['p'];P.append(((1-s)*(1-t))[...,None]*p[0]+(s*(1-t))[...,None]*p[1]+(s*t)[...,None]*p[2]+((1-s)*t)[...,None]*p[3]);N.append(np.repeat(q['N'][None],s.size,0))
    Pa=np.vstack([p.reshape(-1,3) for p in P]);Na=np.vstack(N);o=rt.bake(Pa,Na,rays,AL,SUN,SUNC,3);o[:,:3]+=lamps(Pa,Na);k=0
    for q,p in zip(Q,P):
        n=p.shape[0]*p.shape[1];b=o[k:k+n].reshape(q['h'],q['w'],4);k+=n;c=np.stack([nd.gaussian_filter(b[...,i],1.35,mode='nearest') for i in range(3)],-1);I[q['y']:q['y']+q['h'],q['x']:q['x']+q['w']]=c;Sv[q['y']:q['y']+q['h'],q['x']:q['x']+q['w']]=nd.gaussian_filter(b[...,3],.45,mode='nearest')
    m=Sv*0;[m.__setitem__((slice(q['y'],q['y']+q['h']),slice(q['x'],q['x']+q['w'])),1) for q in Q];j=nd.distance_transform_edt(m==0,return_distances=False,return_indices=True);I=I[j[0],j[1]];Sv=Sv[j[0],j[1]]
    enc=lambda v:(np.sqrt(np.clip(v/2.5,0,1))*255).round().astype(np.uint8)
    Image.fromarray(enc(I)).save('light.webp',quality=88,method=6);Image.fromarray((np.clip(Sv,0,1)*255).astype(np.uint8)).save('sun.webp',quality=80,method=6)
    # sommets
    C=dict(p=[],N=[],uv=[],m=[],lm=[],li=[],t=[]);T=[];n=0
    def add(p,N_,uv,m,lm,li,t,tr):
        global n_v
        for k,v in zip(('p','N','uv','lm','li'),(p,N_,uv,lm,li)): C[k].append(v)
        C['m'].append(np.full(len(p),m));C['t'].append(np.repeat(np.array(t,float)[None],len(p),0));T.append(tr+add.n);add.n+=len(p)
    add.n=0
    for q in Q: a,b,c,d=(q['x']+.5)/W,(q['y']+.5)/Hh,(q['x']+q['w']-.5)/W,(q['y']+q['h']-.5)/Hh;add(q['p'],np.repeat(q['N'][None],4,0),q['uv'],q['mat'],np.array([[a,b],[c,b],[c,d],[a,d]]),np.zeros((4,4)),q['tint'],np.array([[0,1,2],[0,2,3]]))
    P=np.vstack([v[0] for v in VL]);N=np.vstack([v[1] for v in VL]);cen=np.vstack([np.repeat(v[0].mean(0)[None],len(v[0]),0) for v in VL]);far=np.linalg.norm(cen-P,axis=1)<3;df=(cen-P)*.06;df-=N*(df*N).sum(1,keepdims=True);small=np.concatenate([np.full(len(v[0]),len(v[0])==4) for v in VL]);Pm=np.where((far&small)[:,None],P+df,P)+N*.006;li=rt.bake(Pm+N*.004,N,rays,AL,SUN,SUNC,3);li[:,:3]+=lamps(Pm,N);k=0
    for v,N_,uv,m,t,tr in VL: add(v,N_,uv,m,np.full((len(v),2),1.0),np.maximum(li[k:k+len(v)],1e-6),t,tr);k+=len(v)
    for k in C: C[k]=np.concatenate(C[k])
    # uv près de zéro : i16 au pas de 4 mm
    uv=np.round(C['uv']*250);b=np.zeros((add.n,28),np.uint8);b[:,0:6]=np.round(C['p']*600).astype('<i2').view(np.uint8).reshape(-1,6);b[:,6]=C['m'];b[:,7]=(C['lm'][:,0]>=1);b[:,8:11]=np.round(C['N']*127).astype(np.int8).view(np.uint8);b[:,12:16]=uv.astype('<i2').view(np.uint8).reshape(-1,4);b[:,16:20]=np.round(C['lm']*65535).astype('<u2').view(np.uint8).reshape(-1,4);b[:,20:23]=enc(C['li'][:,:3]);b[:,23]=np.round(np.clip(C['li'][:,3],0,1)*255);b[:,24:27]=np.round(np.clip(C['t']/1.6,0,1)*255)
    T=np.vstack(T);u,f,inv=np.unique(b,axis=0,return_index=True,return_inverse=True);o=np.argsort(f);rk=np.empty_like(o);rk[o]=np.arange(len(o));b=u[o];T=rk[inv.ravel()][T];T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]
    dl=b.view('<u2').reshape(len(b),-1);z=np.diff(np.r_[0,T.ravel()]).astype('<i4');z=((z<<1)^(z>>31)).astype('<u4').view(np.uint8).reshape(-1,4).T.tobytes()
    # sondes pour les personnes : lumière à 1,1 m, par mètre
    cs=sorted(cells);g=np.zeros((Z1-Z0,X1-X0,8),np.uint8);pp=np.array([(x+.5,1.1,z+.5) for x,z in cs]);ins=np.array([any(t[0]<p[0]<t[3] and t[2]<p[2]<t[5] and t[1]<1.1<t[4] for t in THINGS) for p in pp]);up=rt.bake(pp,np.repeat([[0,1.,0]],len(pp),0),rays*2,AL,SUN,SUNC,3);dn=sum(rt.bake(pp,np.repeat([d],len(pp),0),rays,AL,SUN,SUNC,3) for d in ([1.,0,0],[-1.,0,0],[0,0,1.],[0,0,-1.],[0,-1.,0]))/5
    for (x,zc),a,d,s in zip(cs,up,dn,ins): g[zc-Z0,x-X0]=np.r_[enc(a[:3]),0 if s else 255,enc(d[:3]),int(a[3]*255)]
    ok=g[...,3]>0;j=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True);g=g[j[0],j[1]]
    h=json.dumps(dict(n=len(b),t=len(T),sun=[round(float(v),4) for v in SUN],sunc=SUNC.tolist(),grid=[X0,Z0,X1-X0,Z1-Z0],site=SITE,indoor=sorted(INDOOR),lamps=[[round(float(v),2) for v in l] for l in LAMPS])).encode();h+=b' '*(-(len(h)+4)%4);raw=struct.pack('<I',len(h))+h+b.T.tobytes()+z+g.tobytes();gz=gzip.compress(raw,9,mtime=0);open('world.bin.gz','wb').write(gz);print(len(b),'sommets',len(T),'triangles',len(gz)//1024,'Ko');import os;print(os.path.getsize('light.webp')//1024,os.path.getsize('sun.webp')//1024,'Ko lumière')
