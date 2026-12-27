import cv2,numpy as np
from warp import load,maps
R,f,k=load('x2.pkl')
for i,(mx,my,m) in enumerate(maps(R[:1],f,k,29.2)):
    a,b=int((44-30.4)*29.2),int((44+21.3)*29.2);cv2.imwrite('ph1.png',cv2.remap(cv2.imread('p/1.png'),mx[a:b],my[a:b],2)[:,:10512])
