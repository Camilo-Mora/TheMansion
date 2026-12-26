# The forest walk and tower (Road menu, "forest walk and tower"). Run after open_parking.py, in source/:
#   python3 entrance.py "../floor plans/Parking straight tunnel.json"
# Adds G.opt.walk to geom.json: the hill shaped for the yard, a broad garden walk along the contour on the forest side,
# a half round reception around the tower, and the walls and planting positions. entrance.js draws the tower itself.
import json,base64,sys,numpy as np
from scipy.interpolate import RegularGridInterpolator as RG,CubicSpline
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union
from shapely import contains_xy,distance,points
G=json.load(open('geom.json'));xs,zs=np.array(G['t']['xs']),np.array(G['t']['zs']);X,Z=np.meshgrid(xs,zs);V_=-Z
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
base=(dec(G['t']['h'],'<i2')/40).reshape(X.shape);f=RG((zs,xs),base,bounds_error=False,fill_value=None)
F=-10.0;rnd=lambda a:np.round(np.asarray(a,float),2).tolist()
V=lambda p:np.c_[np.asarray(p,float)[:,0],-np.asarray(p,float)[:,1]]          # plan (u east, v north) to viewer (x, z)
nat=lambda p:float(f([p[1],p[0]])[0])                                          # natural ground at viewer (x, z)
# ---- yard, from the parking plan
plan=json.load(open(sys.argv[1]));ctx=next(c for c in plan['context'] if c['name'].startswith('Yard'))
area=Polygon(V([(q['u'],q['v']) for q in ctx['points']])).buffer(0)
flat=area.intersection(box(-30,-70,2.0,-38.5));flat=max(getattr(flat,'geoms',[flat]),key=lambda g:g.area)
# ---- the walk: 4.2 m wide, following the contour on the forest side, inside Camilo's two pieces of land
C=np.array([(0,47),(5,46.8),(9.2,45),(11.9,41.5),(13.1,37),(13.6,32),(14.3,27.5),(15,23),(14.6,19)],float)
t=np.r_[0,np.cumsum(np.hypot(*np.diff(C,axis=0).T))];sp=CubicSpline(t,C,bc_type='natural')
cl=V(sp(np.linspace(0,t[-1],int(t[-1]/.4))));W=2.1
walk=LineString(cl).buffer(W,cap_style='round')
# ---- the reception: half round, concentric with the tower's curved face
CX,CV,TR=9.8,15.8,2.6                                                          # centre and radius of the curved face
arc=lambda r,a0,a1,n=60:[(CX+r*np.cos(a),CV+r*np.sin(a)) for a in np.linspace(a0,a1,n)]
rec=Polygon(V(arc(6.2,-np.pi/2,np.pi/2))).buffer(0)
tower=Polygon(V([(5.9,13.2),*arc(TR,-np.pi/2,np.pi/2),(5.9,18.4)])).buffer(0)
R=unary_union([flat,walk,rec,tower]).buffer(.3,join_style=1).buffer(-.3,join_style=1)
R=max(getattr(R,'geoms',[R]),key=lambda g:g.area)
# ---- the road, as for the round yard
old=np.array(G['opt']['soft']['roads'][0]['p']);i=np.argmin(np.hypot(old[:,0]-34,old[:,1]+55.4))
ctl=np.vstack([old[:i:6,:2],old[i,:2],(27,-54),(18,-52.6),(10,-51.4),(1,-50.8)])
tt=np.r_[0,np.cumsum(np.hypot(*np.diff(ctl,axis=0).T))];q=CubicSpline(tt,ctl,bc_type='natural')(np.r_[np.arange(0,tt[-1],1.0),tt[-1]])
l=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];y0=old[0,2];ly=y0+(F-y0)*l/l[-1]
level=lambda x,z:np.where(np.asarray(x)<1.0,F,ly[cKDTree(q).query(np.c_[np.ravel(x),np.ravel(z)])[1]].reshape(np.shape(x)))
road=LineString(q).buffer(3.1)
# ---- the outline, its walls
ring=np.array(R.exterior.coords);ls=LineString(ring);n=int(ls.length/.6)
P=np.array([ls.interpolate(s).coords[0] for s in np.linspace(0,ls.length,n,endpoint=False)])
tg=np.roll(P,-1,0)-np.roll(P,1,0);tg/=np.linalg.norm(tg,axis=1)[:,None];N=np.c_[tg[:,1],-tg[:,0]]
if np.mean([R.contains(Point(p+m*.4)) for p,m in zip(P[::5],N[::5])])>.5:N=-N
Ns=np.c_[gaussian_filter1d(N[:,0],2,mode='wrap'),gaussian_filter1d(N[:,1],2,mode='wrap')];N=Ns/np.linalg.norm(Ns,axis=1)[:,None]
h_=gaussian_filter1d(np.array([nat(p+m*.3) for p,m in zip(P,N)])-F,1.5,mode='wrap')+.1
skip=np.array([road.buffer(.6).contains(Point(p)) and p[0]>0.5 or tower.buffer(.5).contains(Point(p)) for p in P])
walls=[];rail=[];shelf=[];plants=[];soil=[];cop=[];heights=[];dug=[]
def seg(a,b,lo,h0,h1,th=.45):walls.append([*a,*b,lo,h0,th,h1])
def top_at(p,m,k):return F+max(min(max(nat(p+m*(STEP*(k-1)+.6)),nat(p+m*(STEP*(k-1)+1.4)))-F,RISE*k+.5),RISE*(k-1)+.35)+.2
for i in range(n):
    j=(i+1)%n
    if skip[i] or skip[j]:continue
    a,b,na,nb=P[i],P[j],N[i],N[j]
    if max(h_[i],h_[j])>.6:                                                    # retaining side: one wall, top at the natural ground
        ya,yb=(max(F+x,F+.45) for x in (h_[i],h_[j]))
        seg(a,b,F-.4,ya,yb);heights.append((ya+yb)/2-F)
        prev=(a+na*.2,ya-.1),(b+nb*.2,yb-.1)                                   # the untouched slope behind it, over the grid's cut edge
        for off in (.6,1.0,1.5,2.0,2.6):
            pa,pb=a+na*off,b+nb*off;nxt=(pa,nat(pa)+.04),(pb,nat(pb)+.04)
            cop.append([rnd([*prev[0][0],prev[0][1]]),rnd([*prev[1][0],prev[1][1]]),rnd([*nxt[1][0],nxt[1][1]]),rnd([*nxt[0][0],nxt[0][1]])]);prev=nxt
        dug.append(Polygon([a,b,b+nb*.2,a+na*.2]).buffer(.1))
    else:                                                                      # valley side: low planted edge over a stone face
        ga,gb=nat(a+na*.3),nat(b+nb*.3);lo=min(F-.4,min(ga,gb)-.4)
        seg(a,b,lo,F+.4,F+.4,.4)
        p=(a+b)/2-(na+nb)/2*.55;plants.append([p[0],p[1],F+.05,np.random.uniform(.18,.34),int(np.random.randint(3))])
        soil.append([rnd(a-na*.15),rnd(b-nb*.15),rnd(b-nb*.95),rnd(a-na*.95)])
        if F-min(ga,gb)>1.0:rail.append([*(a-na*.05),F+.4,*(b-nb*.05),F+.4])
# the outer planting ring of the reception
for a in np.linspace(-1.35,1.35,46):
    p=V([(CX+5.6*np.cos(a),CV+5.6*np.sin(a))])[0]
    if walk.buffer(.2).contains(Point(p)):continue
    plants.append([p[0],p[1],F+.05,np.random.uniform(.25,.65),int(np.random.randint(3))])
ringbed=Polygon(V(arc(6.1,-1.42,1.42)+arc(5.0,1.42,-1.42))).difference(walk)
# ---- the ground
h=base.copy()
tr=cKDTree(q);d,i_=tr.query(np.c_[X.ravel(),Z.ravel()]);d=d.reshape(X.shape);le=ly[i_].reshape(X.shape);o_=np.maximum(d-3.3,0)
north=(X<3)&(V_>48)
dig=unary_union([R]+[d_.buffer(0) for d_ in dug]).buffer(.55)
ind=(contains_xy(dig,X,Z)&~((X<6.0)&(-Z>12.6)&(-Z<19)))|contains_xy(tower.buffer(.3).intersection(box(6.0,-30,20,0)),X,Z)
rd=(d<14)&(X>1.0)&~contains_xy(R.buffer(3),X,Z)&~north
h=np.where(rd,np.clip(h,le-.12-o_*1.4,le-.12+o_*2.4),h)
h=np.where(ind&(base>F-.15),F-.15,h)
h=np.where(contains_xy(flat,X,Z),F-.8,h)
onroad=(d<=3.1)&(X>1.0)&~ind;h=np.where(onroad,le-.12,h)
h=np.where(contains_xy(tower.buffer(.3).intersection(box(6.0,-30,20,0)),X,Z),F-.3,h)
ch=(np.abs(h-base)>.03)|ind|onroad;j=np.flatnonzero(ch.ravel());col=np.where(ind|onroad,2,0)
cars=[]
for ob in plan['objects']:
    if ob['kind']=='fp-car':
        u,v=ob['u'],ob['v'];y=float(level(u,-v));cars.append([u,-v,y,0.0 if u<1 else -0.06])
dv=np.gradient(xs)[None,:]*np.gradient(zs)[:,None]
heights=np.array(heights or [0])
L=LineString(cl).length
print('walk %.0f m | wall top max %.1f above floor, median %.1f | cut %.0f fill %.0f m3'%(L,heights.max(),np.median(heights),(np.maximum(base-h,0)*dv).sum(),(np.maximum(h-base,0)*dv).sum()))
G['opt']['walk']=dict(open=1,floor=F,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(col.ravel()[j].astype('u1')),drop=[],
  rail=rnd(rail),walls=rnd(walls),roads=[dict(w=3.0,p=rnd(np.c_[q,ly]))],pads=[rnd(np.array(g.simplify(.04).exterior.coords)[:-1]) for g in [R]],porch=None,cars=cars,tunnel=None,court=None,garage=None,
  e=dict(shelf=shelf,cop=cop,soil=soil,plants=rnd(plants),ring=[rnd(np.array(g.exterior.coords)[:-1]) for g in getattr(ringbed,'geoms',[ringbed]) if g.area>.3],
         path=rnd(cl),c=[CX,-CV],r=TR),
  foot=rnd(np.array(unary_union([R,tower,LineString(q).buffer(3)]).buffer(2.2).simplify(.3).exterior.coords)))
json.dump(G,open('geom.json','w'),separators=(',',':'))
