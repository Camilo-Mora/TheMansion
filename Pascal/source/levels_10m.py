# Run from a folder holding geom.before.json (geom.json before the change); needs orig.npz (survey ground grid).
import json,base64,numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import Polygon
from shapely import contains_xy
S,DG=.6,1.74                     # natural ground sits .6 higher against the house floor; the garage floor comes up from -11.74 to -10
G=json.load(open('geom.before.json'));z=np.load('/tmp/b/orig.npz');xs,zs,orig=z['xs'],z['zs'],z['orig']+S
X,Z=np.meshgrid(xs,zs);PT=np.c_[X.ravel(),Z.ravel()]
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
old=dec(G['t']['h'],'<i2').reshape(X.shape)/40
def dist(p):
    r=p.exterior;s=np.array([r.interpolate(t).coords[0] for t in np.arange(0,r.length,.15)]);q=cKDTree(s).query(PT)[0].reshape(X.shape);return np.where(contains_xy(p,X,Z),0,q)
ter=Polygon(G['terrace']);dt=dist(ter)
base0=np.minimum(orig-S,-.12);new=np.minimum(orig,-.12)
new=np.maximum(new,np.where(dt<40,-.12-1.05*np.maximum(dt-.6,0),-1e9));new=np.where(contains_xy(ter,X,Z),-.12,new)
ch=(np.abs(old-base0)>.3)&(np.abs(X)<30)&(np.abs(Z)<30)&~contains_xy(ter.buffer(6),X,Z)   # the earlier rooms and patios keep their shape
new=np.where(ch,old,new)
for q in G['patios'].values():new[contains_xy(Polygon(q),X,Z)]=-4.2
new[contains_xy(Polygon(G['pool']),X,Z)]=-2.3
G['t']['h']=b64(np.round(new.ravel()*40).astype('<i2'))
# ---- the road to the highest garage: its bottom moves with the ground, its top with the garage
# the two highest garages get the new garage floor; every other option keeps its real height, so it moves with the ground
def move(rows,xz,ys,sh):
    for r in rows:
        v=sh if np.isscalar(sh) else float(sh(r[xz[0]],r[xz[1]])[0])
        for k in ys:r[k]=round(r[k]+v,2)
for name,o in G['opt'].items():
    top=name in('soft','near')
    if 'roads' in o:
        R=np.array(o['roads'][0]['p']);y0,y1=R[0,2],R[-1,2];tr=cKDTree(R[:,:2])
    def sh(x,z_,R=R if top else None,tr=tr if top else None,y0=y0 if top else 0,y1=y1 if top else 0):
        if R is None:return np.full(np.size(x),S)
        i=tr.query(np.c_[np.ravel(x),np.ravel(z_)])[1];return S+(DG-S)*np.clip((R[i,2]-y0)/(y1-y0),0,1)
    if 'i' in o:
        I=dec(o['i'],'<i4');H=dec(o['h'],'<i2')/40;C=dec(o['c'],'u1');h=H+sh(*PT[I].T)
        if top:
            seed=PT[np.array(I)[C==2]] if (C==2).any() else np.array(o['pave']['v'])[:,:2]
            d=cKDTree(seed).query(PT[I])[0];t=np.clip((d-3)/8,0,1);t[C==2]=0;h=h*(1-t)+(H+S)*t
        o['h']=b64(np.round(h*40).astype('<i2'))
    for r in o.get('roads',[]):move(r['p'],(0,1),[2],sh)
    if o.get('pave'):move(o['pave']['v'],(0,1),[2],sh)
    move(o.get('rail',[]),(0,1),[2,5],sh);move(o.get('toe',[]),(0,1),[4,5],sh);move(o.get('rocks',[]),(0,1),[2],sh);move(o.get('plants',[]),(0,1),[2],sh)
    g=DG if top else S
    if o.get('court'):o['court'][4]=round(o['court'][4]+g,2)
    if o.get('lip'):move(o['lip']['p'],(0,1),[2,3],g)
o=G['opt']['soft']
for w in [G['twall'],*G['pwalls'].values()]:
    for r in w:r[4]=round(r[4]+S,3)
json.dump(G,open('source/geom.json','w'),separators=(',',':'))
dv=np.gradient(xs)[None,:]*np.gradient(zs)[:,None];near=(np.abs(X)<30)&(Z>-35)&(Z<35)
R=np.array(o['roads'][0]['p']);L_=np.hypot(*np.diff(R[:,:2],axis=0).T).sum()
print('road',R[0,2],'->',R[-1,2],'len %.0f grade %.1f%%'%(L_,(R[-1,2]-R[0,2])/L_*100),'garage floor',o['court'][4])
flat=(np.abs(new+.12)<.03)&near&~contains_xy(ter,X,Z)
flat0=(np.abs(old+.12)<.03)&near&~contains_xy(ter,X,Z)
top=np.maximum(np.minimum(orig,3)-(-.12),0)*near
print('flat area outside terrace: before %.0f after %.0f m2 | cut to make it %.0f m3'%((dv*flat0).sum(),(dv*flat).sum(),(dv*top).sum()))
