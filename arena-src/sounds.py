# Sons synthétisés ici, aucun échantillon : WAV → FLAC, rangés dans un seul fichier
import numpy as np,subprocess,struct,json
from scipy import signal as sg
R=44100;rng=np.random.RandomState(5);t_=lambda d:np.arange(int(R*d))/R
def noise(d): return rng.normal(size=int(R*d))
def flt(x,lo=None,hi=None,o=2):
    if lo and hi: return sg.sosfilt(sg.butter(o,[lo,hi],'band',fs=R,output='sos'),x)
    return sg.sosfilt(sg.butter(o,lo or hi,'high' if lo else 'low',fs=R,output='sos'),x)
def env(d,a,k): t=t_(d);return np.minimum(t/max(a,1e-5),1)*np.exp(-t/k)
def put(o,x,at,g=1): i=int(at*R);n=min(len(x),len(o)-i);o[i:i+n]+=x[:n]*g;return o
def modes(fs,ds,gs,d): t=t_(d);return sum(g*np.sin(2*np.pi*f*t+rng.uniform(0,6))*np.exp(-t/q) for f,q,g in zip(fs,ds,gs))
def sat(x,k): return np.tanh(x*k)/np.tanh(k)
def norm(x,p=.9): return x/np.max(np.abs(x))*p
def fade(x,d=.02): n=int(R*d);x[-n:]*=np.linspace(1,0,n);return x
def shot(seed):
    global rng;rng=np.random.RandomState(seed);o=np.zeros(int(R*.62));v=lambda a:1+rng.uniform(-a,a)
    # onde de Friedlander : surpression brève puis creux
    t=t_(.02);fr=(1-t/.0011)*np.exp(-t/.0011*.9);put(o,fr,0,1.5)
    put(o,flt(noise(.06),1800*v(.05),9500)*env(.06,.0002,.007),0,.95)
    put(o,flt(noise(.16),350,2600*v(.06))*env(.16,.0006,.026),.0005,1.25)
    t=t_(.24);f=62+125*np.exp(-t/.018);put(o,np.sin(2*np.pi*np.cumsum(f)/R)*np.exp(-t/.062)*np.minimum(t/.001,1),.0008,1.15)
    put(o,flt(noise(.5),120,900)*env(.5,.004,.085),.004,.5) # corps grave
    put(o,flt(noise(.55),700,5200)*env(.55,.012,.11),.012,.13) # souffle
    o=sat(o,1.9)
    put(o,modes([2140*v(.02),3310*v(.02),4870,6120],[.018,.012,.009,.006],[.5,.4,.3,.2],.09),.021,.075);put(o,flt(noise(.02),2500,9000)*env(.02,.0003,.004),.021,.12);put(o,flt(noise(.03),1500,7000)*env(.03,.0003,.006),.052,.13);put(o,modes([1480,2630,3920],[.014,.01,.008],[.5,.4,.3],.06),.052,.05)
    return fade(norm(o,.94),.05)
def far(seed): # autre carabine, entendue de loin : plus sourde, avec des retours
    global rng;rng=np.random.RandomState(seed);o=np.zeros(int(R*1.0));put(o,flt(noise(.25),160,1700)*env(.25,.0012,.034),0,1.2);t=t_(.3);put(o,np.sin(2*np.pi*np.cumsum(58+85*np.exp(-t/.025))/R)*np.exp(-t/.075),0,.95);put(o,flt(noise(.05),1400,4200)*env(.05,.0006,.008),0,.5)
    o=sat(o,1.5)
    for k in range(7): d=.05+.07*k+rng.uniform(-.02,.02);put(o,flt(noise(.3),150,1100-90*k)*env(.3,.006,.05+.012*k),d,.20*.72**k)
    return fade(norm(o,.9),.15)
def step(kind,seed):
    global rng;rng=np.random.RandomState(seed);o=np.zeros(int(R*.26));v=lambda a:1+rng.uniform(-a,a)
    def hit(at,g):
        if kind=='slab': put(o,flt(noise(.07),90,420*v(.15))*env(.07,.0015,.016),at,1.5*g);put(o,flt(noise(.05),900,4200)*env(.05,.0008,.007),at,.42*g);put(o,flt(noise(.12),2500,7000)*env(.12,.01,.03),at+.006,.06*g)
        if kind=='salt':
            put(o,flt(noise(.08),80,330)*env(.08,.003,.02),at,1.0*g)
            for q in range(46): put(o,flt(noise(.006),rng.uniform(1200,3200),rng.uniform(4200,9000))*env(.006,.0002,.0012),at+abs(rng.normal())*.034,rng.uniform(.1,.55)*g)
        if kind=='wood': put(o,modes([112*v(.06),196*v(.06),318*v(.05),487],[.045,.034,.022,.014],[1,.8,.5,.3],.2),at,.55*g);put(o,flt(noise(.05),300,2400)*env(.05,.0008,.008),at,.6*g)
    hit(.004,1);hit(.055+rng.uniform(0,.02),.5);put(o,flt(noise(.12),500,2200)*env(.12,.03,.03),.02,.05) # tissu
    return fade(norm(o,.8),.03)
def metal(fs,d,g=1,cl=.3): o=modes([f*(1+rng.uniform(-.02,.02)) for f in fs],[.02+.012*rng.uniform() for f in fs],[1/(1+i*.4) for i in range(len(fs))],d);put(o,flt(noise(.02),1800,8000)*env(.02,.0002,.0035),0,cl*3);return o*g
S={}
for k in range(4): S['shot%d'%k]=shot(20+k)
for k in range(3): S['far%d'%k]=far(40+k)
for s in ('slab','salt','wood'):
    for k in range(5): S[s+str(k)]=step(s,{'slab':60,'salt':70,'wood':80}[s]+k)
rng=np.random.RandomState(9);o=np.zeros(int(R*2.35)) # recharge : verrou, sortie, prise, entrée, tape, culasse
put(o,metal([1700,2900,4300],.08),.10,.35);put(o,flt(noise(.16),600,3800)*env(.16,.05,.05),.12,.22);put(o,metal([900,1500,2700],.1),.24,.25);put(o,flt(noise(.3),250,1400)*env(.3,.1,.08),.55,.16);put(o,flt(noise(.1),300,2000)*env(.1,.01,.02),.86,.35);put(o,metal([620,1180,2100,3400],.12),1.17,.5);put(o,flt(noise(.08),100,500)*env(.08,.001,.018),1.18,.9);put(o,metal([780,1350,2500],.1),1.33,.3);put(o,flt(noise(.11),900,5200)*env(.11,.06,.05),1.78,.3);put(o,metal([1250,2050,3300,5200],.11),1.90,.62);put(o,metal([980,1750,2900,4600],.12),2.03,.75);put(o,flt(noise(.06),120,600)*env(.06,.001,.014),2.03,.7);S['reload']=fade(norm(o,.55))
S['dry']=fade(norm(metal([2300,3700,5200],.07),.35))
o=np.zeros(int(R*.5));put(o,modes([1046.5,2093,3139.5,1568],[.16,.11,.05,.12],[1,.5,.2,.45],.45),.0,.8);put(o,flt(noise(.02),2500,9000)*env(.02,.0002,.004),0,1.2);put(o,flt(noise(.05),150,700)*env(.05,.001,.012),0,1.0);S['head']=fade(norm(o,.75)) # coup à la tête
o=np.zeros(int(R*.16));put(o,flt(noise(.08),140,900)*env(.08,.0008,.016),0,1);put(o,flt(noise(.03),1200,4000)*env(.03,.0005,.006),0,.35);S['body']=fade(norm(o,.6))
o=np.zeros(int(R*.3));put(o,flt(noise(.1),70,420)*env(.1,.001,.03),0,1.6);put(o,flt(noise(.05),700,2600)*env(.05,.0006,.01),0,.5);S['hurt']=fade(norm(o,.8))
for k in range(3): rng=np.random.RandomState(90+k);o=np.zeros(int(R*.3));put(o,flt(noise(.05),700,5200)*env(.05,.0003,.008),0,1);put(o,flt(noise(.25),1800,6500)*env(.25,.01,.05),.01,.16);put(o,modes([rng.uniform(1500,2600),rng.uniform(3000,4200)],[.03,.02],[.25,.15],.1),0,1);S['wall%d'%k]=fade(norm(o,.55))
for k in range(2): rng=np.random.RandomState(95+k);t=t_(.11);f=3600*np.exp(-t/.07)+900;S['whizz%d'%k]=fade(norm(flt(noise(.11),900,8000)*np.exp(-((t-.012)/.016)**2)+.6*np.sin(2*np.pi*np.cumsum(f)/R)*np.exp(-((t-.014)/.014)**2)*.5,.7),.01)
rng=np.random.RandomState(7);o=np.zeros(int(R*.55));put(o,flt(noise(.14),60,320)*env(.14,.004,.04),.0,1.3);put(o,flt(noise(.2),200,1500)*env(.2,.03,.05),.02,.4);put(o,flt(noise(.1),70,380)*env(.1,.002,.03),.16,1);put(o,metal([720,1310,2400],.12),.17,.22);S['fall']=fade(norm(o,.6))
t=t_(.13);S['beep']=fade(norm(np.sin(2*np.pi*1480*t)*np.minimum(t/.002,1)*np.exp(-t/.05)+.3*np.sin(2*np.pi*2960*t)*np.exp(-t/.03),.5))
o=np.zeros(int(R*.9));[put(o,(np.sin(2*np.pi*f*t_(.16))*env(.16,.003,.06)),a,.8) for a,f in ((0,740),(.14,988),(.28,1318))];put(o,metal([900,1700],.1),0,.2);S['armed']=fade(norm(o,.5))
o=np.zeros(int(R*1.0));[put(o,np.sin(2*np.pi*f*t_(.4))*env(.4,.004,.12)+.3*np.sin(4*np.pi*f*t_(.4))*env(.4,.004,.06),a,.7) for a,f in ((0,659),(.11,880),(.22,1318))];S['safe']=fade(norm(o,.5))
rng=np.random.RandomState(3);o=np.zeros(int(R*2.6));put(o,flt(noise(2.5),30,420)*env(2.5,.004,.5),0,2.2);t=t_(1.2);put(o,np.sin(2*np.pi*np.cumsum(30+70*np.exp(-t/.09))/R)*np.exp(-t/.35),0,1.5);put(o,flt(noise(.6),500,4000)*env(.6,.001,.06),0,.9);put(o,flt(noise(2.2),900,3500)*env(2.2,.2,.45),.1,.12);S['boom']=fade(norm(sat(o,1.6),.95),.4)
rng=np.random.RandomState(12);o=np.zeros(int(R*6));n=flt(noise(6),70,520,1);l=1+.5*np.sin(2*np.pi*t_(6)/6*2)+.3*np.sin(2*np.pi*t_(6)/6*3+1);o=n*l;f=int(R*.8);o[:f]=o[:f]*np.linspace(0,1,f)+o[-f:]*np.linspace(1,0,f);o=o[:-f];S['wind']=norm(o,.3)
# réponses des lieux : dehors (retours des murs), dedans (dense), par côté
def ir(kind,ch):
    global rng;rng=np.random.RandomState({'out':200,'in':220}[kind]+ch)
    if kind=='out':
        o=np.zeros(int(R*1.5))
        for k in range(26): d=.028+.55*rng.uniform()**1.5;x=flt(noise(.03),200,max(900,5200-6500*d))*env(.03,.0006,.004);put(o,x,d,.55*np.exp(-d/.17)*rng.choice([-1,1]))
        put(o,flt(noise(1.35),170,2300)*env(1.35,.05,.28),.04,.050)
    else:
        o=np.zeros(int(R*.8))
        for k in range(44): d=.004+.075*rng.uniform();o[int(d*R)]+=rng.choice([-1,1])*.55*np.exp(-d/.05)
        o=flt(o,120,7000,1);put(o,flt(noise(.78),140,4200)*env(.78,.006,.105),.008,.16)
    return fade(o,.1)
for k in ('out','in'): a,b=ir(k,0),ir(k,1);g=.9/max(abs(a).max(),abs(b).max());S['ir_'+k]=np.stack([a*g,b*g],1)
out=[];H={};off=0
for k,x in S.items():
    c=1 if x.ndim==1 else 2;p=(np.clip(x,-1,1)*32767*.98).astype('<i2').tobytes();sr=R if k[:4] in('shot','head') or k in('reload','dry') else 32000 if k!='wind' else 8000
    f=subprocess.run(['ffmpeg','-v','error','-f','s16le','-ar',str(R),'-ac',str(c),'-i','-','-ar',str(sr),'-compression_level','12','-f','flac','-'],input=p,capture_output=True).stdout;H[k]=[off,len(f)];out.append(f);off+=len(f)
h=json.dumps(H).encode();open('sounds.bin','wb').write(struct.pack('<I',len(h))+h+b''.join(out));print(len(S),'sons',(off+len(h))//1024,'Ko')
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
fig,ax=plt.subplots(3,4,figsize=(15,8))
for a,k in zip(ax.flat,['shot0','far0','slab0','salt0','wood0','reload','head','body','wall0','whizz0','fall','beep']): a.specgram(S[k]+1e-7*rng.normal(size=len(S[k])),256,R,noverlap=200,vmin=-130,vmax=-40);a.set_title(k);a.set_ylim(0,12000)
plt.tight_layout();plt.savefig('sounds.png',dpi=60)
import scipy.io.wavfile as w;[w.write(f'/tmp/{k}.wav',R,(S[k]*32000).astype('<i2')) for k in S if S[k].ndim==1]
