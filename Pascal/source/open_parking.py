import json,base64,numpy as np
from scipy.interpolate import RegularGridInterpolator as RG,CubicSpline
from scipy.spatial import cKDTree
from shapely.geometry import Polygon,LineString,Point,box
from shapely import contains_xy
G=json.load(open('source/geom.json'));base_g=json.load(open('g0.json'))
xs,zs=np.array(G['t']['xs']),np.array(G['t']['zs']);X,Z=np.meshgrid(xs,zs);PT=np.c_[X.ravel(),Z.ravel()]
dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);b64=lambda a:base64.b64encode(a.tobytes()).decode()
base=(dec(G['t']['h'],'<i2')/40).reshape(X.shape);assert G['t']['h']==base_g['t']['h'];f=RG((zs,xs),base)
F=-10.0;PV=38.5;TOP=F+3.0;TW,TE=-8.6,-4.7
plan=json.load(open('Parking straight tunnel.json'));W={w['id'][-6:]:w for w in plan['walls']}
def spl(w,st=.3):
    p=np.array([(q['u'],q['v']) for q in [w['a'],*(w.get('curve') or []),w['b']]],float)
    if len(p)==2:return p
    t=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];return CubicSpline(t,p,bc_type='natural')(np.linspace(0,t[-1],int(t[-1]/st)))
S=spl(W['0ltky2'])
S=np.vstack([S,[18,49.6],[26,51]]);o=np.argsort(S[:,0]);sx=lambda u:np.interp(u,S[o,0],S[o,1])
V=lambda p:np.c_[p[:,0],-p[:,1]]                                      # plan (u east, v north) to viewer (x, z)
ctx=next(c for c in plan['context'] if c['name'].startswith('Yard'))
area=Polygon(V(np.array([(q['u'],q['v']) for q in ctx['points']]))).buffer(0)
# porch: the roof grown out of the tunnel to the front curve
O=json.load(open('outline.json'));P_=np.array(O['P']);i0,i1=O['i0'],O['i1']
L_=spl(W['43pr30']);R_=spl(W['0ltky2']);jr=np.argmin(np.hypot(*(R_-P_[i1]).T));L_[-1]=P_[i0];R_=np.vstack([R_[:jr],P_[i1]])
porch=Polygon(V(np.vstack([L_,P_[i0+1:i1],R_[::-1]]))).buffer(0)
porch=max(getattr(porch,'geoms',[porch]),key=lambda g:g.area)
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
inp=contains_xy(flat,X,Z);h=np.where(inp,F-.8,h)
# the step in the drawn ground sits just behind the walls, so no slope shows in front of them
rim=contains_xy(flat.buffer(.6,join_style=1).intersection(box(-30,-70,2.5,-PV)),X,Z)&~inp&(base>F)
h=np.where(rim,F-.15,h)
rim2=(X>TE)&(X<13.5)&(V_>=sx(X)-.6)&(V_<sx(X))&(base>level(X,Z))
h=np.where(rim2,level(X,Z)-.12,h);inp=inp|rim
onroad=(d<=3.1)&(X>1.0);h=np.where(onroad,le-.12,h)
# the hill is shaped down to the wall: 1 m of soil over the tunnel, rising gently behind
from shapely import points as pts_,distance
yard=area.union(box(TW,-41,TE,-PV)).union(porch)
dd=distance(yard,pts_(X.ravel(),Z.ravel())).reshape(X.shape)
reg=(X>-24)&(X<6)&(-Z>26)&(-Z<58)&~inp&~onroad&~contains_xy(area,X,Z)
cap=level(X,Z)+4.35+.75*np.maximum(dd-.8,0)
h=np.where(reg,np.minimum(h,cap),h)
L2b=json.load(open('source/lower2.json'));L2b=L2b.get('new',L2b);L2b=L2b.get('D',L2b)
keep0=np.zeros(X.size,bool);keep0[dec(L2b['i'],'<i4')]=True;keep0=keep0.reshape(X.shape)&(X<-9)
# one even slope from below the terrace down to the entrance (no old bench or pit left in it)
top_=np.array([h[np.argmin(np.abs(zs+31)),k] for k in range(len(xs))])[None,:]
s_=np.clip((-Z-31)/(PV-31),0,1);target=top_+((F+4.35)-top_)*s_
wt=np.clip((X+10)/2.5,0,1)*np.clip((2-X)/4,0,1)
sl=(-Z>31)&(-Z<PV)&~inp&~contains_xy(area,X,Z)
h=np.where(sl,h*(1-wt)+target*wt,h)
# soften the folds of the shaped hill above the entrance into one rounded slope
from scipy.ndimage import gaussian_filter
filled=np.where(inp|onroad,np.minimum(cap,base),h)                  # the flat yard must not drag the slope down
soft_=gaussian_filter(filled,4)
wx=np.clip((X+12)/3,0,1)*np.clip((5-X)/3,0,1)*np.clip((-Z-29)/3,0,1)*np.clip((47-(-Z))/3,0,1)
blend=reg&~inp&~onroad&~keep0
h=np.where(blend,h*(1-wx)+np.minimum(soft_,cap)*wx,h)
hf=RG((zs,xs),h);gh=lambda p:float(hf([p[1],p[0]])[0])
# the main room's own ground and patio wall (lower2.json) stay exactly as they were
L2_=json.load(open('source/lower2.json'));L2_=L2_.get('new',L2_);L2_=L2_.get('D',L2_)
keep_=np.zeros(X.size,bool);keep_[dec(L2_['i'],'<i4')]=True;keep_=keep_.reshape(X.shape)&(X<-9)&~inp
h=np.where(keep_,base,h)
# ---- the mountain above the tunnel: one rounded surface spanned from the surrounding hill down to the wall's edge
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve
from shapely import points as pts2,distance as dist2
P2=pts2(X.ravel(),Z.ravel())
inpor=contains_xy(porch,X,Z)
frontline=LineString(V(P_[i0:i1+1]))
dfront=dist2(frontline,P2).reshape(X.shape);dyard=dist2(area,P2).reshape(X.shape)
L3=json.load(open('source/lower2.json'));L3=L3.get('new',L3);L3=L3.get('D',L3)
l2=np.full(X.size,np.nan);l2[dec(L3['i'],'<i4')]=dec(L3['h'],'<i2')/40;l2=l2.reshape(X.shape)
room=(X<-9.5)&np.isfinite(l2)                                        # the main room's ground is kept
val=np.where(room,l2,h)
zone=(-Z>29)&(-Z<48)&(X>-17)&(X<4)&~(inp&~inpor)&~onroad&~room&(inpor|~contains_xy(area.buffer(.45),X,Z))
edge=zone&inpor&(dfront<.9);val[edge]=F+4.4                            # along the front of the porch
near=zone&~inpor&(dyard<1.3);val[near]=np.clip(val[near],F+4.4,cap[near])
free=zone&~edge&~near
idx=-np.ones(X.shape,int);idx[free]=np.arange(free.sum())
A=lil_matrix((free.sum(),free.sum()));rhs=np.zeros(free.sum())
yardcell=inp&~inpor
for k,(r,c) in enumerate(np.argwhere(free)):
    for dr,dc in((1,0),(-1,0),(0,1),(0,-1)):
        a_,b_=r+dr,c+dc
        if not(0<=a_<X.shape[0] and 0<=b_<X.shape[1]) or yardcell[a_,b_]:continue
        A[k,k]+=1
        if free[a_,b_]:A[k,idx[a_,b_]]-=1
        else:rhs[k]+=val[a_,b_]
val[free]=spsolve(A.tocsr(),rhs)
val=np.where(inpor,np.maximum(val,F+4.4),val)
h=np.where(zone,val,h)
ch=(np.abs(h-base)>.03)|inpor|inp|(zone&((X>-9.5)|~np.isfinite(l2)))|onroad|((X>-9.5)&(X<2)&(-Z>28)&(-Z<PV+.7));j=np.flatnonzero(ch.ravel());cl=np.where(inp|onroad,2,0)
# the slope of ground just behind the tunnel mouth is cut out of the drawing, so the tunnel can be seen into
cx=(xs[:-1]+xs[1:])/2;cz=(zs[:-1]+zs[1:])/2;CX,CZ=np.meshgrid(cx,cz)
# only the one row of ground cells that would close the tunnel mouth is left out
cmax=np.maximum.reduce([h[:-1,:-1],h[1:,:-1],h[:-1,1:],h[1:,1:]]);cmin=np.minimum.reduce([h[:-1,:-1],h[1:,:-1],h[:-1,1:],h[1:,1:]])
# cells under the porch roof, and the steps along its edge, are left out: the roof and its soil are drawn as slabs
drop=np.flatnonzero((contains_xy(porch.buffer(.4),CX,CZ)&(cmin<F)&(cmax>F+1)).ravel())
hf=RG((zs,xs),h);gh=lambda p:float(hf([p[1],p[0]])[0])
# ---- one wall along the whole outline; its top is one smooth line following the hill
walls=[];rail=[];cut=[];fill=[]
g=lambda p:float(f([p[1],p[0]])[0])
s_=np.r_[0,np.cumsum(np.hypot(*np.diff(P_,axis=0).T))];end=s_[np.flatnonzero((np.arange(len(P_))>i1)&(P_[:,0]<=13.6))[-1]]
st=np.r_[np.arange(0,s_[i0],.6),np.linspace(s_[i0],s_[i1],int((s_[i1]-s_[i0])/.6)+1),np.arange(s_[i1]+.6,end,.6)]
pp=V(np.c_[np.interp(st,s_,P_[:,0]),np.interp(st,s_,P_[:,1])]);front=(st>=s_[i0]-.01)&(st<=s_[i1]+.01)
tg=np.gradient(pp,axis=0);tg/=np.linalg.norm(tg,axis=1)[:,None];nn=np.c_[tg[:,1],-tg[:,0]]
probe=V(P_[::3]);away=sum(1 if not area.contains(Point(p+n*.5)) else -1 for p,n in zip(pp[::4],nn[::4]))
if away<0:nn=-nn
fl=np.array([float(level(*p)) for p in pp]);gr=np.array([g(p+n*.7) for p,n in zip(pp,nn)])
want=np.array([F+4.35 if fr else max(gh(p+n*1.1),gh(p+n*1.6)) for p,n,fr in zip(pp,nn,front)])+.2
want=np.maximum(want,fl+.12)
from scipy.ndimage import maximum_filter1d,gaussian_filter1d
top=np.maximum(gaussian_filter1d(maximum_filter1d(want,3),3,mode='nearest'),fl+.12)
top[front]=np.maximum(top[front],F+4.5)
top=gaussian_filter1d(top,1.2,mode='nearest')
k_=np.clip((top-fl-.12)/.5,0,1);q_=pp+nn*(.36*k_)[:,None]
for i in range(len(pp)-1):
    a,b=q_[i],q_[i+1]
    if np.hypot(*(b-a))<.05:continue
    lo=F+3.0 if front[i] and front[i+1] else min(fl[i]-.9,gr[i]-.4)
    walls.append([*a,*b,lo,top[i],.45+.2*max(k_[i],k_[i+1]),top[i+1]])
    cut.append(top[i]-fl[i]);fill.append(fl[i]-gr[i])
    if fl[i]-gr[i]>1 and top[i]-fl[i]<.5:rail.append([*a,fl[i],*b,fl[i+1]])
# inside the porch: the two side walls, up to the roof
for L,o_in in((V(L_),0),(V(R_),0)):
    s2=np.r_[0,np.cumsum(np.hypot(*np.diff(L,axis=0).T))];p2=np.c_[[np.interp(np.arange(0,s2[-1]+.5,.5),s2,L[:,k]) for k in(0,1)]].T
    t2=np.gradient(p2,axis=0);t2/=np.linalg.norm(t2,axis=1)[:,None];n2=np.c_[t2[:,1],-t2[:,0]]
    if porch.contains(Point(p2[len(p2)//2]+n2[len(p2)//2]*.4)):n2=-n2
    q2=p2+n2*.18
    for a,b in zip(q2,q2[1:]):
        if np.hypot(*(b-a))>.05:walls.append([*a,*b,F-.3,F+3.05,.3,F+3.05])
print('wall above floor max %.1f | drop in front max %.1f | front top %.1f..%.1f'%(max(cut),max(fill),top[front].min()-F,top[front].max()-F))
gm=F+4.35;print('ground over the porch %.1f above floor, porch %.0f m2, front %.1f m'%(gm-F,porch.area,s_[i1]-s_[i0]))
soil=porch.buffer(.45,join_style=1).difference(area.buffer(.15));soil=max(getattr(soil,'geoms',[soil]),key=lambda g:g.area)
ring=lambda g:np.round(np.array(g.simplify(.05).exterior.coords)[:-1],2).tolist()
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
  rail=rnd(rail),walls=rnd(walls),roads=[dict(w=3.0,p=rnd(np.c_[q,ly]))],pads=[rnd(np.array(flat.exterior.coords)[:-1]),ring(porch.buffer(.1))],porch=dict(poly=ring(max(getattr(porch.buffer(.2).difference(area.buffer(.2)),'geoms',[porch.buffer(.2).difference(area.buffer(.2))]),key=lambda g:g.area)),soil=ring(soil),top=TOP,ground=gm+.12),cars=rnd(cars),
  tunnel=dict(x0=TW,x1=TE,z0=-PV,z1=-16.5,top=TOP,face=round(gm+.1,2),lift=[-0.55,-20.45],plinths=rnd(shade)),court=None,garage=None,
  foot=rnd(np.array(area.union(porch).union(LineString(q).buffer(3)).buffer(1.5).simplify(.3).exterior.coords)))
json.dump(G,open('source/geom.json','w'),separators=(',',':'))

