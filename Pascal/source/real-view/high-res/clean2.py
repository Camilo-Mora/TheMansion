# takes the near ground, posts, plants and the bare trees out of panorama-clear and writes the picture for the app (real-view.jpg)
import cv2,numpy as np
P=29.2;T=44;top0=int((44-30.4)*P);r=np.vstack([cv2.imread('raw.png')[:top0],cv2.imread('d_s.png')]);H,W=r.shape[:2];q=300;wrap=lambda z:np.hstack([z[:,-q:],z,z[:,:q]]);r=wrap(r);p1=wrap(np.vstack([np.zeros((top0,W,3),'uint8'),cv2.imread('ph1.png')]))
X=lambda a:int(round((a-60)*P))+q;Y=lambda a:int(round((T-a)*P))
def clone(a0,a1,t,b,sh,db=0,src=None):
    global r
    w,h=X(a1)-X(a0),Y(b)-Y(t);s=(r if src is None else src)[Y(t+db):Y(t+db)+h,X(a0+sh):X(a0+sh)+w].copy();m=np.zeros((h,w),'uint8');m[8:-8,8:-8]=255
    x0,x1,y0,y1=X(a0)-40,X(a1)+40,max(Y(t)-40,0),min(Y(b)+40,H);sub=r[y0:y1,x0:x1].copy();r[y0:y1,x0:x1]=cv2.seamlessClone(s,sub,m,(X(a0)-x0+w//2,Y(t)-y0+h//2),cv2.NORMAL_CLONE)
def shift(lines,w,dx,dy=0):   # cover thin things with what stands just beside them
    global r
    m=np.zeros(r.shape[:2],'uint8')
    for l in lines:cv2.polylines(m,[np.array([(X(a),Y(b)) for a,b in l])],False,255,max(2,int(w*P)),16)
    m=cv2.GaussianBlur(cv2.dilate(m,np.ones((5,5))),(0,0),2.5)[...,None]/255.;s=np.roll(r,(-int(-dy*P),-int(dx*P)),(0,1));r=(r*(1-m)+s*m).astype('uint8')
clone(370,379.8,-.8,-11.5,0,0,p1)
clone(104.6,109,-5.4,-12.5,4.4);clone(96.5,105.8,-1.6,-13,-19.5,2)
clone(118.8,124.2,-6,-13,-6.5)
shift([[(131.7,9),(131.3,4),(131,0),(130.7,-5),(130.4,-13)]],.5,-1.1)
shift([[(131.2,.3),(127,2.2)],[(131,-2.3),(126.7,-1.2)],[(131,-1.8),(134.7,-.3)],[(131.3,4.3),(134.3,5.4)],[(131.2,2),(134.4,3.9)],[(130.7,-6.3),(126.6,-6.7)],[(130.8,-4.6),(134.2,-4)],[(131.2,.8),(134,1.5)]],.3,0,.6)
clone(131.6,136.8,-7.8,-12,5)
shift([[(148,9),(147.6,7.5),(146.5,4.5),(145.3,.5),(144.2,-4),(143.8,-7),(143.5,-11.5)]],.6,-1.3,.4)
shift([[(146.2,4),(142.2,6.5)],[(146.7,5),(149.2,4.6)],[(146,2.1),(150,.3)],[(145.3,-.8),(149,-2)],[(144.2,-3),(147,-3.4)],[(147.3,6.5),(144.3,7.7)],[(147,6),(150.3,6)]],.3,0,.6)
shift([[(148.4,-6),(147.6,-8),(147,-13)]],.9,-1.6);shift([[(141.6,-7.6),(140.6,-10)]],.6,-1.2)
# bare tree on the south-east: thin dark things against the sky, then trunk and branches over the hills
sk=lambda a:np.interp(a,[140,144,150,153.8,162.3,170],[11.3,10.2,9.2,8,5.2,2.9])
x0,x1,y0,y1=X(146),X(166),Y(28),Y(4);S=cv2.resize(r[y0:y1,x0:x1],None,fx=.5,fy=.5,interpolation=3)
al=28-np.arange(S.shape[0])*2/P;a_=146+np.arange(S.shape[1])*2/P;K=cv2.getStructuringElement(2,(23,23));ab=al[:,None]-sk(a_)[None]
g=cv2.cvtColor(S,6);land_=(ab<.1);G_=S.copy();G_[land_]=255 if 0 else G_[land_];F=S.copy()
F[land_]=0;F=cv2.morphologyEx(F,cv2.MORPH_CLOSE,K);bh=cv2.cvtColor(F,6).astype(int)-g
m=((bh>5)&(ab>.1)).astype('uint8')*255;m=cv2.dilate(m,np.ones((5,5)));cv2.line(m,(int((156.3-146)*P/2),int(1.5*P/2)),(int((156.7-146)*P/2),int((28-7.4)*P/2)),255,int(.8*P/2));m[ab<.1]=0
F=cv2.inpaint(S,m,4,cv2.INPAINT_TELEA);G_=cv2.GaussianBlur(F,(0,0),3.5);wg=np.clip((ab-.8)/.8,0,1)[...,None];F=(F*(1-wg)+G_*wg).astype('uint8');e=np.minimum(np.clip((a_-146)/1.5,0,1),np.clip((166-a_)/1.5,0,1))[None]*np.clip((28-al)/1.,0,1)[:,None];m=np.maximum(m*np.clip(e*3,0,1),255*wg[...,0]*e).astype('uint8')
F2=cv2.resize(F,(x1-x0,y1-y0),interpolation=2);M=cv2.GaussianBlur(cv2.resize(m,(x1-x0,y1-y0)),(0,0),3)[...,None]/255.;r[y0:y1,x0:x1]=(r[y0:y1,x0:x1]*(1-M)+F2*M).astype('uint8')
shift([[(156.6,7.6),(156.8,4),(157.1,0),(157.5,-8),(157.8,-13)]],1.1,-1.9,.6)
shift([[(157.1,4.6),(159.2,5.7)]],.3,0,-.7)
shift([[(156.9,3),(153,4.7)],[(156.9,5.2),(150.5,6.4)],[(157.3,2.3),(159.9,3.7),(161.6,4)],[(157.4,.3),(160.3,1)],[(157.5,-5),(156.5,-5.4)],[(157.6,-5),(158.1,-4)]],.4,0,.7)
clone(186.5,197.5,-7,-15,13.5);clone(152.4,164.2,-7,-14,33);clone(152.2,157.6,6.7,2.6,7.4,-3.6);clone(144.8,150.2,8.3,3.4,14,-4)
clone(166.5,180,-4.6,-12.5,29.5);clone(179.6,184,-7.5,-13,17)
shift([[(180.1,-5.3),(180.6,-5.4)]],.7,1.5);shift([[(188.2,0),(189.7,-.15)]],.45,0,.7)
clone(214.5,231,-7.8,-13.6,-14);clone(216,231,-13,-18.6,21.5)
shift([[(261,-3.3),(260.6,-18.5)]],1.1,1.7);clone(251.5,260.2,-9.6,-16,-9);clone(267,274,-8.4,-15.5,-6)
clone(340,354,-7,-11.5,-13)
r=r[:,q:-q];cv2.imwrite('c1.png',r)
B=np.array([(60,-6.8),(61.5,-6.8),(64,-9.3),(67,-9.8),(72,-10.8),(75,-11.8),(77.5,-14.5),(80,-17.5),(87,-18),(92,-15),(95,-11.3),(100,-11.3),(108,-11),(112,-10.8),(118,-10.5),(125,-11),(130,-11),(134,-10.5),(139,-8),(143,-7.8),(147,-7.9),(149.5,-9.8),(154,-11.5),(158,-12),(163,-12),(170,-11.5),(178,-11.5),(181,-11.5),(184,-11.8),(187,-12.5),(193,-13),(197,-13.5),(200,-13),(203,-12.8),(205,-14),(207,-16),(210,-17.3),(216,-17.6),(230,-17.8),(235,-19.2),(245,-19.2),(249,-16),(253,-15),(262,-15),(267,-14.3),(275,-13.3),(280,-12.8),(285,-13.8),(290,-13.5),(292,-11.8),(296,-11.8),(299,-13.8),(306,-14.8),(311,-14.8),(315,-13),(320,-12.6),(325,-11.8),(335,-11.2),(338,-10.3),(342,-10.3),(355,-10),(360,-10.8),(365,-11.2),(370,-10.8),(376,-10.8),(380,-12),(384,-15),(395,-16.5),(403,-16),(406,-13.6),(409,-12.3),(413,-10.3),(416.5,-7.8),(420,-6.8)],float)
OW=8192;PP=OW/360;TT,BB=50,-35;OH=int(round((TT-BB)*PP));az=60+np.arange(OW)/PP;al=(TT-np.arange(OH)/PP)[:,None]
b=np.interp(az,B[:,0],B[:,1]);k=np.hanning(61);k/=k.sum();b=np.convolve(np.r_[b[-30:],b,b[:30]],k,'valid')[None]+.3
rng=np.random.default_rng(3)
def noise(s):
    z=rng.normal(size=OW);z=np.convolve(np.r_[z[-120:],z,z[:120]],np.exp(-.5*(np.arange(-120,121)/s)**2),'same')[120:-120];return z/z.std()
b=b+(noise(28)*.3+noise(8)*.18+noise(3)*.08)[None]
mx=((az-60)*P).astype('f4')[None]*np.ones_like(al,dtype='f4');my=(np.clip((T-al)*P,0,H-1)*np.ones((1,OW))).astype('f4')
o=cv2.remap(cv2.GaussianBlur(np.hstack([r,r[:,:8]]),(0,0),.55),mx,my,cv2.INTER_CUBIC).astype('f4');d=np.maximum(b-al,0).astype('f4')
def hb(a,s):   # wide blur, done small
    c=8;t=cv2.resize(a.astype('f4'),(OW//c,max(1,a.shape[0]//c)),interpolation=3);n=min(int(3*s/c)+1,t.shape[1]);t=cv2.GaussianBlur(np.hstack([t[:,-n:],t,t[:,:n]]),(0,0),s/c)[:,n:-n];return cv2.resize(t,(OW,a.shape[0]),interpolation=1)
land=o[int((TT+9)*PP):int((TT+17)*PP)].mean((0,1))
a0,a1=int((66-60)*PP),int((95-60)*PP);p0,p1=int((TT-7)*PP),int((TT+6)*PP);F=o[p0:p1,a0:a1].copy();F=F-cv2.GaussianBlur(F,(0,0),32)
def loop(F,e):
    n=F.shape[1]-e;G=F[:,:n].copy();t=np.linspace(0,1,e)[None,:,None];G[:,:e]=F[:,:e]*np.sqrt(t)+F[:,n:]*np.sqrt(1-t);return G
F=np.clip(F,-34,46);F=loop(F,110);F=loop(F.transpose(1,0,2),70).transpose(1,0,2)
yy,xx=np.mgrid[:OH,:OW];nr=round(OW/F.shape[1]);F=cv2.resize(F,(OW//nr+(1 if OW%nr else 0),F.shape[0]));tl=F[yy%F.shape[0],(xx+97*(yy//F.shape[0]))%F.shape[1]]
rowb=((TT-b[0])*PP).astype(int);tone=np.stack([o[rowb-int(3.2*PP)+i,np.arange(OW)] for i in range(0,int(3*PP),4)]).mean(0)[None];tone=hb(np.repeat(tone,8,0),56)[:1]
w=np.clip(d/16,0,1)[...,None];base=tone*(1-w)+land*w;amp=(1-.35*w)*np.clip(1.15-.9*(tone[...,0:1]/tone.mean(-1,keepdims=True)-.8),.45,1)*np.clip(tone.mean(-1,keepdims=True)/75,.5,1.1);fill=base*.97+tl*amp
u=np.clip(d/.5,0,1)[...,None];o=o*(1-u)+fill*u
w=np.clip((-al-29)/5,0,1);o=o*(1-w[...,None])+land*w[...,None]
# sky above the photos; round the sun its lower half is mirrored upward
lab=np.load('lab.npy');cv=44-np.argmax(lab!=255,0)/P;cv=np.interp(az,60+np.arange(len(cv))/P,cv);n=int(4*PP);cw=np.r_[cv[-2*n:],cv,cv[:2*n]].astype('f4');mn=cv2.erode(cw[None],np.ones((1,2*n+1)))[0];kk=np.hanning(2*n+1);kk/=kk.sum();Ez=np.convolve(mn,kk,'same')[2*n:-2*n]-.4;print('photo sky up to',Ez.min(),Ez.max())
row=lambda h:int((TT-h)*PP);rz=((TT-Ez)*PP).astype(int);top=np.stack([o[rz+i,np.arange(OW)] for i in range(12)]).mean(0)[None];sm=hb(np.repeat(top,8,0),130)[:1];mean=sm.mean((0,1));E=Ez[None];t=np.clip((al-E)/14,0,1)[...,None];up=sm*(1-t)+mean*t
g=o[row(24):row(24)+1].mean((0,1));z=cv2.GaussianBlur(o[row(33):row(24),int((225-60)*PP):int((258-60)*PP)].mean(2),(0,0),20);sy,sx=np.unravel_index(z.argmax(),z.shape);sa=225+sx/PP;sh=33-sy/PP;print('sun',sa,sh)
mi=o[np.clip(row(sh)*2-np.arange(OH),0,OH-1)];rr=np.hypot((az[None]-sa)*np.cos(np.radians(30)),al-sh);ws=np.clip((17-rr)/12,0,1);ws=(ws*ws*(3-2*ws))[...,None];up=up*(1-ws)+mi*ws
w=np.clip((al-(E-2.2))/2.2,0,1);w=(w*w*(3-2*w))[...,None];o=o*(1-w)+up*w
o=np.clip(o,0,255).astype('uint8');cv2.imwrite('real.png',o);cv2.imwrite('real-view-4096.jpg',cv2.resize(o,(4096,OH//2),interpolation=3),[1,86]);cv2.imwrite('real-view.jpg',o,[1,84]);print(o.shape)
c=cv2.resize(o,(4096,OH//2),interpolation=3);cv2.imwrite('f1.jpg',np.vstack([c[:,:2048],c[:,2048:]]))
