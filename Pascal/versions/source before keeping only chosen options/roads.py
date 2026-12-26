# Road options for the viewer. Each option is a separate patch on top of the same ground,
# so any of them can be switched off, removed or added without touching the house.
import json,base64,pickle,numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString,Polygon,box,Point
from shapely import contains_xy
src=open('geom.py').read()
src=src.replace("zs=ax(-64,76,.4,7000,44)","zs=ax(-94,76,.4,7000,44)").replace("(Zz>-63)","(Zz>-93)")
src=src.replace("bad=np.isnan(h)|(dist>5.5)","""_L=open('/tmp/TheMansion/3d/public/Buitrera_21Sept2026.dxf',errors='replace').read()
dn=[]
_t=cKDTree(p)
for zz_ in np.unique(z):      # contour lines are long and straight by the public road: measure to the line, not to its corners
    i_=np.where(z==zz_)[0]
    for a_,b_ in zip(i_[:-1],i_[1:]):
        if b_==a_+1:
            L_=np.hypot(*(p[b_]-p[a_]))
            if .5<L_<45:dn.append(p[a_]+(p[b_]-p[a_])*np.linspace(0,1,int(L_/1)+2)[:,None])
_d2=cKDTree(np.vstack(dn)).query(np.c_[X.ravel(),Zz.ravel()])[0].reshape(X.shape)
dist=np.where(Zz<-50,np.minimum(dist,_d2),dist)
bad=np.isnan(h)|(dist>5.5)""")
exec(src)
from shapely.geometry import box as Box

base=ho.copy();P2=np.c_[X.ravel(),Zz.ravel()]
rnd3=lambda a:np.round(np.asarray(a,float),2).tolist()
b64=lambda a:base64.b64encode(a.tobytes()).decode()
house=[Polygon(G['terrace']).buffer(.8)]+[Polygon(v).buffer(.6) for v in G['patios'].values()]+[Box(r['x0'],r['z0'],r['x1'],r['z1']).buffer(.8) for r in G['rooms'].values()]
hm=np.zeros(X.shape,bool)
for g_ in house:hm|=contains_xy(g_,X,Zz)
def option(roads,court=None,garage=None):
    """roads: [(points x,z ; level ; half width)]  court: (x0,z0,x1,z1,level)  garage: (x0,z0,x1,z1,open side)"""
    foot=None;S=[];lv=[]
    for q,y,w in roads:
        f=LineString(q).buffer(w,cap_style=2);foot=f if foot is None else foot.union(f)
        t=np.gradient(q,axis=0);t/=np.hypot(*t.T)[:,None];n=np.c_[-t[:,1],t[:,0]]
        for o in np.arange(-w,w+.01,.5):S.append(q+n*o);lv.append(y)
    if court:
        c=Box(*court[:4]);foot=foot.union(c);u,v=np.meshgrid(np.arange(court[0],court[2]+.01,.4),np.arange(court[1],court[3]+.01,.4));S.append(np.c_[u.ravel(),v.ravel()]);lv.append(np.full(u.size,court[4]))
    open_=foot.difference(Box(*garage[:4]).buffer(.02)) if garage else foot
    S=np.vstack(S);lv=np.concatenate(lv);k=contains_xy(open_.buffer(.05),S[:,0],S[:,1]);tr=cKDTree(S[k]);dd,i=tr.query(P2);dd=dd.reshape(X.shape);le=lv[k][i].reshape(X.shape)
    inn=contains_xy(open_.buffer(.15),X,Zz);o=np.maximum(dd-.3,0)
    h=np.where(inn,le-.12,np.clip(base,le-.05-o*2.4,le-.05+o*2.6));h=np.where((dd>14)|(hm&~inn),base,h)
    drop=[]
    if garage:
        gx0,gz0,gx1,gz1,side=garage;y=court[4];back=Box(gx0-.3,gz0-.0,gx1+.3,gz1+4) if side=='n' else Box(gx0,gz0-.3,gx1+4,gz1+.3)
        m=contains_xy(back,X,Zz)&~inn;h=np.where(m,np.maximum(base,np.where(contains_xy(Box(gx0-.3,gz0-.3,gx1+.3,gz1+.3),X,Zz),y+3.5,-99)),h)
        e=~inn;r_=((X>gx0-.2)&(X<gx1+.2)&(abs(Zz-gz0)<1)) if side=='n' else ((Zz>gz0-.2)&(Zz<gz1+.2)&(abs(X-gx0)<1))
        q4=lambda a:np.stack([a[:-1,:-1],a[:-1,1:],a[1:,:-1],a[1:,1:]]);E=q4(e);M=q4(r_).all(0);drop=np.flatnonzero((M&(E.any(0)&~E.all(0))).ravel())
    ch=np.abs(h-base)>.03;cl=np.where(inn,2,np.where(ch,1,0))
    j=np.flatnonzero((ch|inn).ravel());rail=[]
    ring=open_.exterior if open_.geom_type=='Polygon' else max(open_.geoms,key=lambda g:g.area).exterior
    f_=RG((zs,xs),base);n=int(ring.length/1.2);pt=[np.array(ring.interpolate(a/n,normalized=True).coords[0]) for a in range(n+1)]
    for a,b in zip(pt,pt[1:]):
        m_=(a+b)/2;t=(b-a)/np.hypot(*(b-a));c_=m_+np.array([t[1],-t[0]])*1.6
        if open_.contains(Point(c_)):c_=m_-np.array([t[1],-t[0]])*1.6
        y_=lv[k][tr.query(m_)[1]]
        if f_([c_[1],c_[0]])[0]<y_-.9 and f_([m_[1],m_[0]])[0]<y_-.35 and not (garage and Box(*garage[:4]).buffer(.5).contains(Point(m_))):rail.append([*a,lv[k][tr.query(a)[1]],*b,lv[k][tr.query(b)[1]]])
    dv=(np.gradient(xs)[None,:]*np.gradient(zs)[:,None]);print('cells',len(j),'dropped',len(drop),'rails',len(rail),'| fill m3 %.0f cut m3 %.0f'%((np.maximum(h-base,0)*dv).sum(),(np.maximum(base-h,0)*dv).sum()),'max fill %.1f cut %.1f'%((h-base).max(),(base-h).max()))
    return dict(i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(cl.ravel()[j].astype('u1')),drop=np.asarray(drop).tolist(),rail=rnd3(rail),
      roads=[dict(w=w,p=rnd3(np.c_[q,y][::2] if len(q)%2 else np.r_[np.c_[q,y][::2],np.c_[q,y][-1:]])) for q,y,w in roads],court=rnd3(court) if court else None,garage=[*rnd3(garage[:4]),garage[4]] if garage else None,foot=rnd3(foot.buffer(1.5).simplify(.2).exterior.coords))
O={}
mr=np.array([(-49,-71.9),(-40,-72.3),(-20,-72.8),(0,-72.6),(8,-73.2),(16,-74),(22.5,-76.2),(29,-78.5),(42,-83),(50,-85.5)])
near_=lambda L,w:np.flatnonzero((np.array(cKDTree(np.vstack([a+(b-a)*np.linspace(0,1,60)[:,None] for a,b in zip(L[:-1],L[1:])])).query(P2)[0])<w)&inner.ravel()&(~hm).ravel())
G['pub']=b64(near_(mr,2.7).astype('<i4'))
old=np.array([(31,-74.5),(31,-72.5),(27,-67.6),(21.5,-61.8),(15.6,-56.3),(9.4,-51.5),(2,-48.6),(-5,-44.7),(-10.8,-39.5),(-15,-32.7),(-15.9,-24.9),(-14.7,-17),(-13.2,-9)])
O['now']=dict(paint=b64(near_(old,1.9).astype('<i4')))
b=[b for b in pickle.load(open('truck2.pkl','rb')) if b[2]>=12 and b[10]<=4.8 and b[11]<=4][0]
q,rd=b[16],b[17]-1542;ex,ye,z=b[3],b[4],b[5]-1542
ct=(ex-17,ye-6.3,ex,ye+9.3,z);gr=(ex-17,ye+3.8,ex,ye+9.3,'n')
ap=(np.array([[ex-.5,ye-4.6],[ex+10.5,ye-4.6]]),np.array([z,z]),1.7)   # room for the truck to swing out
ap=(np.linspace(ap[0][0],ap[0][1],20),np.full(20,z),1.7)
O['truck']=option([(q,rd,3.25),ap],ct);O['garage']=option([(q,rd,3.25),ap],ct,gr)
# same idea, about 1.6 m higher: steeper road (15%), similar walls
b=min((b for b in pickle.load(open('high.pkl','rb')) if b[2]==15 and 1528.65<=b[1]<1529.6),key=lambda b:b[0]);print('higher',[round(float(v),1) for v in b[1:16]])
q,rd,z,ex,ye=b[16],b[17]-1542,b[1]-1542,b[10],b[11]
O['high']=option([(q,rd,3.25),(np.linspace([ex-.5,ye-4.6],[ex+10.5,ye-4.6],20),np.full(20,z),1.7)],(ex-17,ye-6.3,ex,ye+9.3,z),(ex-17,ye+3.8,ex,ye+9.3,'n'))
# pushed into the hill under the north patio, about 1.4 m higher again, still 15%
b=pickle.load(open('near.pkl','rb'));q,rd,z,ex,ye=b[16],b[17]-1542,b[2]-1542,b[8],b[9]
O['near']=option([(q,rd,3.25),(np.linspace([ex-.5,ye-4.6],[ex+13,ye-4.6],20),np.full(20,z),1.7)],(ex-17,ye-6.3,ex,ye+9.3,z),(ex-17,ye+3.8,ex,ye+9.3,'n'))
# same road and garage as 'near', with natural shapes: curved opening, soil and planting instead of cut walls
def soft(q,rd,ct,gr,apx,wall_=1.1,cs=1.0,fs=1.3,seed=4):
    from shapely.ops import unary_union
    # side walls: the two lines drawn in the floor planner (Garage - curved), read from the plan itself
    x0,z0,x1,z1,y=ct;gf=gr[1];WS,ES=drawn_walls()
    iw=int(np.argmin(np.abs(np.where(WS[:,1]>gf-1.5,WS[:,1],9e9)-gf)));ie=int(np.argmin(np.abs(np.where(ES[:,1]>gf-1.5,ES[:,1],9e9)-gf)));WS[iw,1]=ES[ie,1]=gf
    xa,xb=WS[iw,0],ES[ie,0];xc=(xa+xb)/2;hw=(xb-xa)/2;U=np.linspace(-1,1,61);bul=2.6*(1-U**2)
    lip=np.c_[xc+U*hw,gf-bul];bot=2.4+1.05*(1-U**2);top=bot+.55          # curved front edge of the planted roof
    und=Polygon([*lip,*ES[:ie][::-1],*WS[:iw]]).buffer(0)
    pock=unary_union([Polygon([*WS[iw:],(x0+6,z0+.2),(x0+6,gf-1)]).buffer(0),Polygon([*ES[ie:],(ES[-1,0],gf-5),(x1-2,gf-5),(x1-2,gf-.6)]).buffer(0)])
    outside=unary_union([Polygon([*WS[iw:],(WS[-1,0],z0-6),(x0-14,z0-6),(x0-14,gf),]).buffer(0),Polygon([*ES[ie:],(ES[-1,0],z1),(ES[ie,0],z1)]).buffer(0)])
    drawn=unary_union([LineString([*WS[iw:],(-8.6,z0)]),LineString(ES[ie:])])
    yard=unary_union([Box(x0,z0,x1,gf+.2),Polygon([(x1-1,z0),(apx-4,z0),(apx+9,ye-3.2),(apx+9,ye),(x1-1,ye)])]);road=LineString(q).buffer(3.25,cap_style=2)
    P=unary_union([yard,road]);P=P.buffer(3).buffer(-6).buffer(3);P=unary_union([P,road,pock]);P=P.buffer(.9).buffer(-.9)
    P=P.difference(outside).buffer(-.05).buffer(.05).difference(und.buffer(.01));P=max(P.geoms,key=lambda g:g.area) if P.geom_type!='Polygon' else P
    # level of the paving: road level near the road, yard level elsewhere
    S=[];lv=[];t=np.gradient(q,axis=0);t/=np.hypot(*t.T)[:,None];n=np.c_[-t[:,1],t[:,0]]
    for o in np.arange(-3.25,3.26,.5):S.append(q+n*o);lv.append(rd)
    mx,my=np.meshgrid(np.arange(x0-4,apx+9,.4),np.arange(z0,gf+1.8,.4));m=np.c_[mx.ravel(),my.ravel()];lr=np.interp(cKDTree(q).query(m)[1],np.arange(len(q)),rd)
    S.append(m);lv.append(np.where(m[:,0]<x1+3,y,lr));S=np.vstack(S);lv=np.concatenate(lv);k=contains_xy(P.buffer(.05),S[:,0],S[:,1]);tr=cKDTree(S[k])
    dd,i=tr.query(P2,k=6);lev=(lv[k][i]/(dd+.2)).sum(1)/(1/(dd+.2)).sum(1);lev=lev.reshape(X.shape);d=dist_to(P)
    inU=contains_xy(und,X,Zz);inn=(contains_xy(P,X,Zz)|((dist_line(lip)<.6)&(Zz<gf+.05)&(X>xa)&(X<xb)))&~inU;deep=contains_xy(P.buffer(-.35),X,Zz)
    lip_y=np.interp(X,lip[:,0],y+top-.3);dl=dist_line(lip);SL=np.tan(np.radians(35));st_=lambda x:1.15*np.clip((np.abs((x-xc)/hw)-.3)/.4,0,1)   # 35 degree grass, stone ledge up to 1.15 m toward the ends
    led=lambda x:2.3+.35*np.sin(x*1.3)+.2*np.sin(x*2.9+1);lz=lambda x:np.interp(x,lip[:,0],lip[:,1])
    dv_=Zz-lz(X);mound=lip_y+SL*np.maximum(dv_-.4,0)+st_(X)*np.clip((dv_-led(X))/.35,0,1)-np.where(dl<.95,.2,0)                          # soil rising from the edge of the roof
    sx=np.maximum(np.maximum(xa-X,X-xb),0);side=np.where((Zz>gf-3)&(sx<6),y+2.65-1.0*sx-.9*np.maximum(gf-Zz,0)+SL*np.maximum(Zz-gf-.4,0)+1.15*np.clip((Zz-gf-led(X))/.35,0,1),-99)
    d1=np.maximum(d-.38,0);cut_=lev+np.minimum(d1*6,wall_)+np.maximum(d1-wall_/6,0)*cs
    h=np.clip(base,lev-.05-np.maximum(d-.3,0)*fs,np.where(d<.38,lev,np.maximum(cut_,side)));dh=cKDTree(P2[hm.ravel()]).query(P2)[0].reshape(X.shape);h=np.where(dh<4,np.maximum(h,base-1.5*dh),h);h=np.where(inU,np.maximum(np.minimum(base,mound),lip_y-.2),h);h=np.where(inn,lev-np.where(deep,.4,.1),h)
    far=(d>16)&~inU;h=np.where((far|hm)&~inn,base,h)
    from scipy.ndimage import gaussian_filter
    sm=h
    for _ in range(3):sm=np.where((d>1.4)&(np.abs(h-base)>.03)&(~hm|(dh<.01)&(np.abs(gaussian_filter(base,1)-base)>.35))&(dist_line(lip)>1.2),gaussian_filter(sm,1.3),sm)
    h=np.where(inn|far|hm,h,sm)
    pubm=np.zeros(X.size,bool);pubm[near_(mr,3.2)]=1;h=np.where(pubm.reshape(X.shape)&~inn,base,h)
    q4=lambda a:np.stack([a[:-1,:-1],a[:-1,1:],a[1:,:-1],a[1:,1:]]);E=q4(inU);O_=q4(inn);drop=np.flatnonzero((E.any(0)&O_.any(0)).ravel())
    ch=np.abs(h-base)>.03;cl=np.where(inn,2,np.where(ch,0,0));j=np.flatnonzero((ch|inn).ravel());f_=RG((zs,xs),base);fh=RG((zs,xs),h)
    ring=P.exterior;n_=int(ring.length/.8);pt=[np.array(ring.interpolate(a/n_,normalized=True).coords[0]) for a in range(n_+1)];rail=[];toe=[];L_=lambda p:float(np.interp(0,[0],[ (lv[k][tr.query(p,k=4)[1]]).mean()]))
    for a,b in zip(pt,pt[1:]):
        m_=(a+b)/2;t_=(b-a)/np.hypot(*(b-a));c_=np.array([t_[1],-t_[0]]);c_=-c_ if P.contains(Point(m_+c_*.4)) else c_
        if und.buffer(.4).contains(Point(m_)):continue
        o1,o2=m_+c_*1.0,m_+c_*1.6;yy=L_(m_);g1=fh([o1[1],o1[0]])[0]-yy;g2=fh([o2[1],o2[0]])[0]-yy
        if abs(m_[0]-q[0][0])<5 and m_[1]<q[0][1]+3.4:continue
        if drawn.distance(Point(m_))<.3:s_=min(np.hypot(*(m_-lip[0])),np.hypot(*(m_-lip[-1])));w0=float(np.clip(g1+.12,.8,wall_+.15));w0=max(w0,2.95-2.2*(1-np.cos(np.pi*min(s_/9,1)))/2 if s_<9 else 0);toe.append([*a,*b,L_(a),L_(b),w0,*c_,max(0,-g2)+.6])
        elif g2<-1.0:rail.append([*a,L_(a),*b,L_(b)])
        elif g1>.35:s_=min(np.hypot(*(m_-lip[0])),np.hypot(*(m_-lip[-1])));w0=float(min(g1+.12,wall_+.15));w0=max(w0,2.95-2.2*(1-np.cos(np.pi*min(s_/7,1)))/2 if s_<7 else 0);toe.append([*a,*b,L_(a),L_(b),w0,*c_,.6])
    RK=[]                                                                                                # ledge: natural rocks, not a wall
    for x_ in np.arange(xa-.6,xb+.7,.33):
        t_=float(st_(np.clip(x_,xa,xb)));zz_=lz(x_)+led(x_)+.12
        if t_<.12 or any(g_.contains(Point(x_,zz_)) for g_ in house):continue
        RK.append([x_,zz_,float(fh([zz_-.55,x_])[0]),t_])
    # each wall run fades out in a soft S instead of stopping square
    runs=[];
    for t_ in toe:
        if runs and np.hypot(runs[-1][-1][2]-t_[0],runs[-1][-1][3]-t_[1])<.1:runs[-1].append(t_)
        else:runs.append([t_])
    if len(runs)>1 and np.hypot(runs[-1][-1][2]-runs[0][0][0],runs[-1][-1][3]-runs[0][0][1])<.1:runs[0]=runs.pop()+runs[0]
    atlip=lambda a:min(np.hypot(a[0]-lip[0][0],a[1]-lip[0][1]),np.hypot(a[0]-lip[-1][0],a[1]-lip[-1][1]))<1.6
    toe=[]
    for R_ in runs:
        c_=np.cumsum([np.hypot(t_[2]-t_[0],t_[3]-t_[1]) for t_ in R_]);n0,n1=not atlip(R_[0]),not atlip(R_[-1])
        if c_[-1]<1.6:continue
        for t_,s_ in zip(R_,c_):
            e_=min(s_ if n0 else 99,c_[-1]-s_ if n1 else 99);u_=min(e_/3.2,1);t_[6]=float(max(t_[6]*(.12+.88*u_*u_*(3-2*u_)),.1));toe.append(t_)
    # planting: same shrubs, sizes and density as the rest of the mountain, wherever the road options left bare ground
    bare=unary_union([Polygon(o['foot']).buffer(0) for o in O.values() if o.get('foot')]+[P.union(und).buffer(1)]).difference(P.buffer(.7));rng=np.random.default_rng(seed);PL=[];bb=bare.bounds
    for p_ in rng.uniform([bb[0],bb[1]],[bb[2],bb[3]],(int(.36*(bb[2]-bb[0])*(bb[3]-bb[1])),2)):
        pp=Point(p_);r_=rng.uniform(.3,1.05)
        if not bare.contains(pp) or any(g_.contains(pp) for g_ in house) or pubm[cKDTree(P2).query(p_)[1]]:continue
        if (und.contains(pp) and p_[1]-lz(p_[0])<.5+r_*.8) or P.distance(pp)<r_*.75:continue
        PL.append([*p_,float(fh([p_[1],p_[0]])[0])+r_*.25,r_])
    from scipy.spatial import Delaunay
    e_=np.array(P.segmentize(.8).exterior.coords)[:-1];gx_,gz_=np.meshgrid(np.arange(P.bounds[0],P.bounds[2],.9),np.arange(P.bounds[1],P.bounds[3],.9));c__=np.c_[gx_.ravel(),gz_.ravel()];c__=c__[contains_xy(P.buffer(-.4),c__[:,0],c__[:,1])]
    V_=np.vstack([e_,c__]);T_=Delaunay(V_).simplices;T_=T_[contains_xy(P.buffer(.02),*V_[T_].mean(1).T)];d_,i_=tr.query(V_,k=6);vy=(lv[k][i_]/(d_+.2)).sum(1)/(1/(d_+.2)).sum(1)
    dv=(np.gradient(xs)[None,:]*np.gradient(zs)[:,None]);A_=np.where(inU,0,1);print('soft cells',len(j),'drop',len(drop),'rails',len(rail),'toe',len(toe),'plants',len(PL),'fill %.0f cut %.0f'%((np.maximum(h-base,0)*dv*A_).sum(),(np.maximum(base-h,0)*dv*A_).sum()),'max fill %.1f cut %.1f'%(((h-base)*A_).max(),((base-h)*A_).max()))
    return dict(i=b64(j.astype('<i4')),h=b64(np.round(h.ravel()[j]*40).astype('<i2')),c=b64(cl.ravel()[j].astype('u1')),drop=drop.tolist(),rail=rnd3(rail),toe=rnd3(toe),plants=rnd3(PL),
      roads=[dict(w=3.25,p=rnd3(np.r_[np.c_[q,rd][::2],np.c_[q,rd][-1:]]))],pave=dict(v=rnd3(np.c_[V_,vy]),t=T_.tolist()),rocks=rnd3(RK),court=rnd3(ct),lip=dict(sides=[rnd3(WS[:iw+3]),rnd3(ES[:ie+3])],und=rnd3(np.array(und.exterior.coords)[:-1]),p=rnd3(np.c_[lip,y+top,y+bot]),box=rnd3([x0,gf,x1,z1])),foot=rnd3(P.union(und).buffer(1).simplify(.2).exterior.coords)),P,h
def drawn_walls():
    from scipy.interpolate import CubicSpline
    from scipy.ndimage import gaussian_filter1d
    W={w['id'].rsplit('-',1)[1]:w for w in json.load(open('/tmp/TheMansion/Pascal/floor plans/Garage - curved.json'))['walls']};out=[]
    for ids in(('13','14','15','16'),('17','18')):
        L=[]
        for n in ids:
            w=W[n];p=np.array([[q['u'],-q['v']] for q in [w['a'],*w.get('curve',[]),w['b']]]);t=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
            q=CubicSpline(t,p,bc_type='natural')(np.linspace(0,t[-1],80)) if len(p)>2 else p          # the same curve the planner draws
            L+=list(q[1:] if L else q)
        L=np.array(L);t=np.r_[0,np.cumsum(np.hypot(*np.diff(L,axis=0).T))];n=int(t[-1]/.2);g=np.c_[[np.interp(np.linspace(0,t[-1],n),t,L[:,k]) for k in(0,1)]].T
        out.append(gaussian_filter1d(g,4,axis=0,mode='nearest'));out[-1][0]=L[0];out[-1][-1]=L[-1]
    return out
def dist_to(P):
    r=np.array([P.exterior.interpolate(a).coords[0] for a in np.arange(0,P.exterior.length,.15)]);d=cKDTree(r).query(P2)[0].reshape(X.shape);return np.where(contains_xy(P,X,Zz),0,d)
def dist_line(l):
    r=np.vstack([a+(b-a)*np.linspace(0,1,6)[:,None] for a,b in zip(l[:-1],l[1:])]);return cKDTree(r).query(P2)[0].reshape(X.shape)
O['soft'],softP,softH=soft(q,rd,(ex-17,ye-6.3,ex,ye+9.3,z),(ex-17,ye+3.8,ex,ye+9.3,'n'),ex+13)
pickle.dump((softP,softH,base,xs,zs),open('soft.pkl','wb'))
b=min((b for b in pickle.load(open('wide.pkl','rb')) if b[1]=='further up'),key=lambda b:b[0]);q=b[-1];q=q[q[:,1]<-24.5];lq=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
O['west']=option([(q,1524-1542+14*lq/lq[-1],2.5)],(-27.6,-25.5,-20.7,-5.5,-4.),(-20.7,-23.6,-15.2,-10.1,'w'))
G['opt']=O;G['t']=dict(nx=len(xs),nz=len(zs),xs=np.round(xs,2).tolist(),zs=np.round(zs,2).tolist(),h=i16(base,40),m=base64.b64encode(mask.tobytes()).decode())
json.dump(rd_(G) if 'rd_' in dir() else json.loads(json.dumps(G,default=float)),open('web/geom.json','w'),separators=(',',':'))
print(X.shape,len(open('web/geom.json').read())/1e6,'MB')
