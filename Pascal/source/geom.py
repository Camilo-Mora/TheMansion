import numpy as np,cv2,json,base64
from scipy.interpolate import LinearNDInterpolator,NearestNDInterpolator,splprep,splev
from scipy.ndimage import gaussian_filter,distance_transform_edt as edt,map_coordinates
from matplotlib.path import Path
E0,N0,Z0=214,134,1542
U=(22.29,-4409.55,3746.12);L=(16.527,-3208.07,2837.6)
def W(t,P):
    P=np.asarray(P,float);s,a,b=t
    return np.c_[(P[:,0]-a)/s-E0, -((b-P[:,1])/s-N0)]   # x east, z south
R='/tmp/TheMansion/Final/Level_'
up=cv2.imread(R+'Upper.png').astype(int);lo=cv2.imread(R+'Lower.png').astype(int)
near=lambda im,c,t:(np.abs(im-np.array(c)).max(2)<=t)
def smooth(c,t,sm=.6,step=.4):
    p=W(t,c[:,0,:]); p=np.r_[p,p[:1]]
    d=np.r_[True,np.hypot(*np.diff(p,axis=0).T)>1e-6];p=p[d]
    tck,_=splprep(p[:-1].T.tolist() if 0 else p.T.tolist(),s=len(p)*(sm*.12)**2,per=True)
    n=int(np.hypot(*np.diff(p,axis=0).T).sum()/step)
    return np.array(splev(np.linspace(0,1,n,endpoint=False),tck)).T
def big(m,k=5):
    m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((k,k),np.uint8))
    c,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);return max(c,key=cv2.contourArea)
G={}
# patios: light floor + planting, bounded by black outline
rooms=dict(R1=(126,84,298,171,'n'),R2=(364,138,451,309,'e'),R3=(131,633,219,804,'w'),R4=(234,891,321,1062,'w'),R5=(461,680,549,851,'e'),R6=(449,898,537,1068,'e'))
box=dict(R1=(92,4,300,84),R2=(451,100,530,310),R3=(50,595,131,806),R4=(152,853,234,1063),R5=(549,642,628,853),R6=(537,860,616,1070))
dark=lo.max(2)<70
G['rooms']={};G['patios']={}
for k,(x0,y0,x1,y1,f) in rooms.items():
    a=W(L,[(x0,y0),(x1,y1)]);G['rooms'][k]=dict(x0=a[0,0],z0=a[0,1],x1=a[1,0],z1=a[1,1],face=f)
    bx0,by0,bx1,by1=box[k];m=np.zeros(dark.shape,np.uint8)
    # everything not reachable from outside the outline
    sub=dark[by0:by1,bx0:bx1].astype(np.uint8).copy();H,Wd=sub.shape
    pad=np.zeros((H+2,Wd+2),np.uint8);pad[1:-1,1:-1]=sub
    if f=='n':pad[-1,:]=1
    if f=='e':pad[:,0]=1
    if f=='w':pad[:,-1]=1
    pad=cv2.morphologyEx(pad,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    ff=pad.copy();mask=np.zeros((H+4,Wd+4),np.uint8)
    for s in((0,0),(Wd+1,0),(0,H+1),(Wd+1,H+1)):
        if ff[s[1],s[0]]==0:cv2.floodFill(ff,mask,s,1)
    ins=((ff==0)|(pad==1))[1:-1,1:-1]
    m[by0:by1,bx0:bx1]=ins;c=big(m,3);p=c[:,0,:]
    q=cv2.approxPolyDP(c,1.2,True)[:,0,:];G['patios'][k]=W(L,q).tolist()
    print(k,cv2.contourArea(c)/16.527**2,'m2',len(q))
cor=near(lo,(171,171,171),5);cor[:, :]&=True
G['corridor']=[[min(x,7.6),y] for x,y in smooth(big(cor,9),L).tolist()]
pool=(up[:,:,0]>170)&(up[:,:,2]<90);G['pool']=smooth(big(pool),U).tolist()
ter=near(up,(210,210,210),7)|pool;hx=np.zeros_like(ter);hx[123:558,278:453]=1
tan=(up[:,:,2]-up[:,:,0]>8);tan[:585]=0;tan[870:]=0;tan[:,:350]=0;tan[:,510:]=0
bb=np.zeros_like(ter);bb[843:1000,450:600]=1;fu=np.zeros_like(ter);fu[90:180,140:245]=1;fu2=np.zeros_like(ter);fu2[765:860,490:572]=1
G['terrace']=smooth(big(ter|hx|tan|bb|fu|fu2,7),U,1.2).tolist()
G['beach']=smooth(big(tan|pool,9),U).tolist()
a=W(U,[(278,123),(452,557)]);G['house']=a.ravel().tolist()
u=lambda x,y:W(U,[(x,y)])[0].tolist()
print('house',a,'pool area',cv2.contourArea(np.float32(G['pool'])),'terrace',cv2.contourArea(np.float32(G['terrace'])))
r5,r6=G['rooms']['R5'],G['rooms']['R6']
G['patios']['R5']=[[x+r5['x0']-r6['x0'],y+r5['z0']-r6['z0']] for x,y in G['patios']['R6']]

G['rooms']['LO']=dict(x0=3.,z0=-9.6,x1=8.2,z1=-1.4,face='e')
th=np.linspace(-np.pi/2,np.pi/2,26);G['patios']['LO']=[[8.2+3.9*np.cos(a)**.8,-5.5+4.1*np.sin(a)] for a in th]
# ---- terrain
d=np.load('pts.npz');p=np.c_[d['p'][:,0]-E0,-(d['p'][:,1]-N0)];z=d['z']-Z0
LI=LinearNDInterpolator(p,z);NN=NearestNDInterpolator(p,z)
def ax(lo_,hi,st,far,n):
    g=np.cumsum(np.geomspace(st*1.2,far/6,n));return np.r_[lo_-g[::-1],np.arange(lo_,hi+1e-6,st),hi+g]
xs=ax(-50,56,.4,7000,44);zs=ax(-64,76,.4,7000,44)
X,Zz=np.meshgrid(xs,zs);h=LI(X,Zz);nh=NN(X,Zz)
# distance outside the surveyed area
from scipy.spatial import cKDTree
dist=cKDTree(p).query(np.c_[X.ravel(),Zz.ravel()])[0].reshape(X.shape)
bad=np.isnan(h)|(dist>5.5)
rng=np.random.default_rng(4);tab=rng.random((256,256))
def vn(x,y):
    return map_coordinates(tab,[(y%256).ravel(),(x%256).ravel()],order=3,mode='grid-wrap').reshape(x.shape)
def fbm(x,y,o=5,ridge=False):
    s=0;a=.5
    for i in range(o):
        n=vn(x+17*i,y+31*i);n=1-abs(2*n-1) if ridge else n
        s=s+a*n;a*=.5;x=x*2.03;y=y*2.03
    return s
r=np.hypot(X,Zz)
near_=gaussian_filter(nh,7)-.55*np.minimum(dist,130)-.1*np.clip(dist-130,0,600)
hills=-330+420*(fbm(X/900+3,Zz/900+8,6,True)-.35)
west=np.clip((-X-1300)/1500,0,1);hills=hills*(1-west)+(-430+25*fbm(X/700,Zz/700,3))*west
hills+=np.clip((X-900)/3000,0,1)*500
t=np.clip((dist-110)/420,0,1);t=t*t*(3-2*t)
out=near_*(1-t)+hills*t+ (fbm(X/14,Zz/14,4)-.5)*np.clip(dist/12,0,1)*5
ho=np.where(bad,out,h)
bl=np.exp(-((dist)/3.)**2) # soften seam
g=gaussian_filter(ho,3);inner=(X>-49)&(X<55)&(Zz>-63)&(Zz<75)
for sg in(9,5,2.5):
    w_=np.exp(-(dist/(sg*1.2))**2)*bad*inner; ho=ho*(1-w_)+gaussian_filter(ho,sg)*w_
ho=np.where(~bad&inner,ho+(gaussian_filter(ho,2.2)-ho)*np.clip(gaussian_filter(bad.astype(float),6)*2,0,1),ho)
orig=ho.copy()
ho=np.minimum(ho,-.12)                      # trim the crown to deck level
P=np.c_[X.ravel(),Zz.ravel()]
def inside(poly):return Path(np.asarray(poly)).contains_points(P).reshape(X.shape)
def dpoly(poly):
    m=inside(poly);i=np.where(inner);out=np.full(X.shape,99.);
    q=np.asarray(poly);q=np.r_[q,q[:1]];s=np.vstack([a+(b-a)*np.linspace(0,1,max(2,int(np.hypot(*(b-a))/.2)))[:,None] for a,b in zip(q[:-1],q[1:])])
    dd=cKDTree(s).query(P)[0].reshape(X.shape);dd[m]=0;return dd,m
dt,mt=dpoly(G['terrace'])
ho=np.maximum(ho,np.where(dt<40,-.12-1.05*np.maximum(dt-.6,0),-1e9))
for k,q in G['rooms'].items():
    dd,_=dpoly([(q['x0'],q['z0']),(q['x1'],q['z0']),(q['x1'],q['z1']),(q['x0'],q['z1'])])
    fr={'n':q['z0']-Zz,'e':X-q['x1'],'w':q['x0']-X}[q['face']]
    ho=np.maximum(ho,np.where(dd<40,-.5-1.05*np.maximum(dd-.5,0)-2.2*np.clip(fr,0,99),-1e9))
ho=np.where(mt,-.12,ho)
pre=ho.copy();mask=np.zeros(X.shape,np.uint8)
for k,q in G['patios'].items():
    m=inside(q);mask[m]=1;ho[m]=-4.2
ho[inside(G['pool'])]=-2.3
from scipy.interpolate import RegularGridInterpolator as RG
f=RG((zs,xs),pre)
def wall(poly):
    q=np.asarray(poly,float);A=.5*np.sum(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1])
    if A<0:q=q[::-1]
    o=[]
    for a,b in zip(q,np.roll(q,-1,0)):
        n=max(1,int(np.hypot(*(b-a))/.5));o+= [a+(b-a)*i/n for i in range(n)]
    o=np.array(o);tg=np.roll(o,-1,0)-np.roll(o,1,0);tg/=np.hypot(*tg.T)[:,None]+1e-9;nr=np.c_[tg[:,1],-tg[:,0]]
    e=o+nr*.7;return [[*map(lambda v:round(float(v),3),(x,y,nx,ny,g_))] for (x,y),(nx,ny),g_ in zip(o,nr,f(e[:,::-1]))]
G['pwalls']={k:wall(q) for k,q in G['patios'].items()};G['twall']=wall(G['terrace'])
i16=lambda a,s:base64.b64encode(np.clip(np.round(a*s),-32767,32767).astype('<i2').tobytes()).decode()
G['t']=dict(nx=len(xs),nz=len(zs),xs=np.round(xs,2).tolist(),zs=np.round(zs,2).tolist(),h=i16(ho,40),m=base64.b64encode(mask.tobytes()).decode())
np.savez('terr.npz',xs=xs,zs=zs,h=ho,orig=orig)
rd=lambda o:{k:rd(v) for k,v in o.items()} if isinstance(o,dict) else [rd(v) for v in o] if isinstance(o,(list,np.ndarray)) else round(o,3) if isinstance(o,float) else o
# room floor textures from the plan
G['tex']={}
im=cv2.imread(R+'Lower.png')
for k,(x0,y0,x1,y1,_) in rooms.items():
    c=cv2.resize(im[y0:y1,x0:x1],None,fx=3,fy=3,interpolation=cv2.INTER_CUBIC);G['tex'][k]='data:image/jpeg;base64,'+base64.b64encode(cv2.imencode('.jpg',c,[1,82])[1]).decode()
json.dump(rd(G),open('web/geom.json','w'),separators=(',',':'))
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
fg,a=plt.subplots(figsize=(9,12));a.contourf(X,Zz,ho,levels=np.arange(-14,1,.5));a.set_xlim(-30,30);a.set_ylim(45,-45);a.set_aspect('equal')
for q in [*G['patios'].values(),G['corridor'],G['pool'],G['terrace'],G['beach']]:
    q=np.r_[q,q[:1]];a.plot(*q.T,'r')
fg.savefig('geom.png',dpi=70);print(X.shape)
D=dt.copy()
for q in list(G['patios'].values())+[[(r['x0'],r['z0']),(r['x1'],r['z0']),(r['x1'],r['z1']),(r['x0'],r['z1'])] for r in G['rooms'].values()]:D=np.minimum(D,dpoly(q)[0])
al=np.clip(1-(D-1.2)/3.2,0,1);al*=np.clip(.55+.9*fbm(X/1.3,Zz/1.3,3),0,1)**np.where(D<1.2,0,1)
pl=np.clip((orig+2.2)/1.2,0,1)*(~bad)*(Zz<31)*(Zz>-34);al=np.maximum(al,gaussian_filter(pl.astype(float),1.2))
json.dump(np.round(al.ravel(),2).tolist(),open('alpha.json','w'))
