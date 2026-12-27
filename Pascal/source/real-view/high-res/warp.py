import cv2,numpy as np,pickle,sys
from scipy.spatial.transform import Rotation as Ro
S=4032/1600.;AZ0=60;TOP,BOT=44,-30
def load(fn='x.pkl'):
    x=pickle.load(open(fn,'rb'));return [Ro.from_euler('yxz',x[3*i:3*i+3]) for i in range(7)],640*S*x[-2],x[-1]
def maps(R,f,k,P):
    W=int(360*P);H=int((TOP-BOT)*P);az=np.radians(AZ0+np.arange(W)/P).astype('f4');al=np.radians(TOP-np.arange(H)/P).astype('f4');sa,ca=np.sin(az),np.cos(az);sl,cl=np.sin(al)[:,None],np.cos(al)[:,None]
    for r in R:
        M=r.inv().as_matrix().astype('f4');X=[M[c,0]*sa*cl-M[c,1]*sl+M[c,2]*ca*cl for c in range(3)];ok=X[2]>.12;z=np.where(ok,X[2],1);u0,v0=X[0]/z,X[1]/z;u,v=u0,v0
        for _ in range(6):g=1+k*(u*u+v*v);u,v=u0/g,v0/g
        mx=np.where(ok,u*f+2016,-99).astype('f4');my=np.where(ok,v*f+1134,-99).astype('f4');m=((mx>8)&(mx<4024)&(my>8)&(my<2260)).astype('uint8')*255;yield mx,my,m
if __name__=='__main__':
    P=11;R,f,k=load(sys.argv[1] if len(sys.argv)>1 else 'x.pkl');W=int(360*P);H=int((TOP-BOT)*P);cs=[np.zeros((H,W,3),'uint8') for _ in range(3)]
    for i,(mx,my,m) in enumerate(maps(R,f,k,P)):
        im=cv2.remap(cv2.imread(f'q{i+1}.png'),mx/S,my/S,1);c=cs[(0,1,0,1,0,1,2)[i]];c[m>0]=im[m>0]
    for c in cs:
        for a in range(60,420,10):cv2.putText(c,str(a%360),(int((a-60)*P),25),0,.8,(255,255,255),2)
        for a in(0,-5,5):cv2.line(c,(0,int((TOP-a)*P)),(W,int((TOP-a)*P)),(0,255,255) if a==0 else (90,90,255),1)
    cv2.imwrite('rows.jpg',cv2.resize(np.vstack(cs),None,fx=.5,fy=.5,interpolation=3))
