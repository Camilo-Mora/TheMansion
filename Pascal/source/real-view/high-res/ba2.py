import cv2,numpy as np,pickle
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
cv2.setNumThreads(4)
S=4032/1600.;x=pickle.load(open('/tmp/w/x.pkl','rb')).copy();x[6:9]=np.radians([218.5,0,0]);rng=np.random.default_rng(1)
I=[cv2.imread(f'p/{i}.png',0) for i in range(1,8)];cl=cv2.createCLAHE(3,(12,8))
def RR(x):return [Ro.from_euler('yxz',x[3*i:3*i+3]) for i in range(7)]
def ray(p,f,k):
    q=(p-[2016,1134])/f;r2=(q**2).sum(1,keepdims=True);q=q*(1+k*r2);r=np.c_[q,np.ones(len(q))];return r/np.linalg.norm(r,axis=1)[:,None]
def warp(i,x,a0,a1,P=20,T=26,B=-16):
    az=np.radians(np.arange(a0,a1,1/P));al=np.radians(np.arange(T,B,-1/P));A,L=np.meshgrid(az,al);D=np.stack([np.sin(A)*np.cos(L),-np.sin(L),np.cos(A)*np.cos(L)],-1).reshape(-1,3)
    f=640*S*x[-2];d=RR(x)[i].inv().apply(D);z=np.where(d[:,2]>.1,d[:,2],1);q=d[:,:2]/z[:,None];u=q.copy()
    for _ in range(6):u=q/(1+x[-1]*(u**2).sum(1,keepdims=True))
    p=(u*f+[2016,1134]).astype('f4');p[d[:,2]<=.1]=-99;p=p.reshape(A.shape+(2,));im=cv2.remap(I[i],p[...,0],p[...,1],1);m=((p[...,0]>8)&(p[...,0]<4024)&(p[...,1]>8)&(p[...,1]<2260)).astype('uint8')*255
    return cl.apply(im),m,p
sf=cv2.SIFT_create(12000,contrastThreshold=.012)
PR=[(0,1),(0,6),(0,5),(1,2),(2,3),(3,4),(4,5),(5,6)]
def match(x,lim):
    P=[];Y=np.degrees(x[:21:3])
    for i,j in PR:
        d=(Y[j]-Y[i]+180)%360-180;c=Y[i]+d/2;w=50-abs(d)/2+4;im=[warp(k,x,c-w,c+w) for k in(i,j)]
        (ka,da),(kb,db)=[sf.detectAndCompute(a,m) for a,m,_ in im];pa=np.float32([k.pt for k in ka]);pb=np.float32([k.pt for k in kb])
        # only neighbours in direction count as candidates
        D=da@db.T;na=(da**2).sum(1)[:,None];nb=(db**2).sum(1)[None];D=na+nb-2*D;D[(np.abs(pa[:,None,0]-pb[None,:,0])>lim*20)|(np.abs(pa[:,None,1]-pb[None,:,1])>lim*20)]=1e12
        o=np.argpartition(D,1,axis=1)[:,:2];v=np.take_along_axis(D,o,1);s=v.argsort(1);b=np.take_along_axis(o,s,1)[:,0];v=np.sort(v,1);good=(v[:,0]<.64*v[:,1])&(v[:,0]<9e4)&(D.argmin(0)[b]==np.arange(len(pa)))
        g=lambda p,q:p[q[:,1].astype(int),q[:,0].astype(int)].astype(float)
        A,B=g(im[0][2],pa[good]),g(im[1][2],pb[b[good]]);
        if len(A)<6:print(i+1,j+1,'few',len(A));continue
        f=640*S*x[-2];a,bb=ray(A,f,x[-1]),ray(B,f,x[-1]);best=(0,None)
        for _ in range(800):
            k=rng.choice(len(a),2,replace=False);R,_e=Ro.align_vectors(bb[k],a[k]);e=np.degrees(np.linalg.norm(R.apply(a)-bb,axis=1));ok=e<.45
            if ok.sum()>best[0]:best=(ok.sum(),ok)
        ok=best[1];P.append((i,j,A[ok],B[ok]));print(i+1,j+1,'found',len(A),'kept',best[0],'spread x',np.ptp(A[ok][:,0]).round())
    return P
def solve(P,x0):
    def res(x):
        R=RR(x);f=640*S*x[-2];o=[]
        for i,j,A,B in P:o.append(np.ravel(R[i].apply(ray(A,f,x[-1]))-R[j].apply(ray(B,f,x[-1])))*57.3*min(1,(60/len(A))**.5))
        p=x[:21].reshape(7,3);return np.r_[np.concatenate(o),p[:,1]*57.3*.01,p[:,2]*57.3*.02,(x[-1]-.03)*20,(np.degrees(x[3])-283.9)*.05]
    s=least_squares(res,x0,loss='soft_l1',f_scale=.2);x=s.x;R=RR(x);f=640*S*x[-2];print('f',f,'k',x[-1]);print(np.degrees(x[:21].reshape(7,3)).round(1))
    for i,j,A,B in P:
        e=np.degrees(np.linalg.norm(R[i].apply(ray(A,f,x[-1]))-R[j].apply(ray(B,f,x[-1])),axis=1));print(i+1,j+1,len(A),'err',np.median(e).round(2),np.percentile(e,90).round(2))
    for i,p in((1,(530,126)),(2,(2780,62))):
        d=R[i].apply(ray(np.array([p],float),f,x[-1]))[0];print('sun photo',i+1,np.degrees(np.arctan2(d[0],d[2]))%360,np.degrees(np.arcsin(-d[1])))
    return x
for lim in(7,2.5):x=solve(match(x,lim),x)
pickle.dump(x,open('x.pkl','wb'))
