# Carabine originale, échelle réelle : 0,86 m. Avant = +z, haut = y, mètres. Matières : 0 corps, 1 garnitures, 2 métal, 3 lumière, 4 gant, 5 manche, 6 verre
import numpy as np,rt,json
parts=[]
def add(V,T,m): parts.append((np.asarray(V,float),np.asarray(T,int),m))
def prism(side,w,m,cut=.004,x0=0,steps=2):
    s=np.array(side,float);a=sum(s[i][0]*s[(i+1)%len(s)][1]-s[(i+1)%len(s)][0]*s[i][1] for i in range(len(s)));s=s if a>0 else s[::-1];n=len(s)
    # arêtes adoucies : on rentre le contour le long des bissectrices
    def inset(d):
        o=[]
        for i in range(n):
            p,q,r=s[i-1],s[i],s[(i+1)%n];u=(q-p)/np.linalg.norm(q-p);v=(r-q)/np.linalg.norm(r-q);nu,nv=np.array([-u[1],u[0]]),np.array([-v[1],v[0]]);b=nu+nv;k=d/max(.35,(1+nu@nv));o.append(q+b*k)
        return np.array(o)
    rings=[]
    for t in np.linspace(0,np.pi/2,steps+1): rings.append((inset(cut*(1-np.cos(t))) if 0 else inset(cut*(1-np.sin(np.pi/2-t))),w-cut+cut*np.sin(t)))
    R=[];lay=[(r,-h) for r,h in rings[::-1]]+[(r,h) for r,h in rings]
    for r,h in lay: R+=[[x0+h,p[1],p[0]] for p in r]
    T=[]
    for i in range(len(lay)-1):
        for k in range(n): j=(k+1)%n;a_,b_,c_,d_=i*n+k,i*n+j,(i+1)*n+k,(i+1)*n+j;T+=[[a_,c_,b_],[b_,c_,d_]]
    from scipy.spatial import Delaunay
    import matplotlib.path as mp
    for base,sg in ((0,-1),((len(lay)-1)*n,1)):
        P=lay[0][0] if sg<0 else lay[-1][0];idx=list(range(n)) # découpe en oreilles
        def ar(a,b,c): return (P[b][0]-P[a][0])*(P[c][1]-P[a][1])-(P[b][1]-P[a][1])*(P[c][0]-P[a][0])
        g=0
        while len(idx)>2 and g<400:
            g+=1
            for k in range(len(idx)):
                a_,b_,c_=idx[k-1],idx[k],idx[(k+1)%len(idx)]
                if ar(a_,b_,c_)<=1e-12: continue
                if any(ar(a_,b_,p)>=0 and ar(b_,c_,p)>=0 and ar(c_,a_,p)>=0 for p in idx if p not in (a_,b_,c_)): continue
                T.append([base+a_,base+b_,base+c_] if sg<0 else [base+a_,base+c_,base+b_]);idx.pop(k);break
            else: break
    V=np.array(R);T=np.array(T);c=V.mean(0) # orientation : vers l'extérieur
    add(V,T[:,::-1] if np.sum(np.einsum('ij,ij->i',np.cross(V[T[:,1]],V[T[:,2]]),V[T[:,0]]))<0 else T,m)
def lathe(prof,y,m,n=20,x=0):
    R=[[x+r*np.sin(2*np.pi*k/n),y+r*np.cos(2*np.pi*k/n),z] for z,r in prof for k in range(n)];T=[]
    for i in range(len(prof)-1):
        for k in range(n): j=(k+1)%n;a,b,c,d=i*n+k,i*n+j,(i+1)*n+k,(i+1)*n+j;T+=[[a,b,c],[b,d,c]]
    V=np.array(R);T=np.array(T);add(V,T if np.sum(np.einsum('ij,ij->i',np.cross(V[T[:,1]],V[T[:,2]]),V[T[:,0]]))>0 else T[:,::-1],m)
Y=.03 # axe du canon
prism([(-.115,-.012),(-.12,.05),(-.10,.064),(.135,.064),(.145,.05),(.145,-.004),(.05,-.02),(.035,-.03),(-.02,-.03),(-.03,-.014)],.0215,0,.005)
prism([(-.095,.018),(-.09,.03),(.03,.03),(.035,.018)],.0006,2,.0002,.0217);prism([(.045,.012),(.045,.042),(.115,.042),(.12,.03),(.115,.012)],.0008,2,.0003,.0217)
for z in (-.07,.0,.128):
    for s in (-1,1): lathe([(0,0),(0,0)],0,2) if 0 else prism([(z+.004*np.cos(a),.002+.004*np.sin(a)) for a in np.linspace(0,6.28,11)[:-1]],.0012,2,.0004,s*.0215)
# garde-main à fentes biseautées
prism([(.147,.0),(.147,.060),(.41,.056),(.425,.046),(.425,.014),(.40,.002),(.2,-.006)],.0235,0,.008)
for z in np.arange(.175,.39,.052): prism([(z,.020),(z+.008,.040),(z+.038,.040),(z+.030,.020)],.0012,1,.0004,.0236);prism([(z,.020),(z+.008,.040),(z+.038,.040),(z+.030,.020)],.0012,1,.0004,-.0236)
prism([(.155,.0),(.155,.005),(.4,.008),(.4,.004),(.2,-.003)],.0242,3,.0004)
# rail supérieur
prism([(-.1,.062),(-.1,.070),(.40,.068),(.40,.060)],.0095,1,.0015)
for z in np.arange(-.095,.39,.0125): prism([(z,.0685),(z+.001,.0745),(z+.0065,.0745),(z+.0075,.0685)],.0102,1,.0008,steps=1)
# canon, évent, frein de bouche
lathe([(.40,.0),(.40,.0095),(.47,.0092),(.472,.0125),(.492,.0125),(.494,.0088),(.515,.0086)],Y,2);lathe([(.512,.0),(.512,.0118),(.516,.0135),(.522,.0135),(.524,.0112),(.532,.0112),(.534,.0135),(.541,.0135),(.543,.0112),(.551,.0112),(.553,.0135),(.566,.0130),(.568,.0075),(.55,.0070),(.55,.0)],Y,2,22)
# puits, chargeur courbe court, à nervures
prism([(.028,-.026),(.045,-.045),(.108,-.033),(.112,-.008)],.0185,0,.004)
MAG0=len(parts)
for m_ in (0,):
    a=[(.050,-.038),(.056,-.085),(.070,-.130),(.090,-.168),(.137,-.148),(.122,-.115),(.112,-.075),(.106,-.030)];prism(a,.0125,1,.004);prism([(.086,-.160),(.088,-.176),(.143,-.155),(.137,-.140)],.0148,1,.003)
for k in range(4): y=-.062-.024*k;prism([(.066+.006*k,y),(.066+.006*k,y-.006),(.101+.0075*k,y+.006),(.101+.0075*k,y+.012)],.0009,1,.0003,.0128);prism([(.066+.006*k,y),(.066+.006*k,y-.006),(.101+.0075*k,y+.006),(.101+.0075*k,y+.012)],.0009,1,.0003,-.0128)
MAG1=len(parts)
# poignée, pontet, détente, sélecteur
prism([(-.030,-.016),(-.052,-.060),(-.074,-.112),(-.070,-.122),(-.036,-.118),(-.028,-.108),(-.012,-.060),(.004,-.024)],.0145,1,.007)
prism([(-.004,-.026),(-.004,-.030),(.004,-.056),(.040,-.056),(.050,-.046),(.050,-.041),(.038,-.051),(.007,-.051),(.0005,-.028)],.0045,2,.001);prism([(.012,-.024),(.016,-.044),(.020,-.046),(.021,-.041),(.019,-.024)],.0032,2,.001)
prism([(-.042,.000),(-.046,.006),(-.020,.008),(-.018,.003)],.003,2,.001,.0235)
# crosse : tube, appui-joue ajouré, plaque
lathe([(-.11,0),(-.11,.0155),(-.27,.0155),(-.272,0)],.036,2);prism([(-.17,.060),(-.165,.012),(-.215,-.006),(-.300,-.040),(-.322,-.042),(-.326,.058),(-.31,.064)],.0165,1,.006);prism([(-.322,-.046),(-.334,-.040),(-.336,.058),(-.323,.064)],.0185,2,.004);prism([(-.20,.018),(-.215,.008),(-.285,-.018),(-.30,-.012),(-.30,.018)],.0172,0,.001)
# viseur bas, fenêtre ouverte
prism([(-.035,.072),(-.035,.083),(.04,.083),(.04,.072)],.013,2,.002)
fr=[];n=28
for z in (-.022,.03):
    for r in (1,.82):
        for k in range(n): a=2*np.pi*k/n;c,s=np.cos(a),np.sin(a);q=(abs(c)**4+abs(s)**4)**-.25;fr.append([.021*r*s*q,.1055+.0205*r*c*q,z])
T=[]
for k in range(n): j=(k+1)%n;a,b,c,d=k,n+k,2*n+k,3*n+k;a2,b2,c2,d2=j,n+j,2*n+j,3*n+j;T+=[[a,a2,c],[a2,c2,c],[b,d,b2],[b2,d,d2],[a,b,a2],[a2,b,b2],[c,c2,d],[c2,d2,d]]
add(fr,np.array(T)[:,::-1],1)
prism([(.07,.072),(.072,.088),(.078,.088),(.084,.072)],.002,2,.0006)
# cache-culasse et levier
prism([(-.055,.046),(-.055,.056),(.05,.056),(.05,.046)],.0006,1,.0002,.0218);prism([(-.065,.05),(-.06,.060),(-.045,.060),(-.045,.05)],.006,2,.002,-.027)
NG=len(parts)
if __name__=='__main__':
    V=np.vstack([p[0] for p in parts]);o=np.cumsum([0]+[len(p[0]) for p in parts]);T=np.vstack([p[1]+k for p,k in zip(parts,o)]);M=np.concatenate([np.full(len(p[0]),p[2]) for p in parts]);print(len(T),V.min(0),V.max(0))
    col=np.array([[.42,.44,.46],[.15,.16,.17],[.3,.31,.33],[.3,.8,.9],[.2,.2,.2],[.4,.4,.4],[.1,.2,.3]])[M]
    F=V[T];n=np.cross(F[:,1]-F[:,0],F[:,2]-F[:,0]);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12);V2=F.reshape(-1,3);T2=np.arange(len(V2)).reshape(-1,3)
    from PIL import Image
    a=rt.view(V2,T2,np.repeat(col[T[:,0]],3,0),[1.0,.25,.35],[0,-.02,.11],40,1200,620);b=rt.view(V2,T2,np.repeat(col[T[:,0]],3,0),[-.30,.22,-.55],[0,-.0,.12],45,1200,620);S=Image.new('RGB',(1200,1240));S.paste(a,(0,0));S.paste(b,(0,620));S.save('gun.png')
