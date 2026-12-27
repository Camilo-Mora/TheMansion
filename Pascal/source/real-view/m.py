import cv2,numpy as np
I=[cv2.imread(f'p/{i}.png',0) for i in range(1,8)];cl=cv2.createCLAHE(4,(12,8));s=cv2.SIFT_create(12000,contrastThreshold=.01);F=[s.detectAndCompute(cl.apply(i),None) for i in I]
def rays(p,f):
    r=np.c_[(p-[800,450])/f,np.ones(len(p))];return r/np.linalg.norm(r,axis=1)[:,None]
def fit(a,b):
    u,_,v=np.linalg.svd(b.T@a);d=np.sign(np.linalg.det(u@v));return u@np.diag([1,1,d])@v
rng=np.random.default_rng(1)
M={}
for i in range(7):
  for j in range(i+1,7):
    q=cv2.BFMatcher().knnMatch(F[i][1],F[j][1],k=2);g=[m for m,n in q if m.distance<.75*n.distance]
    M[i,j]=(np.array([F[i][0][m.queryIdx].pt for m in g]).reshape(-1,2),np.array([F[j][0][m.trainIdx].pt for m in g]).reshape(-1,2))
for f in (580,640,700,800,1000):
  print('f',f,'HFOV',round(2*np.degrees(np.arctan(800/f))))
  for (i,j),(A,B) in M.items():
    if len(A)<4: continue
    a,b=rays(A,f),rays(B,f);best=None
    for _ in range(1500):
      k=rng.choice(len(a),2,replace=False);R=fit(a[k],b[k]);e=np.degrees(np.arccos(np.clip((a@R.T*b).sum(1),-1,1)));n=(e<.7).sum()
      if best is None or n>best[0]:best=(n,R)
    if best[0]>=8:
      R=best[1];z=R.T@np.array([0,0,1]);print('  ',i+1,j+1,'matches',len(a),'agree',best[0],'yaw',round(np.degrees(np.arctan2(z[0],z[2])),1))
