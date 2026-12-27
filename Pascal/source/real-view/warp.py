import cv2,numpy as np,pickle
from scipy.spatial.transform import Rotation as Ro
x=pickle.load(open('x.pkl','rb'));f=665.63 if 0 else 640*x[-2];k=x[-1];R=[Ro.from_euler('yxz',x[3*i:3*i+3]) for i in range(7)]
PPD=11.5;AZ0=60;W=int(360*PPD);TOP,BOT=44,-30;H=int((TOP-BOT)*PPD)
az=np.radians(AZ0+np.arange(W)/PPD);al=np.radians(TOP-np.arange(H)/PPD);A,L=np.meshgrid(az,al)
D=np.stack([np.sin(A)*np.cos(L),-np.sin(L),np.cos(A)*np.cos(L)],-1).reshape(-1,3)
out=[]
for i in range(7):
    d=R[i].inv().apply(D);z=d[:,2];ok=z>.15;q=d[:,:2]/np.where(ok,z,1)[:,None]
    u=q.copy()
    for _ in range(6):u=q/(1+k*(u**2).sum(1,keepdims=True))
    px=(u*f+[800,450]).astype('f4');px[~ok]=-99
    mx,my=px[:,0].reshape(H,W),px[:,1].reshape(H,W)
    im=cv2.remap(cv2.imread(f'p/{i+1}.png'),mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);m=((mx>3)&(mx<1596)&(my>3)&(my<896)).astype('uint8')*255
    out.append((im,m,mx,my))
pickle.dump(out,open('w.pkl','wb'))
if __name__=='__main__':
    s=np.zeros((H*4//2+0,W//2*1,3),'uint8')
    rows=[]
    for g in [(0,2,4),(1,3,5),(6,)]:
        c=np.zeros((H,W,3),'uint8')
        for i in g:c[out[i][1]>0]=out[i][0][out[i][1]>0]
        for a in range(60,420,15):
            X=int((a-60)*PPD);cv2.line(c,(X,0),(X,20),(255,255,255),3);cv2.putText(c,str(a%360),(X+4,40),0,1.1,(255,255,255),3)
        Y=int(TOP*PPD);cv2.line(c,(0,Y),(W,Y),(0,255,255),1);rows.append(c)
    v=np.vstack(rows);cv2.imwrite('rows.jpg',cv2.resize(v,None,fx=.48,fy=.48,interpolation=cv2.INTER_AREA))
