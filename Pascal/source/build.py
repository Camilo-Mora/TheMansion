import re,json,base64,numpy as np,cv2,sys
src=open('geom.py').read()
src=src.replace("xs=ax(-50,56,.4,7000,44);zs=ax(-64,76,.4,7000,44)","xs=np.arange(-64,64.01,.5);zs=np.arange(-64,64.01,.5)")
i=src.index("dt,mt=dpoly(G['terrace'])")
src=src[:i].replace("G['corridor']=[[min(x,7.6),y] for x,y in smooth(big(cor,9),L).tolist()]","G['corridor']=smooth(big(cor,9),L).tolist()")
exec(src)
r=lambda v,n=3:round(float(v),n)
from shapely.geometry import Polygon,Point,LineString
from shapely.ops import unary_union
def simp(q,t=.06):return [[r(a),r(b)] for a,b in Polygon(q).simplify(t).exterior.coords[:-1]]
u=lambda x,y:[r(v) for v in W(U,[(x,y)])[0]]
l=lambda x,y:[r(v) for v in W(L,[(x,y)])[0]]
rooms_={k:v for k,v in G['rooms'].items() if k!='LO'};pat={k:v for k,v in G['patios'].items() if k!='LO'}
rect=lambda q:Polygon([(q['x0'],q['z0']),(q['x1'],q['z0']),(q['x1'],q['z1']),(q['x0'],q['z1'])])
RP={k:rect(q) for k,q in rooms_.items()};PP={k:Polygon(q).buffer(0) for k,q in pat.items()}
COR=Polygon(G['corridor']).buffer(0);TER=Polygon(G['terrace']).buffer(0);POOL=Polygon(G['pool'])
D0=4.0  # storey drop
# ---------- ground
from scipy.interpolate import RegularGridInterpolator as RG
og=RG((zs,xs),orig,bounds_error=False,fill_value=None)
dt,mt=dpoly(G['terrace']);ho=np.minimum(orig,-.12)
ho=np.maximum(ho,-.12-1.05*np.maximum(dt-.6,0))
for k,q in rooms_.items():
    dd,_=dpoly(list(RP[k].exterior.coords[:-1]));fr={'n':q['z0']-Zz,'e':X-q['x1'],'w':q['x0']-X}[q['face']]
    ho=np.maximum(ho,-.5-1.05*np.maximum(dd-.5,0)-2.2*np.clip(fr,0,99))
dc,mc=dpoly(simp(G['corridor'],.05));ho=np.where((orig>-2.6)&(dc<6),np.maximum(ho,-.3-1.05*np.maximum(dc-.6,0)),ho)
ho=np.where(mt,-.32,ho);pre=ho.copy();pg=RG((zs,xs),pre,bounds_error=False,fill_value=None)
for q in [p.buffer(.2) for p in PP.values()]+[p.buffer(.5) for p in RP.values()]+[COR.buffer(.65)]:ho=np.where(inside(q.exterior.coords),np.minimum(ho,-D0-.3),ho)
RAMP=[u(278,345),u(323,345),u(323,465),u(452,465),u(452,557),u(278,557)]
ho=np.where(inside(Polygon(RAMP).buffer(.5).exterior.coords),-D0-.3,ho);ho=np.where(inside(POOL.exterior.coords),np.minimum(ho,-1.9),ho)
far=np.hypot(X,Zz*.8)>36
i_=np.argwhere(far&(ho>-4));print('high far cells',len(i_),[(float(X[a,b]),float(Zz[a,b]),round(float(ho[a,b]),1),bool(bad[a,b])) for a,b in i_[:6]])
for _ in range(3):   # ease the ground beyond the survey, so it carries no steps
    g_=gaussian_filter(ho,8,mode='nearest');k_=np.clip((dist-3)/8,0,1)*bad*(np.hypot(X,Zz)>40);ho=ho*(1-k_)+g_*k_
N={};kids={}
def add(id_,type_,parent,**k):
    N[id_]=dict(object='node',id=id_,type=type_,parentId=parent,visible=True,metadata={},**k)
    kids.setdefault(parent,[]).append(id_);return id_
S,B,L0,LM,L1='site_buitrera','building_house','level_upper','level_lower','level_roof'
heights=base64.b64encode(np.round(ho/.01).astype('<i2').tobytes()).decode()
LOT=[(38.6,-74.2),(33.8,-70.8),(23.5,-59.3),(20,-53.1),(15.5,-48.5),(12.5,-46.7),(4,-34),(4.7,-23),(6.6,-14.2),(9.2,2.8),(13.7,25.4),(10.8,30.3),(-1.6,27.5),(-6.7,26.1),(-14.5,24.4),(-19,23.6),(-22.6,22.7),(-29.2,21.2),(-32.6,20.3),(-34.9,19.3),(-38,14.3),(-39.7,9.9),(-42.3,4.1),(-43.8,.3),(-44.6,-2.1),(-46.6,-8.1),(-47.2,-10.3),(-49.6,-34.2),(-48.4,-38),(-47.8,-40.4),(-46.1,-43.7),(-45.2,-45.4)]
EAST=[(13.7,25.4),(16.5,17.4),(18.2,-6.5),(20.5,-16.6),(15.9,-31.8),(15.5,-48.5)]
SOUTH=[(10.8,30.3),(10.4,45.4),(8.3,56.7)],[(-29.2,21.2),(-16.3,50.2)]
e=63.9
add(S,'site',None,name='Buitrera hilltop',polygon=dict(type='polygon',points=[[-e,-e],[e,-e],[e,e],[-e,e]]),
 terrain=dict(type='heightfield',origin=[-64,-64],spacing=.5,cols=257,rows=257,step=.01,heights=heights),contourIntervalIn=39.37,contours3d=False,northRotation=0,camera=dict(position=[62,30,40],target=[0,-3,0],mode='perspective'),presentation=dict(shadows=True))
add(B,'building',S,name='Mountain house',position=[0,0,0],rotation=[0,0,0],groundLevelId=L0)
add(LM,'level',B,name='Lower level',level=-1,height=D0,baseElevation=-D0)
add(L0,'level',B,name='Upper level',level=0,height=3.1,baseElevation=0)
add(L1,'level',B,name='Roof',level=1,height=2.5,baseElevation=0)
# ---------- plan images
for n,t,lv,y in(('Upper',U,L0,.09),('Lower',L,LM,.09)):
    f=f'/tmp/TheMansion/Final/Level_{n}.png';h_,w_=cv2.imread(f).shape[:2];c=W(t,[(w_/2,h_/2)])[0]
    add(f'guide_{n.lower()}','guide',lv,name=f'Floor plan: {n.lower()} level',url='data:image/png;base64,'+base64.b64encode(open(f,'rb').read()).decode(),position=[r(c[0]),y,r(c[1])],rotation=[0,0,0],scale=r(w_/t[0]/10,5),opacity=55,scaleReference=None)
ST,CO,GR,WD,WH='scene:mat_stone','scene:mat_conc','scene:mat_grass','scene:mat_wood','scene:mat_white'
nw=[0]
def wall(lv,a,b,h=None,m=WH,t=.15,name=None,glass=False,m2=None,**k):
    nw[0]+=1;x=dict(start=[r(v) for v in a],end=[r(v) for v in b],thickness=t,children=[],frontSide='unknown',backSide='unknown')
    if h:x['height']=r(h)
    if glass:x.update(wallType='curtain',curtainWall=dict(construction='stick',framing='capped',columns=dict(layout='maximum-spacing',count=3,spacing=1.6,alignment='center'),rows=dict(layout='count',count=1,spacing=1.5,alignment='center'),mullionWidth=.05,transomWidth=.05,perimeterWidth=.05,jointWidth=.01,glassThickness=.024,panelType='glass',spandrel='none',frameColor='#26231f',glassColor='#a9c4cb',solidColor='#53616d',glassOpacity=.28,glassRoughness=.12,panels=[]))
    else:x['slots']=dict(a=m,b=m2 or m)
    x.update(k);return add(f'wall_{lv[6:]}{nw[0]:03d}','wall',lv,name=name or('Glass wall' if glass else 'Wall'),**x)
ns=[0]
def slab(lv,poly,el,th,m,name,holes=(),**k):
    ns[0]+=1;return add(f'slab_{lv[6:]}{ns[0]:03d}','slab',lv,name=name,polygon=[[r(a),r(b)] for a,b in poly],holes=[[[r(a),r(b)] for a,b in q] for q in holes],holeMetadata=[dict(source='manual') for _ in holes],elevation=el,thickness=th,recessed=False,autoFromWalls=False,slots=dict(surface=m),**k)
nb=[0]
def prism(lv,quad,b0,t0,m,name):   # quad CCW-ish corners, per-corner bottoms and tops
    nb[0]+=1;A=sum(quad[i][0]*quad[(i+1)%4][1]-quad[(i+1)%4][0]*quad[i][1] for i in range(4))
    o=[0,1,2,3] if A>0 else [3,2,1,0]
    f=lambda v:v if isinstance(v,(list,tuple)) else [v]*4
    b0,t0=f(b0),f(t0);cx=sum(q[0] for q in quad)/4;cz=sum(q[1] for q in quad)/4
    V=[dict(id=f'v{i}',position=[r(quad[j][0]-cx),r(b0[j]),r(quad[j][1]-cz)]) for i,j in enumerate(o)]+[dict(id=f'v{i+4}',position=[r(quad[j][0]-cx),r(t0[j]),r(quad[j][1]-cz)]) for i,j in enumerate(o)]
    E=[(0,1),(1,2),(2,3),(3,0),(4,5),(5,6),(6,7),(7,4),(0,4),(1,5),(2,6),(3,7)]
    F=[('bottom',(0,1,2,3)),('top',(4,7,6,5)),('front',(0,4,5,1)),('right',(1,5,6,2)),('back',(2,6,7,3)),('left',(3,7,4,0))]
    return add(f'block_{nb[0]:03d}','block',lv,name=name,children=[],position=[r(cx),0,r(cz)],rotation=0,topology=dict(vertices=V,edges=[dict(id=f'e{i}',vertexIds=[f'v{a}',f'v{b}']) for i,(a,b) in enumerate(E)],faces=[dict(id='f-'+n,vertexIds=[f'v{i}' for i in q],materialSlot='body') for n,q in F]),slots=dict(body=m),slotNames=dict(body='Body'))
bx=lambda lv,a,b,y0,y1,m,name:prism(lv,[(a[0],a[1]),(b[0],a[1]),(b[0],b[1]),(a[0],b[1])],y0,y1,m,name)
def zone(lv,poly,name,color):add('zone_'+re.sub(r'\W','',name.lower()),'zone',lv,name=name,polygon=[[r(a),r(b)] for a,b in poly],holes=[],color=color,spaceRole='generic')
doors=[]
# ---------- upper level
beach=simp(G['beach']);pool=simp(G['pool'],.04)
slab(L0,simp(G['terrace']),0,.3,CO,'Terrace and house floor',[RAMP,pool],fillToTerrain=True)
ns[0]+=1;add('slab_pool','slab',L0,name='Pool',polygon=pool,holes=[],holeMetadata=[],elevation=-1.5,thickness=.2,recessed=True,autoFromWalls=False,slots=dict(surface='scene:mat_basin'))
slab(L0,simp(Polygon(beach).union(Polygon(pool).buffer(.35)).exterior.coords),.03,.03,'scene:mat_sand','Pool edge',[pool])
slab(L0,pool,-.15,.03,'scene:mat_water','Pool water',support='open')
h0,h1=u(278,123),u(452,557)
fl=[u(278,123),u(452,123),u(452,465),u(323,465),u(323,345),u(278,345)];slab(L0,fl,.03,.03,WD,'House floor finish')
w=lambda a,b,**k:wall(L0,u(*a),u(*b),**k)
w((278,123),(452,123),glass=True,name='North glass');w((278,336),(278,123),glass=True,name='West glass');w((452,123),(452,323),glass=True,name='East glass');w((452,408),(452,447),glass=True,name='Bedroom window')
for a,b in(((278,336),(278,511)),((452,557),(278,557)),((452,323),(452,408)),((452,447),(452,557))):w(a,b,m=ST,m2=ST,t=.3,name='Stone wall')
w((323,337),(323,465),name='Ramp wall');w((323,349),(408,349),name='Kitchen wall')
q=w((323,394),(452,394));doors.append((q,(434-323)/129,.8));q=w((323,465),(452,465));doors.append((q,(412-323)/129,1.4))
q=w((370,394),(370,465));doors.append((q,.17,.7));q=w((357,349),(357,394));doors.append((q,.33,.7));w((323,436),(349,436));w((278,511),(413,511),m=CO,name='Ramp divider',h=1.0)
bx(L0,u(322,278),u(402,305),.03,.95,'scene:mat_dark','Kitchen island');bx(L0,u(328,336),u(406,347),.03,.93,WD,'Kitchen counter')
# ramp, level-local to upper
A0,A1=0,-D0*5.38/14.9;B1=-D0*9.42/14.9
prism(L0,[u(278,345),u(323,345),u(323,465),u(278,465)],[-.25,-.25,A1-.25,A1-.25],[0,0,A1,A1],CO,'Ramp 1')
bx(L0,u(278,465),u(323,511),A1-.25,A1,CO,'Ramp landing 1')
prism(L0,[u(323,465),u(413,465),u(413,511),u(323,511)],[A1-.25,B1-.25,B1-.25,A1-.25],[A1,B1,B1,A1],CO,'Ramp 2')
bx(L0,u(413,465),u(452,557),B1-.25,B1,CO,'Ramp landing 2')
prism(L0,[u(290,511),u(413,511),u(413,557),u(290,557)],[-D0-.05,B1-.25,B1-.25,-D0-.05],[-D0+.02,B1,B1,-D0+.02],CO,'Ramp 3')
# BBQ
for y in(945,992):w((467,y),(576,y),m=ST,t=.2,h=2.6,name='BBQ stone wall')
for x in(467,576):w((x,945),(x,992),m=ST,t=.2,h=2.6,name='BBQ stone wall')
for x in(490,512,531,553):w((x,953),(x,992),h=2.6,t=.1)
bx(L0,u(467,888),u(576,905),0,1.05,ST,'BBQ bar');bx(L0,u(467,905),u(482,942),0,1.05,ST,'BBQ bar return')
RU='scene:mat_rust'
for x in(447,600):
    for y in(850,939,990):c=u(x,y);bx(L0,(c[0]-.08,c[1]-.08),(c[0]+.08,c[1]+.08),0,2.75,RU,'Pergola post')
for x in(447,473,495,521,547,568,600):c,d_=u(x,843),u(x,998);bx(L0,(c[0]-.05,c[1]),(c[0]+.05,d_[1]),2.93,3.11,RU,'Pergola beam')
for y in(850,939,990):c,d_=u(444,y),u(603,y);bx(L0,(c[0],c[1]-.07),(d_[0],c[1]+.07),2.75,2.93,RU,'Pergola beam')
c=u(157,117);bx(L0,(c[0]-.55,c[1]-.55),(c[0]+.55,c[1]+.55),0,.42,'scene:mat_dark','Fire pit')
# ---------- roof
slab(L1,[(h0[0]-1.3,h0[1]-2),(h1[0]+1.3,h0[1]-2),(h1[0]+1.3,h1[1]+1),(h0[0]-1.3,h1[1]+1)],.07,.07,WD,'Roof soffit');slab(L1,[(h0[0]-1.35,h0[1]-2.05),(h1[0]+1.35,h0[1]-2.05),(h1[0]+1.35,h1[1]+1.05),(h0[0]-1.35,h1[1]+1.05)],.37,.3,CO,'House roof')
a,b=u(462,940),u(581,997);slab(L1,[(a[0],a[1]),(b[0],a[1]),(b[0],b[1]),(a[0],b[1])],-.33,.15,CO,'BBQ roof',support='open')
# ---------- lower level
slab(LM,simp(G['corridor']),0,.2,CO,'Lower lobby and passages')
W3=[(131,723,1),(234,981,1)];E3=[(449,989),(461,771)]
def west(x0,y0):  # y0 = closet wall
    X1,Y=x0+87,y0;wl=lambda a,b,**k:wall(LM,l(*a),l(*b),h=2.75,t=.12,**k)
    doors.append((wl((x0,Y),(x0+67,Y)),.46,.8));wl((x0+67,Y),(x0+67,Y+45));doors.append((wl((x0,Y+45),(X1,Y+45)),.63,.8))
def east(x0,y0):
    X1,Y=x0+88,y0;wl=lambda a,b,**k:wall(LM,l(*a),l(*b),h=2.75,t=.12,**k)
    doors.append((wl((x0+20,Y),(X1,Y)),.54,.8));wl((x0+20,Y),(x0+20,Y+42));doors.append((wl((x0,Y+42),(X1,Y+42)),.37,.8))
names=dict(R1='Bedroom north',R2='Bunk room',R3='Bedroom west',R4='Bedroom southwest',R5='Bedroom east',R6='Bedroom southeast')
entry=dict(R1=('s',(250-126)/172),R2=('w',(261-138)/171),R3=('e',(755-633)/171),R4=('e',(1013-891)/171),R5=('w',(803-680)/171),R6=('w',(1021-898)/170))
for k,q in rooms_.items():
    x0,z0,x1,z1=[q[c] for c in('x0','z0','x1','z1')];side=dict(n=((x0,z0),(x1,z0)),e=((x1,z0),(x1,z1)),s=((x1,z1),(x0,z1)),w=((x0,z1),(x0,z0)))
    for s,(a,b) in side.items():
        g_=s==q['face'];i_=wall(LM,a,b,h=2.75,t=.12 if g_ else .25,glass=g_,m=WH,name=names[k]+(' glass front' if g_ else ' wall'))
        if s==entry[k][0]:t_=entry[k][1];doors.append((i_,1-t_ if s in'sw' else t_,.9))
    slab(LM,RP[k].exterior.coords[:-1],.02,.2,WD if k!='R2' else CO,names[k]+' floor')
    ex=dict(n=(1.1,.9,1.1,1.1),e=(1.1,1.1,.9,1.1),w=(.9,1.1,1.1,1.1))[q['face']];f_=lambda d:[(x0-ex[0]-d,z0-ex[1]-d),(x1+ex[2]+d,z0-ex[1]-d),(x1+ex[2]+d,z1+ex[3]+d),(x0-ex[0]-d,z1+ex[3]+d)]
    slab(L0,f_(0),-.52,.65,CO,names[k]+' roof',support='open');slab(L0,f_(-.12),-.38,.14,GR,names[k]+' grass roof',support='open')
    zone(LM,RP[k].exterior.coords[:-1],names[k],'#c98b4b')
    p_=simp(list(PP[k].exterior.coords),.05);slab(LM,p_,0,.3,'scene:mat_trav',names[k]+' patio',fillToTerrain=True)
    # retaining wall round the patio, sloping with the ground
    ring=LineString(list(PP[k].exterior.coords)).difference(RP[k].buffer(.1))
    segs=[ring] if ring.geom_type=='LineString' else list(ring.geoms)
    from shapely.ops import linemerge
    m_=linemerge(segs) if len(segs)>1 else segs[0];segs=[m_] if m_.geom_type=='LineString' else list(m_.geoms)
    for s in segs:
        if s.length<1:continue
        n=max(2,int(round(s.length/1.1)));pt=[np.array(s.interpolate(i/n,normalized=True).coords[0]) for i in range(n+1)]
        fc=dict(n=((x0,z0),(x1,z0)),e=((x1,z0),(x1,z1)),w=((x0,z0),(x0,z1)))[q['face']]
        for e_ in(0,-1):
            c_=min(fc,key=lambda v:np.hypot(*(np.array(v)-pt[e_])))
            if np.hypot(*(np.array(c_)-pt[e_]))<1.2:pt[e_]=np.array(c_)
        c=np.array(PP[k].centroid.coords[0]);top=[]
        for p_ in pt:
            o=p_+(p_-c)/np.hypot(*(p_-c))*.8;top.append(min(max(.45,float(pg((o[1],o[0])))+D0+.18),D0-.6))
        for i in range(n):wall(LM,pt[i],pt[i+1],h=top[i],t=.35,m=ST,name=names[k]+' retaining wall',endHeightOffset=r(top[i+1]-top[i]),fillToTerrain=True)
west(131,723);west(234,981);east(449,989);east(461,771)
wl=lambda a,b,**k:wall(LM,l(*a),l(*b),h=k.pop('h',2.75),t=k.pop('t',.12),**k)
doors.append((wl((217,84),(217,150)),.55,.8));wl((217,150),(262,150));doors.append((wl((262,84),(262,171)),.64,.8))
for a,b in(((258,306),(258,433)),((358,433),(258,433)),((385,401),(385,466)),((385,466),(289,466)),((285,401),(385,401)),((285,306),(285,401))):wl(a,b,m=CO,t=.2,h=3.4 if a!=(358,433) else 2.0,name='Ramp shell')
for a,b in(((285,337),(318,337)),((318,337),(318,360)),((285,360),(318,360)),((285,375),(318,375))):wl(a,b)
doors.append((wl((318,375),(318,401)),.5,.7))
# lobby walls: earth side concrete, valley side glass
cut=unary_union([p.buffer(.45) for p in RP.values()]+[Polygon([l(250,300),l(392,300),l(392,470),l(250,470)]).buffer(.2)])
ring=LineString(COR.simplify(.05).exterior.coords)
def outer(p):
    s=ring.project(Point(p));a,b=np.array(ring.interpolate(max(0,s-.2)).coords[0]),np.array(ring.interpolate(min(ring.length,s+.2)).coords[0]);t=(b-a)/np.hypot(*(b-a));n=np.array([t[1],-t[0]])
    return p+n*1.3 if not COR.contains(Point(p+n*.3)) else p-n*1.3
n=int(ring.length/1.0);pt=[np.array(ring.interpolate(i/n,normalized=True).coords[0]) for i in range(n+1)];ng=0
for a,b in zip(pt,pt[1:]):
    m_=(a+b)/2
    if cut.intersects(LineString([a,b])):continue
    o=outer(m_);g_=float(og((o[1],o[0])))<-2.6;ng+=g_
    wall(LM,a,b,h=3.1,t=.2 if not g_ else .1,m=CO,glass=g_,name='Lounge glass' if g_ else 'Lobby wall')
print('lounge glass panels',ng)
out=COR.buffer(1.25).difference(TER.buffer(-.2))
for i,g_ in enumerate(out.geoms if out.geom_type=='MultiPolygon' else [out]):
    if g_.area<1.5:continue
    g_=g_.simplify(.06);slab(L0,list(g_.exterior.coords)[:-1],-.34,.4,CO,'Passage roof',[list(h.coords)[:-1] for h in g_.interiors],support='open');slab(L0,list(g_.exterior.coords)[:-1],-.24,.1,GR,'Passage grass roof',[list(h.coords)[:-1] for h in g_.interiors],support='open')
zone(LM,simp(G['corridor']),'Lobby','#8a8a8a');zone(L0,[u(278,123),u(452,123),u(452,337),u(278,337)],'Living and kitchen','#4b8bc9');zone(L0,[u(370,394),u(452,394),u(452,465),u(370,465)],'Guest bedroom','#c98b4b')
# ---------- lot lines as low coloured markers
def line(pts,name,c):
    m='scene:mat_lot' if 'lot' in name else 'scene:mat_fam'
    q=[p for p in pts if max(abs(p[0]),abs(p[1]))<63]
    for i,(a,b) in enumerate(zip(q,q[1:])):
        add(f'fence_{re.sub(chr(92)+"W","",name)[:8].lower()}{i:02d}','fence',L0,name=name,start=list(a),end=list(b),height=.7,thickness=.06,style='rail',color=c,baseHeight=0,surfaceMode='level',slots={k:m for k in('post','rail','base','infill','posts','rails','surface')})
line(LOT,'Your lot line','#d02020');line(EAST,'East strip (family land)','#e8902a')
for s in SOUTH:line(s,'South strip (family land)','#e8902a')
for i,k in kids.items():
    if i and 'children' not in N[i] or i and i in(S,B,L0,LM,L1):N[i]['children']=k
mat=lambda i,n,c,ro,op=1:dict(id=i,name=n,material=dict(preset='custom',properties=dict(color=c,roughness=ro,metalness=0,opacity=op,transparent=op<1,side='front')))
json.dump(dict(nodes=N,rootNodeIds=[S],materials={**{'mat_'+a:mat('mat_'+a,b,c,.9) for a,b,c in(('stone','Stone wall','#8f8068'),('conc','Concrete','#b9b4a9'),('grass','Green roof','#8c9c55'),('wood','Wood','#9a6b43'),('white','Plaster','#ebe5d9'),('basin','Pool basin','#5fc4cc'),('sand','Pool edge','#d9bf95'),('dark','Charcoal','#45433f'),('trav','Patio stone','#d8cdb8'),('lot','Lot line marker','#d02020'),('fam','Family strip marker','#e8902a'))},'mat_water':mat('mat_water','Pool water','#1fa3b4',.08,.8),'mat_rust':mat('mat_rust','Rust steel','#4a2118',.6)}),open('scene.json','w'))
json.dump(doors,open('doors.json','w'))
from collections import Counter;print(Counter(n['type'] for n in N.values()),len(json.dumps(N))/1e6,'MB')
# facts to report
c=[u(300,345),u(300,488),u(432,488),u(432,534),u(290,534)];ln=sum(np.hypot(a[0]-b[0],a[1]-b[1]) for a,b in zip(c,c[1:]));print('ramp centreline m',round(ln,1),'slope %',round(100*D0/ln,1),'terrace m2',round(TER.area),'pool m2',round(POOL.area),'house',round(h1[0]-h0[0],1),round(h1[1]-h0[1],1))
print({k:(round(v.area),round(PP[k].area)) for k,v in RP.items()},'pool over corridor m2',round(POOL.intersection(COR).area,1))
