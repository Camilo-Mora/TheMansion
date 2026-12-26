import json,base64,numpy as np
from scipy.interpolate import RegularGridInterpolator as RG,CubicSpline
from scipy.spatial import cKDTree
from shapely.geometry import Polygon,LineString,Point,box
from shapely import contains_xy
G=json.load(open('source/geom.json'));base_g=json.load(open('g0.json'))
xs,zs=np.array(G['t']['xs']),np.array(G['t']['zs']);X,Z=np.meshgrid(xs,zs);PT=np.c_[X.ravel(),Z.ravel()]
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
base=(dec(G['t']['h'],'<i2')/40).reshape(X.shape);assert G['t']['h']==base_g['t']['h'];f=RG((zs,xs),base)
F=-10.0;PV=41.8;TOP=F+3.0;TW,TE=-8.6,-4.7
plan=json.load(open('Parking straight tunnel.json'));W={w['id'][-6:]:w for w in plan['walls']}
def spl(w,st=.3):
    p=np.array([(q['u'],q['v']) for q in [w['a'],*(w.get('curve') or []),w['b']]],float)
    if len(p)==2:return p
    t=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];return CubicSpline(t,p,bc_type='natural')(np.linspace(0,t[-1],int(t[-1]/st)))
Y,S=spl(W['0mem37']),spl(W['0ltky2'])
S=np.vstack([S,[18,49.6],[26,51]]);o=np.argsort(S[:,0]);sx=lambda u:np.interp(u,S[o,0],S[o,1])
V=lambda p:np.c_[p[:,0],-p[:,1]]                                      # plan (u east, v north) to viewer (x, z)
ctx=next(c for c in plan['context'] if c['name'].startswith('Yard'))
area=Polygon(V(np.array([(q['u'],q['v']) for q in ctx['points']]))).buffer(0)
flat=area.intersection(box(-30,-70,2.0,-PV));flat=max(getattr(flat,'geoms',[flat]),key=lambda g:g.area)
# ---- the road: 6 m, from the public road up to the yard, climbing all the way
old=np.array(base_g['opt']['soft']['roads'][0]['p']);i=np.argmin(np.hypot(old[:,0]-34,old[:,1]+55.4))
ctl=np.vstack([old[:i:6,:2],old[i,:2],(27,-54),(18,-52.6),(10,-51.4),(1,-50.8)])
t=np.r_[0,np.cumsum(np.hypot(*np.diff(ctl,axis=0).T))];q=CubicSpline(t,ctl,bc_type='natural')(np.r_[np.arange(0,t[-1],1.0),t[-1]])
l=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];y0=old[0,2];ly=y0+(F-y0)*l/l[-1]
level=lambda x,z:np.where(np.asarray(x)<1.0,F,ly[cKDTree(q).query(np.c_[np.ravel(x),np.ravel(z)])[1]].reshape(np.shape(x)))
print('road length %.0f grade %.1f%%'%(l[-1],(F-y0)/l[-1]*100))
tr=cKDTree(q);d,i_=tr.query(PT);d=d.reshape(X.shape);le=ly[i_].reshape(X.shape);o_=np.maximum(d-3.3,0)
h=base.copy();V_=-Z                                                                    # v of every cell
walled=(X>TE)&(X<13.5)&(V_<sx(X)-.6)                                                       # behind the south wall the hill stays
north=(X<3)&(V_>48)
rd=(d<14)&(X>1.0)&~walled&~north
h=np.where(rd,np.clip(h,le-.12-o_*1.4,le-.12+o_*2.4),h)
inp=contains_xy(flat,X,Z);h=np.where(inp,F-.15,h)
# the step in the drawn ground sits just behind the walls, so no slope shows in front of them
rim=contains_xy(flat.buffer(.6,join_style=1).intersection(box(-30,-70,2.5,-PV)),X,Z)&~inp&(base>F)
h=np.where(rim,F-.15,h)
rim2=(X>TE)&(X<13.5)&(V_>=sx(X)-.6)&(V_<sx(X))&(base>level(X,Z))
h=np.where(rim2,level(X,Z)-.12,h);inp=inp|rim
onroad=(d<=3.1)&(X>1.0);h=np.where(onroad,le-.12,h)
ch=(np.abs(h-base)>.03)|inp|onroad;j=np.flatnonzero(ch.ravel());cl=np.where(inp|onroad,2,3)
# the slope of ground just behind the tunnel mouth is cut out of the drawing, so the tunnel can be seen into
cx=(xs[:-1]+xs[1:])/2;cz=(zs[:-1]+zs[1:])/2;CX,CZ=np.meshgrid(cx,cz)
drop=np.flatnonzero(((CX>TW-.3)&(CX<TE+.3)&(CZ>-PV-.9)&(CZ<-PV+.9)).ravel())
# ---- walls, following the two curves of the plan
walls=[];rail=[];cut=[];fill=[]
g=lambda p:float(f([p[1],p[0]])[0])
for L,inside in((V(Y),1),(V(S[S[:,0]<=13.6]),-1)):
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(L,axis=0).T))];pp=np.c_[[np.interp(np.arange(0,s[-1]+.7,.7),s,L[:,k]) for k in(0,1)]].T
    for a,b in zip(pp,pp[1:]):
        if np.hypot(*(b-a))<.05:continue
        m=(a+b)/2
        if -m[1]<PV+.3 and TW-.8<m[0]<TE+.8:continue
        tg=(b-a)/np.hypot(*(b-a));n=np.array([tg[1],-tg[0]])
        if area.contains(Point(m+n*.4)):n=-n
        fl=float(level(m[0],m[1]));gr=g(m+n*.7)
        if gr>fl+.3:walls.append([*(a+n*.38),*(b+n*.38),fl-.3,max(gr,g(m+n*1.1))+.15,.65]);cut.append(gr-fl)
        elif gr<fl-.3:
            walls.append([*a,*b,gr-.4,fl+.05,.45]);fill.append(fl-gr)
            if fl-gr>1:rail.append([*a,fl,*b,fl])
        else:walls.append([*a,*b,fl-.4,fl+.12,.3])
print('cut wall max %.1f | fill wall max %.1f'%(max(cut),max(fill)))
gm=max(g((x,-PV+.6)) for x in np.linspace(TW,TE,9));print('ground over the entrance %.1f above floor'%(gm-F))
ramp=lambda u:float(level(u,-(sx(u)+1.15)))
cars=[]
for ob in plan['objects']:
    if ob['kind']=='fp-car':
        u,v=ob['u'],ob['v'];a,b=ramp(u-1),ramp(u+1);cars.append([u,-v,(a+b)/2,float(-np.arctan2(sx(u+1)-sx(u-1),2))])
shade=[[ob['u'],-ob['v']] for ob in plan['objects'] if ob['kind']=='fp-counter']
rnd=lambda a:np.round(np.asarray(a,float),2).tolist()
dv=np.gradient(xs)[None,:]*np.gradient(zs)[:,None]
print('earth: cut %.0f fill %.0f m3'%((np.maximum(base-h,0)*dv).sum(),(np.maximum(h-base,0)*dv).sum()))
G['opt']['open']=dict(open=1,floor=F,i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(cl.ravel()[j].astype('u1')),drop=drop.tolist(),
  rail=rnd(rail),walls=rnd(walls),roads=[dict(w=3.0,p=rnd(np.c_[q,ly]))],pads=[rnd(np.array(flat.exterior.coords)[:-1])],cars=rnd(cars),
  tunnel=dict(x0=TW,x1=TE,z0=-PV,z1=-16.5,top=TOP,face=round(gm+.2,2),lift=[-0.55,-20.45],plinths=rnd(shade)),court=None,garage=None,
  foot=rnd(np.array(area.union(LineString(q).buffer(3)).buffer(1.5).simplify(.3).exterior.coords)))
json.dump(G,open('source/geom.json','w'),separators=(',',':'))
