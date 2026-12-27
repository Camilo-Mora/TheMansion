import cv2,numpy as np,pickle
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
exec(open('m.py').read().split("for f in (580")[0])
f0=640;P=[]
for (i,j),(A,B) in M.items():
    if len(A)<15: continue
    a,b=rays(A,f0),rays(B,f0);best=(0,)
    for _ in range(500):
        k=rng.choice(len(a),2,replace=False);R=fit(a[k],b[k]);ok=np.degrees(np.arccos(np.clip((a@R.T*b).sum(1),-1,1)))<1.2
        if ok.sum()>best[0]:best=(ok.sum(),ok)
    if best[0]>=14:
        ok=best[1];P.append((i,j,A[ok],B[ok]));print(i+1,j+1,len(A),best[0],'y',A[ok][:,1].min().round(),A[ok][:,1].max().round())
# sun centre
def sun(i):
    g=cv2.GaussianBlur(cv2.imread(f'p/{i}.png',0),(31,31),0);y,x=np.unravel_index(g[:450].argmax(),g[:450].shape);return x,y,g.max()
print('sun',[sun(i) for i in range(1,8)])
s2,s3=sun(2),sun(3);P.append((1,2,np.array([s2[:2]]*4,float),np.array([s3[:2]]*4,float)))
A34=np.array([(296,464),(364,473),(528,462)],float);B34=np.array([(802,533),(846,539),(976,533)],float);P.append((2,3,np.repeat(A34,3,0),np.repeat(B34,3,0)))
yaw=[358,285,227,195,136,90,55]
def ray(p,f,k):
    q=(p-[800,450])/f;r2=(q**2).sum(1,keepdims=True);q=q*(1+k*r2);r=np.c_[q,np.ones(len(q))];return r/np.linalg.norm(r,axis=1)[:,None]
x0=np.r_[np.ravel([[np.radians(y),0,0] for y in yaw]),1.,0]
def RR(x):return [Ro.from_euler('yxz',x[3*i:3*i+3]) for i in range(7)]   # camera->world, x right y down z forward; yaw about y
def res(x):
    R=RR(x);f=640*x[-2];o=[]
    for i,j,A,B in P:
        w=1/np.sqrt(len(A))*4;o.append(np.ravel(R[i].apply(ray(A,f,x[-1]))-R[j].apply(ray(B,f,x[-1])))*w*57.3)
    p=x[:21].reshape(7,3);return np.r_[np.concatenate(o),(p[:,1]*57.3)*.02,(p[:,2]*57.3)*.05,x[-1]*10]
s=least_squares(res,x0,loss='soft_l1',f_scale=.5);x=s.x
print('f',640*x[-2],'k',x[-1]);print(np.degrees(x[:21].reshape(7,3)).round(1))
R=RR(x)
for i,j,A,B in P:
    e=np.degrees(np.linalg.norm(R[i].apply(ray(A,640*x[-2],x[-1]))-R[j].apply(ray(B,640*x[-2],x[-1])),axis=1));print(i+1,j+1,len(A),'median err deg',np.median(e).round(2),np.percentile(e,90).round(2))
d=R[2].apply(ray(np.array([s3[:2]],float),640*x[-2],x[-1]))[0];print('sun az',np.degrees(np.arctan2(d[0],d[2]))%360,'alt',np.degrees(np.arcsin(-d[1])))
pickle.dump(x,open('x.pkl','wb'))
