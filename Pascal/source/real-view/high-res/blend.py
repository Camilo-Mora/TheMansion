import cv2,numpy as np,sys,time
import scipy.sparse as sp
from scipy.sparse.linalg import splu
from warp import load,maps,AZ0,TOP,BOT,S
t0=time.time();P=29.2;q=4;R,f,kk=load('x2.pkl');W=int(360*P)//16*16;H=int((TOP-BOT)*P)//16*16
X=lambda a:int((a-AZ0)*P);Y=lambda a:int((TOP-a)*P)
Z=[(6,60,100),(5,90,120),(4,106,182),(3,160,200),(2,184,258),(1,243,326),(0,308,380),(6,366,420.5)]
MP={3:[[(0,-50),(760,-50),(740,60),(610,260),(520,350),(400,440),(330,520),(330,560),(250,900),(0,900)],[(1600,-50),(1440,-50),(1190,230),(1010,300),(1005,560),(1190,640),(1190,900),(1600,900)]],4:[[(1500,340),(1600,340),(1600,900),(1330,900),(1200,650)]]}
O={}
for i,(mx,my,m) in enumerate(maps(R,f,kk,P)):
    mx,my,m=mx[:H,:W],my[:H,:W],m[:H,:W]
    im=cv2.remap(cv2.imread(f'p/{i+1}.png'),mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);b=m.copy()
    for pl in MP.get(i,[]):
        g=np.zeros((1000,1700),'uint8');cv2.fillPoly(g,[np.array(pl)+[50,50]],255);b[cv2.remap(g,mx/2.52+50,my/2.52+50,0)>0]=0
    O[i]=(im,m,b)
n=len(Z);h,w=H//q,W//q;lo={i:(cv2.resize(o[0],(w,h),interpolation=3),o[1][q//2::q,q//2::q]>0,o[2][q//2::q,q//2::q]>0) for i,o in O.items()}
G=np.zeros((7,3))
for c in range(3):
    A=[];b=[]
    for i in range(7):
        for j in range(i+1,7):
            o=lo[i][1]&lo[j][1];o[Y(-4)//q:]=False
            if o.sum()<2000:continue
            r=np.zeros(7);r[i]=1;r[j]=-1;A.append(r);b.append(np.median(np.log(lo[j][0][o][:,c]+8.))-np.median(np.log(lo[i][0][o][:,c]+8.)))
    A+=list(np.eye(7)*.5);b+=[0]*7;G[:,c]=np.linalg.lstsq(np.array(A),np.array(b),rcond=None)[0]
G=np.clip(np.exp(G*.35),.88,1.14);print(G.round(2))
si=[];sm=[]
for i,a,b in Z:
    m=lo[i][2].copy();e=np.zeros_like(m);e[:,X(a)//q:(X(b)//q if b<420 else w)]=True;sm.append(m&e);si.append(np.clip(lo[i][0]*G[i],0,255).astype('f4'))
gr=[np.gradient(cv2.GaussianBlur(i,(0,0),1.2).mean(2),axis=1)*4 for i in si];lb=np.zeros((h,w),int);xx=np.arange(w)[None]
for k in range(n-1):
    a0,b0=X(Z[k+1][1])//q,X(Z[k][2])//q;l,r_=sm[k][:,a0:b0],sm[k+1][:,a0:b0]
    d=np.abs(si[k]-si[k+1])[:,a0:b0].mean(2)+.5*np.abs(gr[k]-gr[k+1])[:,a0:b0];d[~(l&r_)]=60
    bad=np.cumsum(~l,1)*3.+np.cumsum((~r_)[:,::-1],1)[:,::-1]*3.-np.cumsum(~l&~r_,1)*3.;C=d+bad;K=4;T=C.copy();bk=np.zeros(C.shape,int)
    for y in range(1,h):
        pad=np.pad(T[y-1],K,constant_values=1e9);opt=np.stack([pad[K+t:K+t+C.shape[1]]+abs(t)*1.5 for t in range(-K,K+1)]);j=opt.argmin(0);T[y]+=opt.min(0);bk[y]=j-K
    c=np.zeros(h,int);c[-1]=T[-1].argmin()
    for y in range(h-1,0,-1):c[y-1]=c[y]+bk[y,c[y]]
    lb+=(xx>=(c+a0)[:,None]);print('join',k,'azimuth at horizon',(c[Y(0)//q]+a0)*q/P+60)
LL=lb.copy()
for k in range(n):LL[(LL==k)&~sm[k]]=255
ho=LL==255
for k in range(n):LL[ho&sm[k]&(LL==255)]=k
np.save('LL.npy',LL)
# seam levelling on a coarse grid
s=4;hh,ww=h//s,w//s;L=LL[s//2::s,s//2::s][:hh,:ww];ST=np.stack([cv2.GaussianBlur(i,(0,0),5)[s//2::s,s//2::s][:hh,:ww] for i in si]);val=L<n;Lz=np.where(val,L,0);yy,xq=np.mgrid[:hh,:ww];idx=np.arange(hh*ww).reshape(hh,ww)
def edges(dx):
    p,r=((yy,xq),(yy,(xq+1)%ww)) if dx else ((yy[:-1],xq[:-1]),(yy[1:],xq[1:]));ka,kb=Lz[p],Lz[r];ok=val[p]&val[r];fa,fb=ST[ka,p[0],p[1]],ST[kb,r[0],r[1]];v=np.zeros(fa.shape);D=ka!=kb
    v[D]=(.5*((ST[ka,r[0],r[1]]-fa)+(fb-ST[kb,p[0],p[1]]))-(fb-fa))[D]
    if dx:v[:,-1]=-(fb-fa)[:,-1]
    return idx[p][ok],idx[r][ok],v[ok]
E=[edges(1),edges(0)];ia,ib,v=[np.concatenate([e[c] for e in E]) for c in range(3)];M=len(ia);Gm=sp.csr_matrix((np.r_[np.ones(M),-np.ones(M)],(np.r_[np.arange(M),np.arange(M)],np.r_[ib,ia])),shape=(M,hh*ww))
sv=splu((Gm.T@Gm+sp.identity(hh*ww)*2e-4).tocsc());U=np.stack([sv.solve(Gm.T@v[:,c]) for c in range(3)],-1).reshape(hh,ww,3).astype('f4')
B=cv2.detail_MultiBandBlender();B.setNumBands(5);B.prepare((0,0,W,H));lab=cv2.resize(LL.astype('uint8'),(W,H),interpolation=0)
for k in range(n):
    i=Z[k][0];m=(L==k).astype('f4');nu=np.zeros_like(U);de=np.zeros((hh,ww),'f4');wt=1.
    for sg in(1.2,4,15,50):nu+=wt*cv2.GaussianBlur(U*m[...,None],(0,0),sg);de+=wt*cv2.GaussianBlur(m,(0,0),sg);wt*=1e-3
    c=nu/np.maximum(de,1e-20)[...,None];xs=np.where((lab==k).any(0))[0];x0=max(0,xs[0]-128)//32*32;x1=min(W,(xs[-1]+160)//32*32)
    cc=cv2.resize(c,(W,H),interpolation=1)[:,x0:x1];im=np.clip(O[i][0][:,x0:x1]*G[i].astype('f4')+cc,0,255).astype('int16');B.feed(im,((lab[:,x0:x1]==k)*255).astype('uint8'),(int(x0),0))
r,_=B.blend(None,None);r=np.clip(r,0,255).astype('uint8');miss=lab==255
yt=np.argmax(~miss,0);yb=H-1-np.argmax(~miss[::-1],0);print('top alt covered',TOP-yt.max()/P,'bottom',TOP-yb.min()/P,'%.0fs'%(time.time()-t0))
cv2.imwrite('raw.png',r,[1,1]);np.save('yt.npy',np.c_[yt,yb]);np.save('lab.npy',lab)
c=np.where(miss[...,None],0,r).astype('uint8');cv2.imwrite('v.jpg',cv2.resize(np.vstack([c[:,:W//2],c[:,W//2:]]),None,fx=.38,fy=.38,interpolation=3))
col=cv2.applyColorMap((lab*28).astype('uint8'),2)
