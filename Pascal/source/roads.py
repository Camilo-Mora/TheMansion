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
b=min((b for b in pickle.load(open('wide.pkl','rb')) if b[1]=='further up'),key=lambda b:b[0]);q=b[-1];q=q[q[:,1]<-24.5];lq=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
O['west']=option([(q,1524-1542+14*lq/lq[-1],2.5)],(-27.6,-25.5,-20.7,-5.5,-4.),(-20.7,-23.6,-15.2,-10.1,'w'))
G['opt']=O;G['t']=dict(nx=len(xs),nz=len(zs),xs=np.round(xs,2).tolist(),zs=np.round(zs,2).tolist(),h=i16(base,40),m=base64.b64encode(mask.tobytes()).decode())
json.dump(rd_(G) if 'rd_' in dir() else json.loads(json.dumps(G,default=float)),open('web/geom.json','w'),separators=(',',':'))
print(X.shape,len(open('web/geom.json').read())/1e6,'MB')
