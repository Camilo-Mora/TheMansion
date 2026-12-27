import cv2,numpy as np
P=29.2;r=cv2.imread('raw.png');a,b=int((44-30.4)*P),int((44+21.3)*P);r=r[a:b];H,W=r.shape[:2];pad=600
r=np.hstack([r[:,-pad:],r,r[:,:pad]]);s=4;I=cv2.resize(r,None,fx=1/s,fy=1/s,interpolation=3).astype('f4')/255;h,w=I.shape[:2]
alt=30.4-np.arange(h)*s/P
# haze colour: the air just above the horizon in each direction, smoothed sideways
band=I[(alt>1.0)&(alt<4)];air=np.median(band,0)[None];air=cv2.GaussianBlur(np.repeat(air,3,0),(0,0),60)[1:2]
azz=(np.arange(w)*s-pad)/P%360+60;okk=(azz>185)&(azz<335);o_=np.argsort(azz[okk]);air=np.stack([np.interp(azz,np.r_[azz[okk][o_],420+60+0*azz[:0]],air[0][okk][o_][:,c]) for c in range(3)],-1)[None];air=cv2.GaussianBlur(np.repeat(air.astype('f4'),3,0),(0,0),30)[1:2];ES=np.interp(azz,[60,150,185,335,365,420],[.35,.45,1,1,.35,.35]).astype('f4')
air=np.broadcast_to(np.minimum(air,.95),I.shape).astype('f4')
# transmission from the dark channel, edges kept with a guided filter
dc=cv2.erode((I/air).min(2),np.ones((9,9)));t=1-.88*dc
def gf(g,p,R,e):
    f=lambda z:cv2.blur(z,(R,R));mg,mp=f(g),f(p);A=(f(g*p)-mg*mp)/(f(g*g)-mg*mg+e);B=mp-A*mg;return f(A)*g+f(B)
g=I.mean(2);t=gf(g,t.astype('f4'),41,4e-4);np.save('t.npy',t)
# sky / land split: sky is above the skyline
hsv=cv2.cvtColor(I,cv2.COLOR_BGR2HSV);gy=np.abs(np.gradient(cv2.GaussianBlur(g,(0,0),1.5),axis=0))
def run(st,tmin,sky):
    T=np.clip(t,tmin,1);T=1-(1-T)*st*ES[None]
    u=SKY;T=(T*(1-u)+u).astype('f4');TT=cv2.resize(T,(r.shape[1],r.shape[0]),interpolation=1)[...,None];A=cv2.resize(np.ascontiguousarray(air),(r.shape[1],r.shape[0]),interpolation=1);J=(r.astype('f4')/255-A)/TT+A
    ub=cv2.resize(u.astype('f4'),(r.shape[1],r.shape[0]))[...,None];hz=(1-TT)*(1-ub)
    J=np.clip(J,0,1)**(1/(1+.8*hz));J*=1+hz*WL*np.array([-.13,.0,.09],'f4')
    J=J*(1+(cv2.resize(fac,(r.shape[1],r.shape[0]),interpolation=1)-1)*ub*band_w)
    return (np.clip(J,0,1)*255).astype('uint8')[:,pad:-pad]
# pale band in the sky: tint it toward the clearer sky higher up in the same direction
az=60+(np.arange(w)*s-pad)/P;azw=np.interp(az,[150,178,345,375],[0,1,1,0]).astype('f4')
low=cv2.GaussianBlur(np.where((alt>1.5)[:,None,None],I,np.nan_to_num(I[np.argmin(abs(alt-1.6))])[None]),(0,0),22)
k=np.argmin(abs(alt-15));ref=cv2.GaussianBlur(np.repeat(np.median(I[k-12:k+12],0)[None],3,0),(0,0),50)[1]
p=np.clip(1-alt/15,0,1)[:,None,None]**1.1;tgt=ref[None]*(1-p)+(ref[None]*.72+low*.28)*p
fac=(np.clip(tgt/np.maximum(low,.05),.6,1.05)).astype('f4');fac=1+(fac-1)*np.clip((15-alt)/6,0,1)[:,None,None].astype('f4')*azw[None,:,None];fac=fac.astype('f4')
band_w=1.
# skyline read off the picture (row, x, y at 12.9 px per degree), then fitted to the real edge
k=12.9;L=[(0,262),(110,243),(165,238),(230,230),(330,233),(370,236),(500,236),(690,234),(810,253),(870,247),(990,258),(1100,270),(1210,287),(1320,312),(1420,350),(1480,368),(1548,382)]
L=[(60+x/k,30.4-y/k) for x,y in L]+[(185,.8),(330,.7),(343,.3)]+[(300+x/k,30.4-(y-1333)/k) for x,y in [(690,1727),(740,1725),(830,1692),(960,1676),(1060,1690),(1170,1670),(1250,1632),(1330,1605),(1420,1592),(1548,1598)]]
L=np.array(L);sl=np.interp((az-60)%360+60,L[:,0],L[:,1]);D=alt[:,None]-sl[None]
far=np.interp((az-60)%360+60,[172,186,338,348],[0,1,1,0])   # over the hazy plain: a soft edge, no real line
dark=np.clip((I[...,0]-.47)/.08,0,1);hard=np.where(D>1.3,1,np.where(D<-1.3,0,dark));hard=gf(g,hard.astype('f4'),7,1e-4)
soft=np.clip((D+.6)/1.9,0,1);SKY=np.clip(hard*(1-far)+soft*far,0,1).astype('f4');cv2.imwrite('sky.jpg',SKY[:,pad//s:-(pad//s)]*255)
WL=cv2.resize(np.clip((.4-alt)/2.6,0,1)[:,None].astype('f4'),(1,r.shape[0]))[...,None]
for n,p in dict(m=(.88,.31,.0,.6),s=(.88,.31,.0,.85)).items():
    band_w=p[3];cv2.imwrite(f'd_{n}.png',run(*p[:3]))
o=r[:,pad:-pad];x0,x1=int(125*P),int(265*P);y0,y1=int(20*P),int(48*P);c=[cv2.resize(i[y0:y1,x0:x1],None,fx=.47,fy=.47,interpolation=3) for i in(o,cv2.imread('d_m.png'),cv2.imread('d_s.png'))];cv2.imwrite('cmp.jpg',np.vstack(c))
