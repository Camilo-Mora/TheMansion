# Three steps, in order: low_a.py, low_b.py and low_c.py joined for reference. Paths need editing before it runs elsewhere.

# ==== low_a.py
import json,base64,numpy as np
src=open('/tmp/m/source/geom.py').read()
src=src.replace("R='/tmp/TheMansion/Level_'","R='/mnt/user-data/uploads/TheMansion/Level_'").replace("'pts.npz'","'/tmp/m/source/pts.npz'")
src=src.replace("zs=ax(-64,76,.4,7000,44)","zs=ax(-94,76,.4,7000,44)").replace("(Zz>-63)","(Zz>-93)")
src=src.replace("bad=np.isnan(h)|(dist>5.5)","""_L=0
dn=[]
_t=cKDTree(p)
for zz_ in np.unique(z):
    i_=np.where(z==zz_)[0]
    for a_,b_ in zip(i_[:-1],i_[1:]):
        if b_==a_+1:
            L_=np.hypot(*(p[b_]-p[a_]))
            if .5<L_<45:dn.append(p[a_]+(p[b_]-p[a_])*np.linspace(0,1,int(L_/1)+2)[:,None])
_d2=cKDTree(np.vstack(dn)).query(np.c_[X.ravel(),Zz.ravel()])[0].reshape(X.shape)
dist=np.where(Zz<-50,np.minimum(dist,_d2),dist)
bad=np.isnan(h)|(dist>5.5)""")
src=src[:src.index("G['pwalls']=")]
exec(src)
D=json.load(open('/tmp/m/geom_orig.json'));H=np.frombuffer(base64.b64decode(D['t']['h']),'<i2').reshape(D['t']['nz'],D['t']['nx'])/40
print('shape',H.shape,X.shape,'maxdiff',np.abs(np.clip(ho,-32767/40,9e9)-H).max(),np.percentile(np.abs(ho-H),[50,99,99.9]),np.abs(xs-D['t']['xs']).max(),np.abs(zs-D['t']['zs']).max())
np.savez('/tmp/m/orig.npz',xs=xs,zs=zs,orig=orig,pre=pre,h=ho)

# ==== low_b.py
import json,numpy as np
from shapely.geometry import *
from shapely.ops import unary_union,polygonize
from shapely import contains_xy
d=json.load(open('/tmp/w/Lower - main bedroom beside garage.json'))
P=lambda q:(q['u'],-q['v'])
L=[LineString([P(w['a']),P(w['b'])]) for w in d['walls'] if w['heightCm']>200]
uni=unary_union([l.buffer(.004,cap_style=3) for l in L])
snap=unary_union([LineString([l.interpolate(-.06) if 0 else (l.coords[0][0]-(l.coords[1][0]-l.coords[0][0])/l.length*.08,l.coords[0][1]-(l.coords[1][1]-l.coords[0][1])/l.length*.08),(l.coords[1][0]+(l.coords[1][0]-l.coords[0][0])/l.length*.08,l.coords[1][1]+(l.coords[1][1]-l.coords[0][1])/l.length*.08)]) for l in L])
F=[f for f in polygonize(snap) if f.area>.3]
hall=[Polygon([P(q) for q in c['points']]).buffer(0) for c in d['context'] if c['name'] in('Hall floor','Corridor floor')]
for c in d['context']:print(c['name'],round(Polygon([P(q) for q in c['points']]).area,1),[round(v,1) for v in Polygon([P(q) for q in c['points']]).bounds])
for f in F:print('face',round(f.area,1),[round(v,1) for v in f.bounds])
inn=unary_union(F+hall).buffer(.1).buffer(-.1)
print(inn.geom_type,inn.area,[ (round(g.area,1),[round(v,1) for v in g.bounds]) for g in getattr(inn,'geoms',[inn])])
if __name__=='__main__':
    z=np.load('orig.npz');xs,zs,o=z['xs'],z['zs'],np.minimum(z['orig'],-.12);X,Z=np.meshgrid(xs,zs)
    for g in F+hall:
        m=contains_xy(g.buffer(.2),X,Z);
        if m.any() and o[m].min()+5.87<3.3:print('low cover',[round(v,1) for v in g.bounds],'ground above floor',np.round([o[m].min()+5.87,o[m].mean()+5.87],1))
    from scipy.interpolate import RegularGridInterpolator as RG
    f=RG((zs,xs),o)
    for zz in(-1,-3,-5,-7,-9):print('lounge east',zz,[(x,round(float(f((zz,x)))+5.87,1)) for x in(10,11,12,13,14,15,17,19)])

# ==== low_c.py
# New lower floor for the viewer: ground, patio walls, floors and ceilings, from the floor plan "Lower - main bedroom beside garage".
# Reads the natural ground made by geom.py (low_a.py) and writes source/lower2.json
import json,base64,numpy as np
from low_b import *
from scipy.interpolate import RegularGridInterpolator as RG
from scipy.spatial import cKDTree
LOW=-5.87
G=json.load(open('geom_orig.json'));z=np.load('orig.npz');xs,zs,orig=z['xs'],z['zs'],z['orig'];X,Z=np.meshgrid(xs,zs);PT=np.c_[X.ravel(),Z.ravel()]
base=np.frombuffer(base64.b64decode(G['t']['h']),'<i2').reshape(X.shape)/40
ins=lambda p:contains_xy(p,X,Z)
def dist(p):
    r=p.exterior;s=np.array([r.interpolate(t).coords[0] for t in np.arange(0,r.length,.15)]);q=cKDTree(s).query(PT)[0].reshape(X.shape);return np.where(ins(p),0,q)
ctx={c['name']:Polygon([P(q) for q in c['points']]).buffer(0) for c in d['context'] if c['name']!='Skylight above'}
rooms={k:dict(v) for k,v in G['rooms'].items() if k!='LO'};rooms['W']=dict(x0=-18.5,z0=-25.,x1=-13.2,z1=-14.6,face='w')
pat={k:Polygon(G['patios'][k]) for k in('R1','R2','R3','R4','R5','R6')};pat['R5']=ctx['Patio R5'];pat['W']=ctx['West patio']
for k in('R1','R2','R3','R4','R6'):print(k,round(pat[k].symmetric_difference(ctx['Patio '+k]).area,2))
ter=Polygon(G['terrace']);h=np.minimum(orig,-.12);dt=dist(ter);h=np.maximum(h,np.where(dt<40,-.12-1.05*np.maximum(dt-.6,0),-1e9))
suite=[f for f in F if f.bounds[0]<-20][0]
top=LOW+2.8+.55
for g in [f for f in F if f is not suite]+hall:
    dd=dist(g);nat_=h.copy();h=np.maximum(h,np.where(dd<9,top-1.05*np.maximum(dd-.45,0),-1e9))
for k,q in rooms.items():      # keep the valley side of each room low
    fr={'n':q['z0']-Z,'e':X-q['x1'],'w':q['x0']-X}[q['face']];b=box(q['x0']-1,q['z0']-9,q['x1']+1,q['z1']) if q['face']=='n' else box(q['x0']-9,q['z0']-1,q['x1']+9,q['z1']+1)
    n0=np.maximum(np.minimum(orig,-.12),np.where(dt<40,-.12-1.05*np.maximum(dt-.6,0),-1e9));h=np.where((fr>.2)&ins(b),np.maximum(n0,np.minimum(h,top-2.2*np.clip(fr,0,99)-.0)),h)
h=np.where(ins(ter),-.12,h)
# in front of the lounge windows the ground is graded down, so the view stays open
lounge=[w for w in d['walls'] if w['a']['u']>8.9 and -.4<w['a']['v']<9 and w['b']['v']>.9];lp=np.array([P(w['a']) for w in lounge]+[P(lounge[-1]['b'])]);print('lounge',lp)
front=Polygon([*lp,(16,lp[-1][1]+.3),(16,lp[0][1])]).buffer(0) if 0 else Polygon([*map(tuple,lp),(17,-9.2),(17,-.6)]).buffer(0)
df=dist(front);cut=LOW-.12+np.maximum(df-.2,0)*.9;inside=unary_union(F+hall).buffer(.5);h=np.where((df<8)&~ins(inside),np.minimum(h,np.maximum(cut,LOW-.12)),h)
pre=h.copy();mask=np.zeros(X.shape,bool)
for p in pat.values():m=ins(p);mask|=m;h[m]=LOW-.2
h[ins(Polygon(G['pool']))]=-2.3
fp=RG((zs,xs),pre)
def wall(poly):
    q=np.array(poly.exterior.coords)[:-1];A=.5*np.sum(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1])
    if A<0:q=q[::-1]
    o=[]
    for a,b in zip(q,np.roll(q,-1,0)):
        n=max(1,int(np.hypot(*(b-a))/.5));o+=[a+(b-a)*i/n for i in range(n)]
    o=np.array(o);t=np.roll(o,-1,0)-np.roll(o,1,0);t/=np.hypot(*t.T)[:,None]+1e-9;nr=np.c_[t[:,1],-t[:,0]];e=o+nr*.7
    return [[round(float(v),3) for v in(x,y,a,b,g_)] for (x,y),(a,b),g_ in zip(o,nr,fp(e[:,::-1]))]
old=np.frombuffer(base64.b64decode(G['t']['m']),'u1').reshape(X.shape)
j=np.flatnonzero((np.abs(h-base)>.02).ravel());hard=np.zeros(X.shape,bool)
for p in [*pat.values()]:hard|=ins(p.buffer(1.1))
hard|=(df<5);hard|=ins(ter.buffer(.8))
b64=lambda a:base64.b64encode(a.tobytes()).decode();R3=lambda p:[[round(float(a),3),round(float(b),3)] for a,b in np.array(p.exterior.coords)[:-1]]
wet=[(o['u'],-o['v']) for o in d['objects'] if o['kind'] in('Shower','Toilet')]
faces=[dict(p=R3(f),k='suite' if f is suite else 'wet' if any(f.buffer(.1).contains(Point(q)) for q in wet) and f.area<30 else 'room' if f.area>25 and f.bounds[2]-f.bounds[0]<5.6 or f.area in() else 'hall') for f in F]
hs=[dict(p=R3(g),k='hall') for q in hall for g in getattr(q,'geoms',[q])]
lo=Polygon([*map(tuple,lp),(9.0,-8.94)] if 0 else [*map(tuple,lp)]).buffer(0);print('lounge poly',lo.area)
out=dict(low=LOW,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),mask=b64(np.flatnonzero(mask.ravel()).astype('<i4')),hard=b64(np.flatnonzero(hard.ravel()).astype('<i4')),rooms={k:{a:(round(b,3) if a!='face' else b) for a,b in v.items()} for k,v in rooms.items()},patios={k:R3(p) for k,p in pat.items()},pwalls={k:wall(p) for k,p in pat.items()},faces=faces+hs,
 walls=[[round(w['a']['u'],3),round(-w['a']['v'],3),round(w['b']['u'],3),round(-w['b']['v'],3),w['thicknessCm']/100,w['heightCm']/100,'s' if w['id'].startswith('w-main-bedroom') else 'x' if False else 'r',[[o['kind'][0],o.get('doorStyle',''),round(o['offsetT'],4),o['widthCm']/100,o['sillCm']/100,o['heightCm']/100] for o in d['openings'] if o['wallId']==w['id']]] for w in d['walls']],
 objects=[{k:v for k,v in o.items() if k!='id'} for o in d['objects'] if o['kind']!='RoomLabel'])
json.dump(out,open('source/lower2.json','w'),separators=(',',':'));import os
print(len(j),mask.sum(),old.sum(),os.path.getsize('source/lower2.json'),[ (f['k'],round(Polygon(f['p']).area)) for f in out['faces']])
