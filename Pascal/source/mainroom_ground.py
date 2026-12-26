import json,base64,numpy as np
from scipy.interpolate import CubicSpline,griddata,RegularGridInterpolator as RG
from scipy.spatial import cKDTree
from shapely.geometry import *
from shapely.ops import unary_union,polygonize
from shapely import contains_xy
B='/tmp/b/';L=-5.87
d=json.load(open('/mnt/user-data/uploads/TheMansion/Pascal/floor plans/MainRoom.json'))
G=json.load(open(B+'source/geom.json'));z=np.load(B+'orig.npz');xs,zs,orig=z['xs'],z['zs'],z['orig'];X,Z=np.meshgrid(xs,zs);PT=np.c_[X.ravel(),Z.ravel()]
base=np.frombuffer(base64.b64decode(G['t']['h']),'<i2').reshape(X.shape)/40
ins=lambda p:contains_xy(p,X,Z)
# --- mountain with the current road filled back in, around the room
old=[(31,-74.5),(31,-72.5),(27,-67.6),(21.5,-61.8),(15.6,-56.3),(9.4,-51.5),(2,-48.6),(-5,-44.7),(-10.8,-39.5),(-15,-32.7),(-15.9,-24.9),(-14.7,-17),(-13.2,-9)]
road=LineString(old);zone=box(-42,-46,-4,-8)
band=ins(road.buffer(4));area=ins(zone.buffer(8));k=area&~band
h=orig.copy();q=ins(zone)&band;f=griddata((X[k],Z[k]),orig[k],(X[q],Z[q]),method='cubic');h[q]=np.fmax(f,orig[q]);refilled=h.copy()
h=np.minimum(h,-.12)
def dist(p):
    r=p.exterior;s=np.array([r.interpolate(t).coords[0] for t in np.arange(0,r.length,.15)]);q=cKDTree(s).query(PT)[0].reshape(X.shape);return np.where(ins(p),0,q)
ter=Polygon(G['terrace']);dt=dist(ter);h=np.maximum(h,np.where(dt<40,-.12-1.05*np.maximum(dt-.6,0),-1e9))
# --- walls of the drawn plan, curves split into short pieces
P=lambda q:(q['u'],-q['v'])
def line(w):
    p=np.array([P(q) for q in [w['a'],*(w.get('curve') or []),w['b']]])
    if len(p)>2:
        t=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];n=max(8,int(t[-1]/.45));p=CubicSpline(t,p,bc_type='natural')(np.linspace(0,t[-1],n))
    return p
PATIO='pw-my3vfvkt4'
# suite frame: the middle of the bedroom glass, u -18.5, v 28.0
A=np.radians(305);out=np.array([np.sin(A),-np.cos(A)]);rt=np.array([np.cos(A),np.sin(A)]);at=np.array([-18.5,-28.0])
toR=lambda p:np.c_[(p-at)@rt,(p-at)@out];toW=lambda r:at+np.outer(r[:,0],rt)+np.outer(r[:,1],out)
c=toR(line(next(w for w in d['walls'] if w['id']==PATIO)))
if c[0,0]>c[-1,0]:c=c[::-1]
print('their patio wall: x %.2f..%.2f, out to %.2f'%(c[:,0].min(),c[:,0].max(),c[:,1].max()))
c[:,1]=np.where(c[:,1]>0,c[:,1]*1.3,c[:,1]);c[0,1]=c[-1,1]=.05
curve=toW(c);patio=Polygon(curve).buffer(0)
print('patio area',round(patio.area,1),'out to',round(c[:,1].max(),2))
fr=RG((zs,xs),refilled)
# retaining wall: 10 cm above the mountain, never below a 10 cm lip over the patio floor
ls=LineString(curve);W=[]
for t in np.arange(0,ls.length+1e-6,.3):
    p=np.array(ls.interpolate(t).coords[0]);a=np.array(ls.interpolate(max(t-.3,0)).coords[0]);b=np.array(ls.interpolate(min(t+.3,ls.length)).coords[0]);tg=(b-a)/np.linalg.norm(b-a);n=np.array([tg[1],-tg[0]])
    if patio.contains(Point(p+n*.25)):n=-n
    g=max(float(fr((p+n*q)[::-1])[0]) for q in(.2,.55,.9))
    W.append([round(float(v),3) for v in(*p,*n,g)])
H=np.array([w[4] for w in W])-L;print('wall height over patio floor: max %.1f, at the far front %.2f'%(H.max(),H[int(np.argmax(toR(np.array([w[:2] for w in W]))[:,1]))]))
print('heights along',np.round(H[::5],1).tolist())
walls=[];
for w in d['walls']:
    if w['id']==PATIO:continue
    p=line(w);
    mid=toR(p)
    suite=bool(np.all((mid[:,0]>-3.2)&(mid[:,0]<8.7)&(mid[:,1]>-5.8)&(mid[:,1]<.35)))
    ops=[[o['kind'][0],o.get('doorStyle',''),round(o['offsetT'],4),o['widthCm']/100,o['sillCm']/100,o['heightCm']/100] for o in d['openings'] if o['wallId']==w['id']]
    for i,(a,b) in enumerate(zip(p[:-1],p[1:])):
        walls.append([round(float(a[0]),3),round(float(a[1]),3),round(float(b[0]),3),round(float(b[1]),3),w['thicknessCm']/100,min(w.get('heightCm',280),280)/100,'s' if suite else 'r',ops if len(p)==2 else []])
# --- floors and ceilings from the walls
def ext(l,e=.12):
    a,b=np.array(l.coords[0]),np.array(l.coords[-1]);t=(b-a)/np.linalg.norm(b-a);return LineString([a-t*e,b+t*e])
segs=[ext(LineString([(w[0],w[1]),(w[2],w[3])])) for w in walls]
F=[f for f in polygonize(unary_union(segs)) if f.area>.4]
room=Polygon([(-9.3,-31.54),(-13.85,-34.74),(-20.09,-25.83),(-15.73,-22.77)])
hall=unary_union([f for f in F if f.intersection(room.buffer(.2)).area<.6*f.area]).difference(room).buffer(.02).buffer(-.02)
hp=[g for g in getattr(hall,'geoms',[hall]) if g.area>.6]
for g in hp:print('hall face',round(g.area,1),[round(v,1) for v in g.bounds],len(g.interiors))
def R3(p):return [[round(float(a),3),round(float(b),3)] for a,b in np.array(p.exterior.coords)[:-1]]
wet=[(o['u'],-o['v']) for o in d['objects'] if o['kind'] in('Shower','Toilet')]
faces=[dict(p=R3(room),k='suite')]+[dict(p=R3(g.simplify(.05)),k='hall') for g in hp]
# keep soil over the hall
top=L+2.8+.55
for g in hp:
    dd=dist(g);h=np.maximum(h,np.where(dd<9,top-1.05*np.maximum(dd-.45,0),-1e9))
h=np.where(ins(ter),-.12,h);h[ins(Polygon(G['pool']))]=-2.3
j=np.flatnonzero((np.abs(h-base)>.02).ravel())
# road options must not reshape the ground around the room
hard=ins(patio.buffer(1.5))|ins(room.buffer(2.5))|(ins(road.buffer(5))&ins(box(-40,-40,-8,-12)))|ins(ter.buffer(.8))
hard&=~((Z<-35.2)&(X>-17.6))
b64=lambda a:base64.b64encode(a.tobytes()).decode()
out_=dict(low=L,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),mask=b64(np.array([],'<i4')),hard=b64(np.flatnonzero(hard.ravel()).astype('<i4')),rooms={},patios={},pwalls={},faces=faces,walls=walls,patio=R3(patio),curb=W,
 objects=[{k:v for k,v in o.items() if k!='id'} for o in d['objects'] if o['kind']!='RoomLabel'])
json.dump(out_,open(B+'source/lower2.json','w'),separators=(',',':'))
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
fg,ax=plt.subplots(figsize=(11,10))
for s in walls:ax.plot([s[0],s[2]],[s[1],s[3]],'k' if s[6]=='s' else 'b',lw=2)
for f in faces:ax.fill(*np.array(f['p']).T,alpha=.3)
ax.fill(*np.array(R3(patio)).T,color='g',alpha=.2);ax.set_xlim(-30,8);ax.set_ylim(-8,-40);ax.set_aspect('equal');fg.savefig(B+'plan.png',dpi=60)
