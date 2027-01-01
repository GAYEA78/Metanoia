import numpy as np, os, json
D='/home/claude/mh/mh/makehuman/data/'
T=D+'targets/'
def base():
    V=[];U=[];F=[];FU=[];G=[];g=None
    for l in open(D+'3dobjs/base.obj'):
        if l[:2]=='v ':V.append([float(x) for x in l.split()[1:4]])
        elif l[:3]=='vt ':U.append([float(x) for x in l.split()[1:3]])
        elif l[:2]=='g ':g=l.split()[1]
        elif l[:2]=='f ':
            p=[x.split('/') for x in l.split()[1:]]
            F.append([int(x[0])-1 for x in p]);FU.append([int(x[1])-1 for x in p]);G.append(g)
    return np.array(V),np.array(U),F,FU,G
def target(V,name,w):
    if not w:return
    for l in open(T+name+'.target'):
        if l[0]=='#' or not l.strip():continue
        i,x,y,z=l.split();V[int(i)]+=w*np.array([float(x),float(y),float(z)])
def shape(V,eth=(0,1,0),muscle=1.0,ideal=1.0,heavy=0.0,extra={}):
    for e,w in zip(('african','caucasian','asian'),eth): target(V,f'macrodetails/{e}-male-young',w)
    for m,mw in (('averagemuscle',1-min(muscle,1)),('maxmuscle',muscle)):
        for h,hw in (('averageweight',1-heavy),('maxweight',heavy)):
            target(V,f'macrodetails/universal-male-young-{m}-{h}',mw*hw)
            target(V,f'macrodetails/proportions/male-young-{m}-{h}-idealproportions',mw*hw*ideal)
    for k,w in extra.items():
        for s in (('l-','r-') if k.startswith('*') else ('',)):
            target(V,k.replace('*',s),w) if not k.startswith('*') else target(V,'armslegs/'+s+k[1:],w)
    return V
