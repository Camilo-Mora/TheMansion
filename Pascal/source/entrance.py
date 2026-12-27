# The entrance (Road menu, "round yard and floating path"). Run in source/ on a geom.json without opt.walk, or again over it:
#   python3 entrance.py "../floor plans/Entrance - roofed corridor.json"
# Reads the plan's lines and adds G.opt.walk to geom.json: the hill shaped for the yard and road, one stone wall from the
# yard to the stairs with its top on the natural ground, the floating path and the planting. entrance.js draws the stair core.
import json,base64,sys,numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union
from shapely import contains_xy
from scipy.interpolate import RegularGridInterpolator as RG
G=json.load(open('geom.json'));xs,zs=np.array(G['t']['xs']),np.array(G['t']['zs']);X,Z=np.meshgrid(xs,zs)
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
base=(dec(G['t']['h'],'<i2')/40).reshape(X.shape);f=RG((zs,xs),base,bounds_error=False,fill_value=None)
F=-10.0;rnd=lambda a:np.round(np.asarray(a,float),2).tolist();np.random.seed(7)
nat=lambda p:float(f([p[1],p[0]])[0])                                          # natural ground at viewer (x, z)
P_=json.load(open(sys.argv[1]));W={w['id']:w for w in P_['walls']}
def line(i):                                                                   # a plan wall as viewer (x, z) points
    w=W[i];return np.array([(q['u'],-q['v']) for q in [w['a'],*w.get('curve',[]),w['b']]])
def even(a,step=.6):
    L=LineString(a);return np.array([L.interpolate(s).coords[0] for s in np.linspace(0,L.length,int(L.length/step)+2)])
north,wall,rail_=line('pw-rnd-yard0'),even(line('pw-rnd-wall')),even(line('pw-rnd-pathrail'))
CORE=box(5.8,-20.0,11.2,-13.0);CUT=CORE
k=int(np.argmin(np.hypot(*(wall-(2.0,-47.2)).T)))                               # where the yard ends and the path begins
yard=Polygon(np.vstack([north,wall[:k+1],[(1.9,-49.0)],[(1.9,-55.1)]])).buffer(0)
path=Polygon(np.vstack([wall[k:],rail_[::-1],[(1.9,-49.0)]])).buffer(0)
R=unary_union([yard,path,CORE]).buffer(.05).buffer(-.05)
R=max(getattr(R,'geoms',[R]),key=lambda g:g.area)
# ---- the road, 6 m, from the old road down to the yard
old=np.array(G['opt']['soft']['roads'][0]['p']);i=np.argmin(np.hypot(old[:,0]-38,old[:,1]+59.3))
ctl=np.vstack([old[:i:6,:2],(37,-59.0),(31,-57.2),(25,-55.6),(19,-54.3),(13,-53.4),(7,-52.6),(1.9,-52.05)])
from scipy.interpolate import CubicSpline
tt=np.r_[0,np.cumsum(np.hypot(*np.diff(ctl,axis=0).T))];q=CubicSpline(tt,ctl,bc_type='natural')(np.r_[np.arange(0,tt[-1],1.0),tt[-1]])
l=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];y0=old[0,2];ly=y0+(F-y0)*l/l[-1]
level=lambda x,z:np.where(np.asarray(x)<1.9,F,ly[cKDTree(q).query(np.c_[np.ravel(x),np.ravel(z)])[1]].reshape(np.shape(x)))
# ---- the roof over the buried end only: its front edge is the hill contour at roof height
RZ=F+3.3
Ma=even(wall[k:],.2)[::-1];Ra=even(rail_,.2)[::-1];Ra=Ra[:]
cum=lambda a:np.r_[0,np.cumsum(np.hypot(*np.diff(a,axis=0).T))];dm,dr=cum(Ma),cum(Ra)
lane=lambda f,d:(1-f)*np.array([np.interp(d,dm,Ma[:,0]),np.interp(d,dm,Ma[:,1])])+f*np.array([np.interp(d,dr,Ra[:,0]),np.interp(d,dr,Ra[:,1])])
def reach(f):
    d=0
    while nat(lane(f,d))>=RZ and d<9:d+=.05
    return d
FF=np.linspace(-.12,1.12,29);E_=np.array([reach(min(max(f,0),1)) for f in FF]);E_=np.convolve(np.pad(E_,3,mode='edge'),np.ones(7)/7,'valid')
redge=np.array([lane(f,d) for f,d in zip(FF,E_)])
side=lambda f,L_:np.array([lane(f,d) for d in np.linspace(0,L_,24)])
roofp=Polygon(np.vstack([side(-.12,E_[0]),redge,side(1.12,E_[-1])[::-1]])).buffer(0)
roofp=max(getattr(roofp,'geoms',[roofp]),key=lambda g:g.area)
under=lambda p:roofp.buffer(.3).contains(Point(p))
hill=[];q_=.25;zone=roofp.buffer(2.2)
bx0,bz0,bx1,bz1=zone.bounds
for x in np.arange(bx0,bx1,q_):
    for z in np.arange(bz0,bz1,q_):
        c=[(x,z),(x+q_,z),(x+q_,z+q_),(x,z+q_)];hh=[nat(p) for p in c]
        if min(hh)>=RZ-.12 and zone.contains(Point(x+q_/2,z+q_/2)) and not CORE.buffer(-.05).contains(Point(x+q_/2,z+q_/2)):
            hill.append([rnd([p[0],p[1],max(v,RZ)+.05]) for p,v in zip(c,hh)])
print('roof reaches %.1f m from the door, %d hill tiles'%(np.median(E_),len(hill)))
# ---- walls, rails, planting
walls=[];rail=[];plants=[];soil=[];cop=[];posts=[];heights=[]
def seg(a,b,lo,h0,h1,th):walls.append([*a,*b,lo,h0,th,h1])
def normals(a,inside):
    tg=np.gradient(a,axis=0);tg/=np.linalg.norm(tg,axis=1)[:,None];n=np.c_[tg[:,1],-tg[:,0]]
    for j in range(len(a)):                                                     # point away from the floor
        if inside.contains(Point(a[j]+n[j]*.5)):n[j]=-n[j]
    n=np.c_[gaussian_filter1d(n[:,0],2,mode='nearest'),gaussian_filter1d(n[:,1],2,mode='nearest')]
    return n/np.linalg.norm(n,axis=1)[:,None]
# the one stone wall: yard, round into the path, to the stairs
nw=normals(wall,R)
top=np.maximum(gaussian_filter1d(np.array([nat(p+m*.35) for p,m in zip(wall,nw)])-F+.1,2,mode='nearest'),.5)
for j in range(len(wall)-1):
    a,b=wall[j],wall[j+1]
    if CUT.contains(Point((a+b)/2)):continue
    ya,yb=F+top[j],F+top[j+1]
    buried=j>=k and under((a+b)/2)
    if buried:ya=yb=F+3.0
    seg(a,b,F-.4,ya,yb,.45);heights.append((ya+yb)/2-F)
    if not buried and max(top[j],top[j+1])>.7:                                                # the untouched slope behind it, over the grid's cut edge
        na,nb=nw[j],nw[j+1];prev=(a+na*.2,ya-.1),(b+nb*.2,yb-.1)
        for off in (.6,1.0,1.5,2.0,2.6):
            pa,pb=a+na*off,b+nb*off
            if CUT.contains(Point(pa)) or R.buffer(-.1).contains(Point(pa)):break
            nxt=(pa,nat(pa)+.04),(pb,nat(pb)+.04)
            cop.append([rnd([*prev[0][0],prev[0][1]]),rnd([*prev[1][0],prev[1][1]]),rnd([*nxt[1][0],nxt[1][1]]),rnd([*nxt[0][0],nxt[0][1]])]);prev=nxt
# garden bed at the foot of the wall: wide in the yard, tapering to a narrow strip along the path
s=np.r_[0,np.cumsum(np.hypot(*np.diff(wall,axis=0).T))]
wid=np.interp(s,[0,s[k]-9,s[k]+1,s[-1]-6,s[-1]],[1.1,1.1,.32,.32,.7])
for j in range(len(wall)-1):
    a,b=wall[j],wall[j+1];na,nb=nw[j],nw[j+1]
    if CUT.buffer(.2).contains(Point((a+b)/2)):continue
    soil.append([rnd(a-na*.2),rnd(b-nb*.2),rnd(b-nb*(.2+wid[j+1])),rnd(a-na*(.2+wid[j]))])
    for _ in range(3 if wid[j]>.8 else 1):
        t=np.random.rand();p=a+(b-a)*t-na*(.25+np.random.rand()*wid[j]*.65)
        r=np.random.uniform(.2,.55) if wid[j]>.8 else np.random.uniform(.13,.22)
        plants.append([p[0],p[1],F+.05,r,int(np.random.randint(3))])
# the open edges: the yard's north side and the outer side of the path
for edge,yardside in ((even(north),True),(rail_,False)):
    ne=normals(edge,R)
    for j in range(len(edge)-1):
        a,b=edge[j],edge[j+1];m=(a+b)/2
        if CUT.buffer(.1).contains(Point(m)):continue
        ga,gb=nat(a+ne[j]*.3),nat(b+ne[j+1]*.3)
        if yardside:
            seg(a,b,min(F-.4,min(ga,gb)-.4),F+.3,F+.3,.4)                      # stone face under the filled yard
            if F-min(ga,gb)>1.0:rail.append([*a,F+.3,*b,F+.3])
        elif under(m):seg(a,b,F-.4,F+3.0,F+3.0,.35)                          # inside the hill, under the roof
        elif min(ga,gb)>F+.7:                                                  # short low wall where the hill is still higher than the floor
            ya,yb=min(ga+.1,F+3),min(gb+.1,F+3);seg(a,b,F-.4,ya,yb,.45)
            prev=(a+ne[j]*.2,ya-.1),(b+ne[j+1]*.2,yb-.1)
            for off in (.6,1.0,1.5,2.0,2.6):
                pa,pb=a+ne[j]*off,b+ne[j+1]*off
                if CUT.contains(Point(pa)) or R.buffer(-.1).contains(Point(pa)):break
                nxt=(pa,nat(pa)+.04),(pb,nat(pb)+.04)
                cop.append([rnd([*prev[0][0],prev[0][1]]),rnd([*prev[1][0],prev[1][1]]),rnd([*nxt[1][0],nxt[1][1]]),rnd([*nxt[0][0],nxt[0][1]])]);prev=nxt
        else:
            seg(a,b,min(F-.3,min(ga,gb)-.3),F+.03,F+.03,.18);rail.append([*a,F+.03,*b,F+.03])
            for _ in range(2):                                                 # planting on the hill just outside the rail
                p=a+(b-a)*np.random.rand()+ne[j]*np.random.uniform(.35,1.5)
                if not R.buffer(.3).contains(Point(p)) and nat(p)<F+.4:plants.append([p[0],p[1],nat(p),np.random.uniform(.2,.5),int(np.random.randint(3))])
# ---- the ground
h=base.copy()
tr=cKDTree(q);d,i_=tr.query(np.c_[X.ravel(),Z.ravel()]);d=d.reshape(X.shape);le=ly[i_].reshape(X.shape);o_=np.maximum(d-3.3,0)
north_=(X<4)&(-Z>40)
ind=contains_xy(R.buffer(.5),X,Z)&~((X<6.0)&(-Z>12.6)&(-Z<19))
rd=(d<14)&(X>1.9)&~contains_xy(R.buffer(3),X,Z)&~north_
h=np.where(rd,np.clip(h,le-.12-o_*1.4,le-.12+o_*2.4),h)
h=np.where(ind&(base>F-.15),F-.15,h)
h=np.where(contains_xy(path.buffer(.35),X,Z),F-.15,h)                              # the floor rests on the ground
h=np.where(contains_xy(yard,X,Z),F-.8,h)
onroad=(d<=3.1)&(X>1.9)&~contains_xy(path,X,Z);h=np.where(onroad,le-.12,h)
h=np.where(contains_xy(CORE.buffer(.25),X,Z),F-.3,h)
ch=(np.abs(h-base)>.03)|ind|onroad;j=np.flatnonzero(ch.ravel());col=np.where(ind|onroad,2,0)
cars=[]
for ob in P_['objects']:
    if ob['kind']=='fp-car':
        u,v=ob['u'],ob['v'];cars.append([u,-v,float(level(u,-v)),float(np.radians((90+ob['rotationDeg'])%180))])
dv=np.gradient(xs)[None,:]*np.gradient(zs)[:,None];heights=np.array(heights)
mid=LineString(rail_)
print('wall %.0f m: top max %.1f above floor, median %.1f | path part median %.1f | cut %.0f fill %.0f m3'%(s[-1],heights.max(),np.median(heights),np.median(top[k:]),(np.maximum(base-h,0)*dv).sum(),(np.maximum(h-base,0)*dv).sum()))
G['opt']['walk']=dict(open=1,floor=F,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(col.ravel()[j].astype('u1')),drop=[],
  rail=rnd(rail),walls=rnd(walls),roads=[dict(w=3.0,p=rnd(np.c_[q,ly]))],pads=[rnd(np.array(R.simplify(.03).exterior.coords)[:-1])],porch=None,cars=cars,tunnel=None,court=None,garage=None,
  e=dict(posts=rnd(posts or [[0,0,0]]),cop=cop,soil=soil,plants=rnd(plants),path=rnd(rail_),wall=rnd(wall[k:]),roof=rnd(np.array(roofp.simplify(.03).exterior.coords)[:-1]),lip=rnd(redge),hill=hill),
  foot=rnd(np.array(unary_union([R,LineString(q).buffer(3)]).buffer(2.2).simplify(.3).exterior.coords)))
json.dump(G,open('geom.json','w'),separators=(',',':'))
