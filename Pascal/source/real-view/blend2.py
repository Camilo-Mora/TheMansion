import cv2,numpy as np,pickle
from warp import PPD,AZ0,W,H,TOP,BOT
O=pickle.load(open('w.pkl','rb'))
X=lambda a:int(((a-AZ0)%360)*PPD)
Y=lambda a:int((TOP-a)*PPD)
# photo index, allowed azimuth zone
Z=[(6,60,98),(5,90,122),(4,108,182),(3,160,207),(2,196,268),(1,250,328),(0,312,376.6),(6,374.8,419.9)]
ims,ms=[],[]
for i,a,b in Z:
    im,m,mx,my=O[i];m=m.copy();q=np.zeros_like(m);q[:,X(a):(X(b) if b<419 else W)]=255;m&=q
    m=cv2.erode(m,np.ones((5,5)),borderValue=255)
    if i==3: # near bushes of the south photo (its own pixels)
        for P in ([(0,-50),(760,-50),(740,60),(610,260),(520,350),(400,440),(330,520),(330,560),(250,900),(0,900)],[(1600,-50),(1440,-50),(1190,230),(1010,300),(1005,560),(1190,640),(1190,900),(1600,900)]):
            g=np.zeros((1000,1700),'uint8');cv2.fillPoly(g,[np.array(P)+[50,50]],255);h=cv2.remap(g,mx+50,my+50,0);m[h>0]=0
    if i==4: # agave leaves
        g=np.zeros((1000,1700),'uint8');cv2.fillPoly(g,[np.array([(1500,340),(1600,340),(1600,900),(1330,900),(1200,650)])+[50,50]],255);m[cv2.remap(g,mx+50,my+50,0)>0]=0
    if a>370: # nearer hills sit about 1.3 degrees further right in this photo: slide it back at the join
        ax=AZ0+np.arange(W)/PPD;sh=np.where(ax>372,1.35*np.clip(1-(ax-375.5)/18,0,1),0)*PPD;mm=np.tile((np.arange(W)+sh).astype('f4'),(H,1));im=cv2.remap(im,mm,np.tile(np.arange(H,dtype='f4')[:,None],(1,W)),1)
    ims.append(im.astype('f4'));ms.append(m)
n=len(Z)
# exposure: one gain per photo and colour, from the overlaps (whole photos, not only the zones)
G=np.zeros((7,3))
for c in range(3):
    A=[];b=[]
    for i in range(7):
        for j in range(i+1,7):
            o=(O[i][1]>0)&(O[j][1]>0);o[Y(-4):]=False
            if o.sum()<20000: continue
            r=np.zeros(7);r[i]=1;r[j]=-1;A.append(r);b.append(np.median(np.log(O[j][0][o][:,c]+8.))-np.median(np.log(O[i][0][o][:,c]+8.)))
    A+=list(np.eye(7)*.5);b+=[0]*7;G[:,c]=np.linalg.lstsq(np.array(A),np.array(b),rcond=None)[0]
G=np.clip(np.exp(G*.35),.88,1.14);print(G.round(2))
ims=[np.clip(im*G[Z[k][0]],0,255) for k,im in enumerate(ims)]
s=.5;w,h=int(W*s),int(H*s)
sm=[cv2.resize(m,(w,h),interpolation=0)>0 for m in ms];si=[cv2.GaussianBlur(cv2.resize(i,(w,h),interpolation=cv2.INTER_AREA),(0,0),1.2) for i in ims]
gr=[np.gradient(i.mean(2),axis=1)*4 for i in si];cuts=[]
for k in range(n-1):
    a0=max(int(X(Z[k+1][1])*s),0);b0=int(X(Z[k][2])*s);l,r_=sm[k][:,a0:b0],sm[k+1][:,a0:b0]
    d=np.abs(si[k]-si[k+1])[:,a0:b0].mean(2)+.5*np.abs(gr[k]-gr[k+1])[:,a0:b0];d[~(l&r_)]=60
    bad=np.cumsum(~l,1)*3.+np.cumsum((~r_)[:,::-1],1)[:,::-1]*3.
    both=~l&~r_;bad-=np.cumsum(both,1)*3.+0;C=d+bad;K=4
    T=C.copy();bk=np.zeros(C.shape,int)
    for y in range(1,h):
        pad=np.pad(T[y-1],K,constant_values=1e9);opt=np.stack([pad[K+t:K+t+C.shape[1]]+abs(t)*1.5 for t in range(-K,K+1)]);j=opt.argmin(0);T[y]+=opt.min(0);bk[y]=j-K
    c=np.zeros(h,int);c[-1]=T[-1].argmin()
    for y in range(h-1,0,-1):c[y-1]=c[y]+bk[y,c[y]]
    cuts.append(c+a0)
xx=np.arange(w)[None];lb=np.zeros((h,w),int)
for c in cuts:lb+=(xx>=c[:,None])
lab=cv2.resize(lb.astype('uint8'),(W,H),interpolation=0)
for k in range(n):lab[(lab==k)&(ms[k]==0)]=255
hole=lab==255
for k in range(n):lab[hole&(ms[k]>0)&(lab==255)]=k
# spread every brightness step at a join over a wide band (smooth correction per photo)
import scipy.sparse as sp
from scipy.sparse.linalg import splu
q=6;hh,ww=H//q,W//q;LL=lab[q//2::q,q//2::q][:hh,:ww].copy();lo=[cv2.GaussianBlur(i,(0,0),q*1.5)[q//2::q,q//2::q][:hh,:ww] for i in ims]
idx=np.arange(hh*ww).reshape(hh,ww);ST=np.stack(lo);val=LL<n;Lz=np.where(val,LL,0);yy,xq=np.mgrid[:hh,:ww]
def edges(dy,dx):
    a=(yy[:hh-dy],xq[:hh-dy]);
    if dx:p=(yy,xq);r=(yy,(xq+1)%ww)
    else:p=(yy[:-1],xq[:-1]);r=(yy[1:],xq[1:])
    ka,kb=Lz[p],Lz[r];ok=val[p]&val[r];wrap=(xq==ww-1) if dx else np.zeros_like(ok)
    fa,fb=ST[ka,p[0],p[1]],ST[kb,r[0],r[1]];v=np.zeros(fa.shape)
    dif=(ka!=kb)
    want=.5*((ST[ka,r[0],r[1]]-fa)+(fb-ST[kb,p[0],p[1]]))
    v[dif]=(want-(fb-fa))[dif]
    if dx: v[:,-1]=-(fb-fa)[:,-1]
    ia,ib=idx[p][ok],idx[r][ok];return ia,ib,v[ok]
E=[edges(0,1),edges(1,0)];ia=np.concatenate([e[0] for e in E]);ib=np.concatenate([e[1] for e in E]);v=np.concatenate([e[2] for e in E]);m_=len(ia)
Gm=sp.csr_matrix((np.r_[np.ones(m_),-np.ones(m_)],(np.r_[np.arange(m_)]*1 if 0 else np.r_[np.arange(m_),np.arange(m_)],np.r_[ib,ia])),shape=(m_,hh*ww))
S_=splu((Gm.T@Gm+sp.identity(hh*ww)*2e-4).tocsc());U=np.stack([S_.solve(Gm.T@v[:,c]) for c in range(3)],-1).reshape(hh,ww,3).astype('f4')
for k in range(n):
    M_=(LL==k).astype('f4');num=np.zeros_like(U);den=np.zeros((hh,ww),'f4');wt=1.
    for sg in(1.2,4,15,50):
        num+=wt*cv2.GaussianBlur(U*M_[...,None],(0,0),sg);den+=wt*cv2.GaussianBlur(M_,(0,0),sg);wt*=1e-3
    ims[k]=np.clip(ims[k]+cv2.resize(num/np.maximum(den,1e-20)[...,None],(W,H),interpolation=1),0,255)
B=cv2.detail_MultiBandBlender();B.setNumBands(4);B.prepare((0,0,W,H))
for k in range(n):B.feed(ims[k].astype('int16'),((lab==k)*255).astype('uint8'),(0,0))
r,rm=B.blend(None,None);r=np.clip(r,0,255).astype('uint8');miss=(lab==255)
print('gaps %',miss.mean()*100)
# close gaps: sky upward, ground downward
for x in range(W):
    v=np.where(~miss[:,x])[0]
    if len(v):
        a,b=v[0],v[-1];r[:a+3,x]=r[a+3:a+12,x].mean(0);r[b-2:,x]=r[b-3,x]
top=miss.copy();top[H//2:]=0;t=cv2.GaussianBlur(np.hstack([r[:,-200:],r,r[:,:200]]),(0,0),25)[:,200:-200];al=cv2.GaussianBlur(cv2.dilate(top.astype('f4'),np.ones((9,9))),(0,0),5)[...,None];r=(r*(1-al)+t*al).astype('uint8')
cv2.imwrite('pano_raw2.png',r);np.save('lab.npy',lab)
c=r[Y(33):Y(-24)];cv2.imwrite('pano2.jpg',c,[1,93]);print(c.shape)
h=c.shape[1]//2;cv2.imwrite('v1.jpg',c[:,:h]);cv2.imwrite('v2.jpg',c[:,h:])
col=cv2.applyColorMap((lab*28).astype('uint8'),2);cv2.imwrite('v0.jpg',cv2.resize(np.vstack([c,cv2.addWeighted(c,.6,col[Y(33):Y(-24)],.4,0)]),None,fx=.48,fy=.48,interpolation=3))
