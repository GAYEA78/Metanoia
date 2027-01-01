# Matières raccordables 512², faites ici : couleur + relief
import numpy as np
from PIL import Image
from scipy import ndimage as nd
S=512;rng=np.random.RandomState(4)
def nz(b,seed,ax=(1,1)):
    r=np.random.RandomState(seed).normal(size=(S,S));f=np.fft.fft2(r);y=np.fft.fftfreq(S)[:,None]*ax[0];x=np.fft.fftfreq(S)[None]*ax[1];k=np.hypot(x,y)*S;k[0,0]=1;f*=k**-b*(k>.5);o=np.fft.ifft2(f).real;o-=o.mean();return o/o.std()
g=np.indices((S,S))/S;Y,X=g
mix=lambda a,b,t:np.array(a)*(1-t[...,None])+np.array(b)*t[...,None]
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
wrap=lambda a,s:nd.gaussian_filter(a,s,mode='wrap')
def out(c,h): h=(h-h.min())/(h.max()-h.min()+1e-9);return np.clip(c,0,1),h
def slabs(n,m,sh,gap,seed): # dalles ou briques : numéro et distance au joint
    r=np.floor(Y*m).astype(int);x=(X*n+(r%2)*sh)%n;c=np.floor(x).astype(int);fx,fy=x-c,Y*m-r;d=np.minimum(np.minimum(fx,1-fx)/n,np.minimum(fy,1-fy)/m);d=d+nz(1.4,seed)*.0009;rn=np.random.RandomState(seed).uniform(size=(m,n));return rn[r,c],sm(gap*.5,gap,d),d
L=[]
# 0 dalles de béton usé (2 m)
v,j,d=slabs(2,2,0,.006,1);a=nz(1.6,2);b=nz(.9,3);st=sm(.6,1.8,nz(1.9,5));cr=np.abs(nz(1.7,6));crack=(1-sm(.0,.022,cr))*sm(.5,1.2,nz(1.8,7));c=mix([.56,.54,.505],[.66,.64,.60],sm(-1.6,1.6,a+(v-.5)*1.6));c*=(1+b*.022)[...,None];c=mix(c,[.44,.415,.38],st*.45);c=mix(c,[.30,.285,.26],(1-j)*.85);c=mix(c,[.28,.265,.24],crack*.8);L.append(out(c,j*1.0+b*.03+a*.05-crack*.5))
# 1 sol de sel tassé (2 m)
a=nz(1.5,11);b=nz(.8,12);p=nd.maximum_filter((np.random.RandomState(13).uniform(size=(S,S))>.9975)*1.,5,mode='wrap');p=wrap(p,1.0);c=mix([.66,.62,.56],[.88,.86,.83],sm(-1.3,1.3,a+.5*nz(1.9,15)));c*=(1+b*.03)[...,None];c=mix(c,[.50,.45,.385],sm(.5,1.8,nz(1.6,14))*.65);c=mix(c,[.72,.69,.64],p*.7);L.append(out(c,a*.25+b*.12+p*1.1))
# 2 enduit peint (3 m) : taches, coulures, éclats
a=nz(1.8,21);b=nz(.7,22);dr=sm(.5,2.0,nz(1.6,23,(1.6,.18)));ch=sm(1.35,1.42,nz(1.45,24)+.25*nz(.9,25));c=mix([.80,.79,.77],[.90,.89,.87],sm(-1.5,1.5,a));c*=(1+b*.014)[...,None];c=mix(c,[.60,.58,.55],dr*.35);c=mix(c,[.52,.49,.45],ch*.9);L.append(out(c,a*.10+b*.05-ch*.9))
# 3 briques (2 m)
v,j,d=slabs(8,24,.5,.0045,31);a=nz(1.5,32);b=nz(.7,33);c=mix([.50,.29,.215],[.66,.42,.32],np.clip(v*.8+a*.12+.1,0,1));c*=(1+b*.05)[...,None];c=mix(c,[.80,.78,.74],sm(.7,2.1,nz(1.8,34))*.55);c=mix(c,[.62,.60,.56],(1-j)*.9);L.append(out(c,j+b*.07+a*.05))
# 4 planches (1 m)
n=6;r=np.floor(X*n).astype(int);f=X*n-r;rv=np.random.RandomState(41).uniform(size=n)[r];gr=nz(1.1,42,(1.3,.06));a=nz(1.7,43);ring=np.sin((X*60+gr*1.1+rv*40+a*.6)*2.0);d=np.minimum(f,1-f)/n;j=sm(.0022,.006,d);kn=np.zeros((S,S))
for q in range(7): kx,ky=rng.uniform(size=2);dx=np.minimum(abs(X-kx),1-abs(X-kx));dy=np.minimum(abs(Y-ky),1-abs(Y-ky));kn=np.maximum(kn,1-sm(.004,.016,np.hypot(dx,dy*.6)))
c=mix([.44,.325,.215],[.63,.49,.345],np.clip(.5+.22*ring+gr*.14+(rv-.5)*.5,0,1));c=mix(c,[.55,.52,.47],sm(.2,1.8,a)*.35);c=mix(c,[.22,.15,.10],np.maximum(kn*.75,(1-j)*.92));L.append(out(c,j+ring*.05+gr*.07-kn*.15))
# 5 tôle peinte à nervures (1,5 m), rouille aux bords
w=np.abs(((X*10)%1)-.5)*2;rib=sm(.25,.55,w);a=nz(1.7,51);b=nz(.8,52);ru=sm(1.75,2.05,nz(1.5,53)+.35*(1-rib));c=mix([.74,.75,.75],[.84,.85,.85],sm(-1.5,1.5,a));c*=(1+b*.012)[...,None]*(.74+.26*rib)[...,None];c=mix(c,[.40,.24,.14],ru*.85);c=mix(c,[.58,.57,.55],sm(.6,2.0,nz(1.7,54,(1.7,.15)))*.35);L.append(out(c,rib+ru*.06+b*.01))
# 6 tuiles (1,6 m)
m=8;r=np.floor(Y*m).astype(int);f=Y*m-r;x=(X*10+(r%2)*.5)%10;ci=np.floor(x).astype(int);h=np.sqrt(np.clip(1-((x-ci)*2-1)**2,0,1));v=np.random.RandomState(61).uniform(size=(m,10))[r,ci];a=nz(1.6,62);c=mix([.55,.30,.21],[.72,.46,.34],np.clip(v*.7+a*.14+.15,0,1));c=mix(c,[.66,.63,.57],sm(.8,2.0,nz(1.7,63))*.5);c*=(.55+.45*h*sm(0,.10,1-f))[...,None];L.append(out(c,h*.8+f*.5))
# 7 acier sombre (1 m)
a=nz(1.7,71);b=nz(.6,72,(.25,1));c=mix([.30,.31,.33],[.40,.41,.42],sm(-1.5,1.5,a));c*=(1+b*.04)[...,None];c=mix(c,[.37,.235,.15],sm(1.1,1.7,nz(1.5,73))*.8);L.append(out(c,a*.1+b*.08))
Image.fromarray((np.vstack([c for c,h in L])*255).astype('uint8')).save('mat.webp',quality=78,method=6);Image.fromarray((np.vstack([h for c,h in L])*255).astype('uint8')).save('rel.webp',quality=70,method=6)
I=Image.new('RGB',(2048,1024))
for k,(c,h) in enumerate(L): I.paste(Image.fromarray((c*255).astype('uint8')),((k%4)*512,(k//4)*512))
I.resize((1400,700)).save('tex.png')
np.save('albedo.npy',np.array([c.mean((0,1)) for c,h in L]))
