import json,base64,numpy as np
from scipy.interpolate import RegularGridInterpolator as RG,CubicSpline
from scipy.spatial import cKDTree
from shapely.geometry import Polygon,LineString,box,Point
from shapely.ops import unary_union
from shapely import contains_xy
G=json.load(open('source/geom.json'));xs,zs=np.array(G['t']['xs']),np.array(G['t']['zs']);X,Z=np.meshgrid(xs,zs);PT=np.c_[X.ravel(),Z.ravel()]
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
base=(dec(G['t']['h'],'<i2')/40).reshape(X.shape);f=RG((zs,xs),base);F=-10.0
L2=json.load(open('source/lower2.json'));room=unary_union([Polygon(L2['patio']),Polygon(L2['faces'][0]['p'])])
drive=box(-20,-51.6,.3,-45.6);park=box(-10,-53.8,.3,-51.6);bay=box(-20,-45.6,-16,-39)
pad=unary_union([drive,park,bay])
print('room/patio bounds',[round(v,1) for v in room.bounds],'distance to parking %.1f'%room.distance(pad))
# road from the public road to the east end of the pad
old=np.array(G['opt']['soft']['roads'][0]['p'])
i=np.argmin(np.hypot(old[:,0]-29.4,old[:,1]+51.5))
ctl=np.vstack([old[:i:6,:2],old[i,:2],(21,-48.6),(11,-48.6),(0,-48.6)])
t=np.r_[0,np.cumsum(np.hypot(*np.diff(ctl,axis=0).T))];s=np.arange(0,t[-1],1.0);s=np.r_[s,t[-1]]
q=CubicSpline(t,ctl,bc_type='natural')(s);l=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];y0=old[0,2]
ly=y0+(F-y0)*np.clip(l/(l[-1]-2),0,1)
print('road length %.0f grade %.1f%%'%(l[-1],(F-y0)/(l[-1]-2)*100))
def sdist(poly):
    out=np.full(len(PT),99.);near=(np.abs(PT[:,0]-10)<45)&(np.abs(PT[:,1]+55)<30)
    out[near]=[poly.distance(Point(p)) for p in PT[near]];return out.reshape(X.shape)
h=base.copy()
# road bed
hd=np.unwrap(np.arctan2(*np.gradient(q,axis=0).T[::-1]));bend=np.abs(np.gradient(hd)/np.gradient(l))>1/30
bi=np.flatnonzero(bend);runs=np.split(bi,np.flatnonzero(np.diff(bi)>3)+1);run=max(runs,key=len);b0,b1=max(run[0]-3,0),min(run[-1]+4,len(q))
wd=np.full(len(q),1.75);wd[b0:b1]=2.25;print('bend from %.0f to %.0f m'%(l[b0],l[b1-1]))
tr=cKDTree(q);d,i_=tr.query(PT);d=d.reshape(X.shape);le=ly[i_].reshape(X.shape);wg=wd[i_].reshape(X.shape);o=np.maximum(d-wg-.3,0)
rd=d<14;h=np.where(rd,np.clip(h,le-.12-o*1.4,le-.12+o*2.4),h)
inr=d<=wg+.2
# parking: flat floor, the cut behind it in two steps, the fill held by a wall
dp=sdist(pad);inp=dp<.05;cutside=(base>F)&(dp<12)
up=np.where(dp<1.3,F+2.3,F+4.6+np.maximum(dp-1.3,0)*1.0)
h=np.where(cutside&~inp,np.minimum(h,up),h);h=np.where(inp,F-.15,h)
h=np.where((base<F)&~inp&~inr&(dp<12),base,h)                    # outside the front walls the hill stays as it is
keep=contains_xy(room.buffer(1.0),X,Z);h=np.where(keep,base,h)
ch=(np.abs(h-base)>.03)|inp|inr;j=np.flatnonzero(ch.ravel());cl=np.where(inp|inr,2,3)
# walls along the outline of the parking
walls=[];rail=[];cutH=[];fillH=[]
ring=pad.exterior;pts=[np.array(ring.interpolate(a).coords[0]) for a in np.arange(0,ring.length+.01,.8)]
for a,b in zip(pts,pts[1:]):
    m=(a+b)/2;tg=(b-a)/np.hypot(*(b-a));n=np.array([tg[1],-tg[0]])
    if pad.contains(Point(m+n*.3)):n=-n
    if m[0]>.0:continue                                              # the road comes in here
    g=float(f([(m+n*.6)[1],(m+n*.6)[0]])[0])
    if g>F+.3:
        top=min(g,F+2.3);walls.append([*a,*b,F-.2,top+.15,.3])
        if g>F+2.5:
            u,v=a+n*1.3,b+n*1.3;g2=float(f([(m+n*1.6)[1],(m+n*1.6)[0]])[0]);walls.append([*u,*v,F+2.1,min(g2,F+4.6)+.15,.3])
        cutH.append(g-F)
    elif g<F-.3:
        walls.append([*a,*b,g-.4,F+.05,.4]);fillH.append(F-g);rail.append([*a,F,*b,F])
    else:walls.append([*a,*b,F-.4,F+.05,.3])
print('cut wall max %.1f | front wall max %.1f mean %.1f'%(max(cutH),max(fillH),np.mean(fillH)))
rnd=lambda a:np.round(np.asarray(a,float),2).tolist()
dv=np.gradient(xs)[None,:]*np.gradient(zs)[:,None]
print('earth: cut %.0f fill %.0f m3'%((np.maximum(base-h,0)*dv).sum(),(np.maximum(h-base,0)*dv).sum()))
# the walk from the parking to the lift
G['opt']['open']=dict(open=1,floor=F,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(cl.ravel()[j].astype('u1')),drop=[],
  rail=rnd(rail),walls=rnd(walls),roads=[dict(w=1.75,p=rnd(np.c_[q,ly])),dict(w=2.25,p=rnd(np.c_[q,ly][b0:b1]))],pads=[rnd(np.array(p.exterior.coords)[:-1]) for p in [pad]],
  cars=[[-7.4,-52.6],[-2,-52.6]],tunnel=[-2.7,-45.6,-35.36],court=None,garage=None,foot=rnd(np.array(unary_union([pad,LineString(q).buffer(2.3)]).buffer(1.5).simplify(.3).exterior.coords)))
json.dump(G,open('source/geom.json','w'),separators=(',',':'))
