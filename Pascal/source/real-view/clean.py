import cv2,numpy as np
r=cv2.imread('pano_raw2.png');P=11.5;H,W=r.shape[:2];T=44
q=300 # wrap margin
r=np.hstack([r[:,-q:],r,r[:,:q]]);X=lambda a:int(round((a-60)*P))+q;Y=lambda a:int(round((T-a)*P))
def clone(a0,a1,t,b,sh,db=0):
    global r
    w,h=X(a1)-X(a0),Y(b)-Y(t);src=r[Y(t+db):Y(t+db)+h,X(a0+sh):X(a0+sh)+w].copy()
    m=np.zeros((h,w),'uint8');m[4:-4,4:-4]=255
    big=r.copy();x0,y0=X(a0),Y(t);pad=2
    r=cv2.seamlessClone(src,big,m,(x0+w//2,y0+h//2),cv2.NORMAL_CLONE)
clone(95.5,103.5,-3.8,-15,10);clone(116,122,-8.8,-15,-8)
clone(200.5,205.5,-8.8,-16,-8);clone(205.5,219,-4,-13.5,14.5)
clone(127,132.3,4.5,-15,-5.5);clone(141,146.5,.5,-14,-8);clone(339.5,351.5,-5,-12,-11);clone(265.5,270.5,-7.3,-13,6)
def ink(lines,w,extra=None):
    global r
    m=np.zeros(r.shape[:2],'uint8')
    for l in lines:cv2.polylines(m,[np.array([(X(a),Y(b)) for a,b in l])],False,255,max(1,int(w*P)))
    if extra is not None:m|=extra
    r=cv2.inpaint(r,m,4,cv2.INPAINT_TELEA)
ink([[(259.2,-1.8),(259.4,-12.5)]],1.0)
ink([[(130.2,9),(130,4)]],.7)
ink([[(147,8),(145.8,4),(144.6,0)]],.7)
ink([[(161.5,-2.8),(167,-2.3)]],1.6)
clone(153.4,159,1.2,-14,10)
# the bare tree: everything thin and dark against the sky, then its trunk
x0,x1,y0,y1=X(146),X(168),Y(27),Y(1);g=cv2.cvtColor(r,cv2.COLOR_BGR2GRAY)[y0:y1,x0:x1]
bh=cv2.morphologyEx(g,cv2.MORPH_BLACKHAT,cv2.getStructuringElement(2,(17,17)));m=(bh>7).astype('uint8')*255
sk=np.interp(np.arange(x0,x1),[X(a) for a in(146,150,155,160,165,171)],[Y(a) for a in(7.5,6.8,5,3.4,2.4,.6)]);m[(np.arange(y0,y1)[:,None]>sk[None]-4)]=0
E_=np.zeros(r.shape[:2],'uint8');E_[y0:y1,x0:x1]=cv2.dilate(m,np.ones((7,7)))
ink([[(155,26),(155.2,8),(155.7,.6)]],1.1,E_)
cv2.imwrite('c1.png',r[:,q:-q])
r=r[:,q:-q]
B=np.array([(60,-9.5),(65,-10.5),(72,-13),(76,-19),(90,-19),(93,-13),(126,-13),(131,-11.5),(137,-12),(141,-10.5),(146,-9.5),(152,-10.5),(158,-9.5),(163,-9.5),(168,-10.5),(172,-9),(177,-8.5),(183,-10),(186,-12),(189,-15),(204,-15),(207,-12),(222,-12),(226,-13.5),(232,-15),(240,-16),(252,-15),(258,-12),(262,-11.5),(266,-10),(276,-9.5),(284,-10),(290,-9.5),(297,-9),(303,-11),(313,-10.5),(318,-10.5),(325,-9.5),(340,-9.5),(358,-10.5),(365,-11),(372,-11),(380,-13),(390,-15),(404,-15),(406,-13),(412,-11),(417,-9.5),(420,-9.5)],float)
OW=4096;PP=OW/360;TT,BB=50,-35;OH=int((TT-BB)*PP);az=60+np.arange(OW)/PP;al=(TT-np.arange(OH)/PP)[:,None]
b=np.interp(az,B[:,0],B[:,1]);k=np.hanning(41);k/=k.sum();b=np.convolve(np.r_[b[-20:],b,b[:20]],k,'valid')[None]+.4
rng=np.random.default_rng(3)
def noise(s):
    z=rng.normal(size=OW);z=np.convolve(np.r_[z[-60:],z,z[:60]],np.exp(-.5*(np.arange(-60,61)/s)**2),'same')[60:-60];return z/z.std()
b=b+(noise(14)*.35+noise(4)*.18)[None]
mx=((az-60)*P).astype('f4')[None]*np.ones_like(al,dtype='f4');my=(np.clip((T-al)*P,0,H-1)*np.ones((1,OW))).astype('f4')
o=cv2.remap(np.hstack([r,r[:,:8]]),mx,my,cv2.INTER_CUBIC).astype('f4');d=np.maximum(b-al,0)
def hb(a,s):
    n=int(3*s);z=np.hstack([a[:,-n:],a,a[:,:n]]);return cv2.GaussianBlur(z,(0,0),s)[:,n:-n]
land=o[int((TT+9)*PP):int((TT+18)*PP)].mean((0,1))
# a piece of the real forest (east side), flattened in tone, repeated with cross-faded edges
a0,a1=int((84-60)*PP),int((124-60)*PP);p0,p1=int((TT-2.5)*PP),int((TT+12)*PP);F=o[p0:p1,a0:a1].copy();F=F-cv2.GaussianBlur(F,(0,0),16)
def loop(F,e):
    n=F.shape[1]-e;G=F[:,:n].copy();t=np.linspace(0,1,e)[None,:,None];G[:,:e]=F[:,:e]*np.sqrt(t)+F[:,n:]*np.sqrt(1-t);return G
F=np.clip(F,-34,46);F=loop(F,60);F=loop(F.transpose(1,0,2),40).transpose(1,0,2)
yy,xx=np.mgrid[:OH,:OW];nr=round(OW/F.shape[1]);F=cv2.resize(F,(OW//nr+ (1 if OW%nr else 0),F.shape[0]));tl=F[(yy+ (xx*0))%F.shape[0],(xx+37*(yy//F.shape[0]))%F.shape[1]]
# tone: what lies just above the edge at that place, easing into the common green lower down
rowb=((TT-b[0])*PP).astype(int);tone=np.stack([o[rowb-int(3.2*PP)+i,np.arange(OW)] for i in range(0,int(3*PP),3)]).mean(0)[None];tone=hb(tone,28)
w=np.clip(d/16,0,1)[...,None];hz=(tone.mean(-1)/land.mean())[...,None]
base=tone*(1-w)+land*w;amp=(1-.35*w)*np.clip(1.15-.3*(tone[...,0:1]/tone.mean(-1,keepdims=True)-.8)*3,.45,1);fill=base*.97+tl*amp
u=np.clip(d/.35,0,1)[...,None];o=o*(1-u)+fill*u
w=np.clip((-al-29)/5,0,1);o=o*(1-w[...,None])+land*w[...,None]
# sky above the photos: smooth
top=o[int((TT-34)*PP)-6:int((TT-34)*PP)].mean(0,keepdims=True);sm=hb(np.repeat(top,3,0),70)[:1];mean=o[int((TT-34)*PP)].mean(0)
w=np.clip((al-29)/6,0,1);w=w*w*(3-2*w);t=np.clip((al-34)/14,0,1);up=sm*(1-t[...,None])+mean*t[...,None];s2=hb(o,12);sunny=0
o=o*(1-w[...,None])+up*w[...,None]
# even out the one visible step in the clear sky, right of the sun
w=np.clip((az-243)/6,0,1)*np.clip((268-az)/6,0,1);w=w[None]*np.clip((al-4)/5,0,1);o=o*(1-w[...,None])+hb(o,75)*w[...,None]
o=np.clip(o,0,255).astype('uint8');cv2.imwrite('real.png',o);cv2.imwrite('real.jpg',o,[1,88]);print(o.shape)
c=o[int((TT-34)*PP):];cv2.imwrite('f1.jpg',np.vstack([c[:,:2048],c[:,2048:]]))
