# The road to the turned stairs box (Road menu, "turned stairs box, house beside it"). Run in source/ after stairsroad.py, on geom.json:
#   python3 turnedbox.py "../floor plans/RoadToStairs - turned box.json"
# Same road as stairsroad.py; the box is 7.5 x 5.4 m with its long side east-west, so the walk is about 1.5 m. Adds G.opt.turned to geom.json;
# turnbox.js draws the box, its sidewalk and its stairs, and scene.js moves the house east against it.
import json,base64,sys,numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import RegularGridInterpolator as RG
from scipy.spatial import cKDTree,Delaunay
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union
from shapely import contains_xy,distance,points
G=json.load(open('geom.json'));xs,zs=np.array(G['t']['xs']),np.array(G['t']['zs']);X,Z=np.meshgrid(xs,zs)
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
base=(dec(G['t']['h'],'<i2')/40).reshape(X.shape);f=RG((zs,xs),base,bounds_error=False,fill_value=None)
nat=lambda p:f(np.atleast_2d(p)[:,::-1]);F=-10.0;rnd=lambda a:np.round(np.asarray(a,float),2).tolist();np.random.seed(7)
P=json.load(open(sys.argv[1]));C={c['name']:Polygon([(q['u'],-q['v']) for q in c['points']]) for c in P['context']}
R=C['Road, roundabout and walk'].buffer(0);street=C['Street'].buffer(0)
CORE=box(5.8,-18.1,13.3,-12.7);YC=np.array([20.5,-12.12]);YR=6.0
lab={o['text'].split('\n')[0]:(o['u'],-o['v']) for o in P['objects'] if o['kind']=='RoomLabel'};YC=np.array(lab['Roundabout'])
# ---- centre line and heights of the road, from the street to the roundabout (road-line.json, 14%, 10% in the first bend)
e=R.exterior;Q=np.array(json.load(open('road-line.json'))['p']);s_=np.r_[0,np.cumsum(np.hypot(*np.diff(Q[:,:2],axis=0).T))];S=np.arange(0,s_[-1],.5)
q=np.c_[np.interp(S,s_,Q[:,0]),np.interp(S,s_,Q[:,1])];z=gaussian_filter1d(np.interp(S,s_,Q[:,2]),3,mode='nearest')
tr=cKDTree(q);WALK=R.intersection(box(13.2,-17.5,15.2,-10.5));flat=unary_union([Point(YC).buffer(YR+.4),WALK]).buffer(.01)
def lev(p):
    p=np.atleast_2d(np.asarray(p,float));d,i=tr.query(p,k=6);w=1/(d+.05)**2;y=(z[i]*w).sum(1)/w.sum(1)
    df=distance(points(p),flat);y=np.where(df<.001,F,np.where(df<2.5,F+(y-F)*np.minimum(df/2.5,1),y))
    ds=distance(points(p),street);t=np.clip(1-ds/4.5,0,1);t=t*t*(3-2*t);return y*(1-t)+nat(p)*t      # meets the street as it is
# ---- the roof over the walk, where the hill is higher than a person
RZ=F+3.3
roofp=R.buffer(.12).intersection(box(13.3,-17,14.9,-12.3));roofp=max(getattr(roofp,'geoms',[roofp]),key=lambda g:g.area)
ed=np.array([p for p in LineString([(14.7,-17),(14.7,-12.3)]).intersection(roofp).coords]);ed=ed[np.argsort(ed[:,1])];redge=np.linspace(ed[0],ed[-1],25)
under=lambda p:roofp.buffer(.3).contains(Point(p))
hill=[];q_=.25;zone=roofp.buffer(2.2).difference(R.difference(roofp).buffer(.5));bx=zone.bounds
for x in np.arange(bx[0],bx[2],q_):
    for y in np.arange(bx[1],bx[3],q_):
        if zone.contains(Point(x+q_/2,y+q_/2)) and not CORE.buffer(-.05).contains(Point(x+q_/2,y+q_/2)):
            c=[(x,y),(x+q_,y),(x+q_,y+q_),(x,y+q_)];hh=nat(c)
            if hh.min()>=RZ-.12:hill.append([rnd([p[0],p[1],max(v,RZ)+.05]) for p,v in zip(c,hh)])
lip=[[*p,max(RZ+.15,float(nat(p)[0])+.2)] for p in redge]
# ---- walls, rails and planting along the whole outline
pl=[p for p in getattr(e.difference(street.buffer(.12)).difference(CORE.buffer(.08)),'geoms',[e.difference(street.buffer(.12)).difference(CORE.buffer(.08))])]
from shapely.ops import linemerge
m_=linemerge(pl) if len(pl)>1 else pl[0];pl=[p for p in getattr(m_,'geoms',[m_]) if p.length>3]
walls=[];rail=[];cop=[];plants=[];soil=[];glow=[];stat=[]
for l in pl:
    k=int(l.length/.5)+1;a=np.array([l.interpolate(t,normalized=True).coords[0] for t in np.linspace(0,1,k)]);t=np.gradient(a,axis=0);t/=np.hypot(*t.T)[:,None];n=np.c_[t[:,1],-t[:,0]]
    for j in range(k):
        if R.contains(Point(a[j]+n[j]*.4)):n[j]=-n[j]
    n=np.c_[gaussian_filter1d(n[:,0],1.5,mode='nearest'),gaussian_filter1d(n[:,1],1.5,mode='nearest')];n/=np.hypot(*n.T)[:,None]
    y=lev(a);up=gaussian_filter1d(nat(a+n*.35)-y,2,mode='nearest');dn=y-np.array([nat(p+m*np.linspace(.2,.8,4)[:,None]).min() for p,m in zip(a,n)])
    for j in range(k-1):
        p0,p1=a[j],a[j+1];ya,yb=y[j],y[j+1];ua,ub=up[j],up[j+1];mid=(p0+p1)/2;lo=min(ya,yb)
        if under(mid):walls.append([*p0,*p1,lo-.4,F+3.0,.45,F+3.0]);continue
        if max(ua,ub)>.45:                                                      # hill above the road: one stone wall, its top on the natural ground
            ta,tb=ya+max(ua+.1,.4),yb+max(ub+.1,.4);walls.append([*p0,*p1,lo-.4,ta,.45,tb]);stat.append(max(ua,ub))
            na,nb=n[j],n[j+1];pv=(p0+na*.2,ta-.1),(p1+nb*.2,tb-.1)
            for off in (.6,1.0,1.5,2.0,2.6):
                pa,pb=p0+na*off,p1+nb*off
                if CORE.contains(Point(pa)) or R.buffer(-.1).contains(Point(pa)):break
                nx=(pa,float(nat(pa)[0])+.04),(pb,float(nat(pb)[0])+.04);cop.append([rnd([*pv[0][0],pv[0][1]]),rnd([*pv[1][0],pv[1][1]]),rnd([*nx[1][0],nx[1][1]]),rnd([*nx[0][0],nx[0][1]])]);pv=nx
            soil.append([rnd([*(p0-na*.2),ya+.07]),rnd([*(p1-nb*.2),yb+.07]),rnd([*(p1-nb*.65),yb+.07]),rnd([*(p0-na*.65),ya+.07])])
            if np.random.rand()<.75:
                w=np.random.rand();p=p0+(p1-p0)*w-na*np.random.uniform(.35,.55);plants.append([*p,ya+(yb-ya)*w+.03,np.random.uniform(.14,.26),int(np.random.randint(3))])
        elif max(dn[j],dn[j+1])>.35:                                            # road above the hill: stone face, rail where it is high
            walls.append([*p0,*p1,min(ya-dn[j],yb-dn[j+1])-.5,ya+.12,.35,yb+.12]);stat.append(-max(dn[j],dn[j+1]))
            if max(dn[j],dn[j+1])>.8:rail.append([*p0,ya+.12,*p1,yb+.12])
            for _ in range(2):
                p=p0+(p1-p0)*np.random.rand()+n[j]*np.random.uniform(.5,1.7)
                if not R.buffer(.35).contains(Point(p)) and not street.buffer(.5).contains(Point(p)):plants.append([*p,float(nat(p)[0]),np.random.uniform(.2,.5),int(np.random.randint(3))])
        else:walls.append([*p0,*p1,lo-.4,ya+.06,.2,yb+.06])
stat=np.array(stat)
# ---- the road surface, as small triangles at the road's own height
gx,gz_=np.meshgrid(np.arange(R.bounds[0],R.bounds[2],.8),np.arange(R.bounds[1],R.bounds[3],.8));I=contains_xy(R.buffer(-.3),gx,gz_)
rim=np.array([e.interpolate(s).coords[0] for s in np.arange(0,e.length,.4)]);V=np.vstack([rim,np.c_[gx[I],gz_[I]]]);T=Delaunay(V).simplices
T=T[contains_xy(R.buffer(.02),V[T].mean(1)[:,0],V[T].mean(1)[:,1])];VY=lev(V)
# ---- the ground
h=base.copy();near=distance(points(np.c_[X.ravel(),Z.ravel()]),R).reshape(X.shape);idx=near<4;le=np.full(X.shape,F);le[idx]=lev(np.c_[X[idx],Z[idx]])
notst=~contains_xy(street.buffer(.1),X,Z);inR=(near<.55)&notst&~((X<13.3)&(-Z>12)&(-Z<19));pave=(near<.05)&notst
d=base-le;off=np.clip(near/2.5,0,1);soft=(near<2.5)&notst&(near>=.05);t=np.clip((np.abs(d)-.35)/.4,0,1);h=np.where(soft,base*t+(1-t)*(le-.1+(d+.1)*off),h)
h=np.where(inR&(base>le-.15),le-.15,h);h=np.where(pave,le-.15,h)
rimd=distance(points(np.c_[X.ravel(),Z.ravel()]),e).reshape(X.shape);h=np.where(pave&(base<le-.15)&(rimd<.95),base,h)   # under the edge of the filled side the ground stays natural, so it does not show through the wall
core=contains_xy(CORE.buffer(-.02),X,Z);h=np.where(core,F-.3,h)
ch=(np.abs(h-base)>.02)|pave|core;j=np.flatnonzero(ch.ravel());col=np.where(pave|core,2,0)
dv=np.gradient(xs)[None,:]*np.gradient(zs)[:,None];dd=np.where(pave,base-le,0)
print('cut %.0f fill %.0f m3 | walls: hill side up to %.1f, valley side up to %.1f'%((dd.clip(0)*dv).sum(),((-dd).clip(0)*dv).sum(),stat.max(),-stat.min()))
fl=R.intersection(flat);fl=max(getattr(fl,'geoms',[fl]),key=lambda g:g.area)
mid=[i for i in range(20,len(q)-14,18)];tq=np.gradient(q,axis=0);tq/=np.hypot(*tq.T)[:,None];lamps=[[*(q[i]+k*np.array([-tq[i,1],tq[i,0]])*2.75),z[i]] for i in mid for k in (1,) if True]
clear=unary_union([box(5,-13.2,14.2,-9),box(3,-29.5,8.2,-12)])
bare=np.flatnonzero(contains_xy(clear,X,Z).ravel()).tolist()                      # no bushes under the moved house or the sidewalk
G['opt']['turned']=dict(open=1,turned=1,bare=bare,floor=F,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(col.ravel()[j].astype('u1')),drop=[],rail=rnd(rail),walls=rnd(walls),
  roads=[dict(w=.4,p=rnd(np.c_[q,z-.3])[14:])],pads=[rnd(np.array(fl.simplify(.03).exterior.coords)[:-1])],porch=None,cars=[[float(YC[0]+2.2),float(YC[1]+.6),F,1.45]],tunnel=None,court=None,garage=None,
  e=dict(posts=[[0,0,0]],cop=cop,soil=soil,plants=rnd(plants),wall=[],roof=rnd(np.array(roofp.simplify(.03).exterior.coords)[:-1]),lip=rnd(lip),hill=hill,deck=dict(v=rnd(np.c_[V[:,0],VY+.05,V[:,1]]),t=T.tolist()),lamps=rnd(lamps)))
json.dump(G,open('geom.json','w'),separators=(',',':'))
