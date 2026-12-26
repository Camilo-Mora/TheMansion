// Fireplace wall in grey cast concrete (concrete style only): takes the place of two of the three fixed north panels. From left to right: a niche with
// shelves at different heights, then a wide low fire. A seat runs along the whole wall, with firewood under it.
// inn, up: groups below the roof and lifted with it. a,b: ends of the wall along x. z: glass line. top: underside of the beam. view: glass behind the shelves instead of a closed back
import * as THREE from 'three';
export const HW={front:.32,seat:.44,seatD:.46,w:1.5,h:.68,sill:.5,c:-.325,back:.58,shell:1.9,shoulder:1.75,shaft:.66,top:4.7,nx0:-2.87,nx1:-1.514,ntop:2.68,shelf:.045,levels:[.88,1.2,1.7,2.06],levelsView:[.715,1.38,2.045]};   // metres. c: middle of the fire, set so the chimney passes between two ribs of the grid roof
const tex=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
export function buildHearthWall({inn,up,add,bx,grid,cem,a,b,z,top,view}){
 let r=77;const R=()=>(r=r*16807%2147483647)/2147483647,F=HW,std=(color,roughness,o={})=>new THREE.MeshStandardMaterial({color,roughness,...o});
 // plain cement grey, the same concrete as the beams. deep: the same in shadow, for the back of the shelves
 const pl=std(0xffffff,.85,{map:cem}),slabM=pl,deep=std(0x8d8c8a,.95,{map:cem}),mark=std(0x55534f,1),soot=std(0x1c1917,1),black=std(0x191a1b,.5,{metalness:.4}),cap=std(0x2f3336,.45,{metalness:.55});
 const c=F.c,x0=c-F.w/2,x1=c+F.w/2,y0=F.sill,y1=y0+F.h,zi=z+F.front,zo=z-.15,ze=z-F.back,n0=F.nx0,n1=F.nx1,nb=view?z-.03:z-.02,B=(...q)=>bx(inn,...q);
 // wall: ends, over the niche, between niche and fire, around the fire
 B(a,0,zo,n0,top,zi,pl);B(n0,0,zo,n1,F.seat,zi,pl);B(n0,F.ntop,zo,n1,top,zi,pl);B(n1,0,zo,x0,top,zi,pl);B(x0,0,zo,x1,y0,zi,pl);B(x0,y1,zo,x1,top,zi,pl);B(x1,0,zo,b,top,zi,pl);
 if(view)grid(inn,false,z,n0,.05,2,4);else{B(n0,F.seat,zo,n1,F.ntop,nb-.01,pl);B(n0,F.seat,nb-.01,n1,F.ntop,nb,deep);for(const x of[n0,n1-.004])B(x,F.seat,nb,x+.004,F.ntop,zi-.004,deep)}
 // marks of the formwork: fine joints and the small round holes of the ties
 {const j=(p,q,u,v)=>B(p,q,zi-.001,u,v,zi+.0008,mark,{cast:false}),yj=1.72;j(n1+.06,yj-.002,b,yj+.002);j(c-.002,y1+.02,c+.002,top);
  for(const x of[n1+.22,c-.3,c+.3,b-.22])for(const y of[1.45,2.0,2.5])add(inn,new THREE.CircleGeometry(.013,14).translate(x,y,zi+.0012),mark,{cast:false})}
 // shelves
 const lv=view?F.levelsView:F.levels,t=F.shelf;for(const y of lv)B(n0,y-t/2,z+.02,n1,y+t/2,zi-.015,slabM);
 // seat along the whole wall, with a thicker top slab; firewood under it on the left
 const zs=zi+F.seatD,w0=n0+.1,w1=n1-.1,s=F.seat,h=.085;B(a,s-h,zi,b,s,zs,slabM);B(a,.045,zi,w0,s-h,zs-.04,pl);B(w1,.045,zi,b,s-h,zs-.04,pl);B(w0,.045,zi,w1,.06,zs-.05,black);B(w0,.06,zi,w1,s-h,zi+.01,soot);
 const bark=[0x5b4332,0x6b5240,0x4a372b].map(k=>std(k,1)),cut=[0xc9a06c,0xb98c5a,0xd6b382,0xa97c50].map(k=>std(k,.9));
 for(let j=0;j<3;j++)for(let i=0,m=j%2?10:11;i<m;i++){if(j===2&&(i===4||i===9))continue;const q=.044+R()*.006,x=(w0+w1)/2+(i-(m-1)/2)*.103,y=.112+j*.088,l=.33+R()*.04,z1=zs-.07-R()*.03,A=R()*6;
  add(inn,new THREE.CylinderGeometry(q,q,l,9).rotateX(Math.PI/2).rotateZ(A).translate(x,y,z1-l/2),bark[Math.floor(R()*3)]);add(inn,new THREE.CircleGeometry(q*.9,9).rotateZ(A).translate(x,y,z1+.002),cut[Math.floor(R()*4)],{cast:false})}
 // fire box: concrete shell outside, dark steel inside, a thin concrete edge in front
 const s0=c-F.shell/2,s1=c+F.shell/2;B(s0,-.45,ze,s1,y0-.03,zo,pl);B(s0,y1+.03,ze,s1,F.shoulder,zo,pl);B(s0,y0-.03,ze,x0-.03,y1+.03,zo,pl);B(x1+.03,y0-.03,ze,s1,y1+.03,zo,pl);B(x0-.03,y0-.03,ze,x1+.03,y1+.03,ze+.12,pl);B(s0-.03,F.shoulder,ze-.03,s1+.03,F.shoulder+.05,zo,cap);
 const zb=ze+.13,k=.015;B(x0,y0,zb,x1,y1,zb+k,soot);B(x0,y0,zb,x0+k,y1,zi-.1,soot);B(x1-k,y0,zb,x1,y1,zi-.1,soot);B(x0,y0,zb,x1,y0+k,zi-.1,soot);B(x0,y1-k,zb,x1,y1,zi-.1,soot);
 for(const q of[[x0,y0,x1,y0+.02],[x0,y1-.02,x1,y1],[x0,y0,x0+.02,y1],[x1-.02,y0,x1,y1]])B(q[0],q[1],zi-.12,q[2],q[3],zi-.09,black);                       // frame of the glass door, set back in the wall
 B(x0,y0,zi-.108,x1,y1,zi-.104,std(0xffffff,.05,{transparent:true,opacity:.05,depthWrite:false}),{cast:false});
 // logs leaning on each other, embers and flames
 const zm=(zb+zi)/2-.08,wood=std(0x4c3626,1),char=std(0x2c1c14,1),ember=std(0xff6a20,.9,{emissive:0xff4a08,emissiveIntensity:1.5});B(c-.42,y0+.015,zm-.13,c+.42,y0+.035,zm+.13,char);B(c-.24,y0+.03,zm-.09,c+.24,y0+.045,zm+.09,ember,{cast:false});
 for(const[l,q,dx,dy,dz,az,ay,m]of[[.62,.045,-.17,.13,.05,.42,.25,wood],[.66,.05,.18,.13,.02,-.4,-.3,wood],[.6,.045,.08,.12,-.09,-.3,.5,char],[.55,.04,-.1,.12,-.09,.3,-.5,char],[.74,.05,0,.075,.12,.02,.06,wood]])add(inn,new THREE.CylinderGeometry(q,q*1.08,l,9).rotateZ(Math.PI/2+az).rotateY(ay).translate(c+dx,y0+dy,zm+dz),m);
 const ft=tex(512,512,(g,w,h)=>{g.globalCompositeOperation='lighter';for(let i=0;i<13;i++){const m=(i+.5)/13,x=w*(.16+.68*m)+R()*14-7,H=h*(.25+.68*Math.pow(Math.sin(m*Math.PI),1.6)*(.6+.4*R())),W=w*(.05+.03*R()),k=(R()-.5)*60;
   for(const[s,q]of[[1,'255,90,10'],[.72,'255,150,30'],[.42,'255,225,130']]){const l=g.createLinearGradient(0,h,0,h-H*s);l.addColorStop(0,`rgba(${q},.7)`);l.addColorStop(.6,`rgba(${q},.45)`);l.addColorStop(1,`rgba(${q},0)`);g.fillStyle=l;
    g.beginPath();g.moveTo(x-W*s,h);g.bezierCurveTo(x-W*s*1.5,h-H*s*.45,x+k*.3,h-H*s*.6,x+k,h-H*s);g.bezierCurveTo(x+W*s*.9+k*.4,h-H*s*.55,x+W*s*1.6,h-H*s*.35,x+W*s,h);g.fill()}}});
 const flame=new THREE.MeshBasicMaterial({map:ft,transparent:true,depthWrite:false,side:2,toneMapped:false});for(const[dz,w,h,dx]of[[-.04,.78,.6,0],[.1,.5,.42,.04]]){const q=add(inn,new THREE.PlaneGeometry(w,h).translate(c+dx,y0+.07+h/2,zm+dz),flame,{raw:true,cast:false});q.receiveShadow=false}
 const glow=new THREE.PointLight(0xff9a50,4,5.5,1.6);glow.position.set(c,y0+.42,zi+.4);inn.add(glow);const g2=new THREE.PointLight(0xff7a2c,1.4,1.4,1.4);g2.position.set(c,y0+.35,zm+.15);inn.add(g2);
 // things on the shelves
 const cx=(n0+n1)/2,zq=z+.17,L=(pts,x,y,m)=>add(inn,new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),28).translate(x,y,zq),m),two=(k,q=.7)=>std(k,q,{side:2}),bowl=(x,y,q,h,m)=>L([[0,0],[q*.45,0],[q*.8,h*.4],[q,h],[q*.94,h],[q*.72,h*.42],[0,h*.12]],x,y,m),vase=(x,y,q,h,m)=>L([[0,0],[q*.6,0],[q,h*.35],[q*.75,h*.65],[q*.3,h*.82],[q*.38,h],[q*.3,h]],x,y,m);
 const books=(x,y,n)=>{for(let i=0;i<n;i++){const w=.2+R()*.05;B(x-w/2+R()*.02,y,zq-.075,x+w/2,y+.026,zq+.075,std([0xd9cbb2,0x8a6f54,0xb7a58a,0x5d5348][i%4],.9),{});y+=.027}},Y=i=>lv[i]+t/2;
 if(view){bowl(cx-.38,Y(0),.13,.1,two(0x8a5f3a));books(cx+.35,Y(0),3);vase(cx+.42,Y(1),.075,.26,two(0xcdbda4,.9));bowl(cx-.4,Y(2),.12,.08,two(0xe2d8c6,.9))}
 else{books(cx+.3,Y(0),4);bowl(cx-.33,Y(0),.11,.08,two(0xe2d8c6,.9));bowl(cx-.3,Y(1),.17,.15,two(0x8a5f3a,.5));bowl(cx+.22,Y(1),.12,.1,two(0xe2d8c6,.9));vase(cx+.38,Y(2),.07,.24,two(0x6b5a48,.9));books(cx-.35,Y(2),3);vase(cx-.38,Y(3),.1,.3,two(0xcdbda4,.9));vase(cx-.14,Y(3),.07,.2,two(0x8c7a64,.9));bowl(cx+.34,Y(3),.15,.12,two(0x8f7658,.9))}
 // two cushions on the seat, clear of the fire
 for(const[x,m]of[[cx-.3,0xe6ddcd],[cx+.33,0xb9a183]])B(x-.24,s,zi+.05,x+.24,s+.06,zs-.05,std(m,1));
 // chimney
 const c0=c-F.shaft/2,c1=c+F.shaft/2,zc=zo-.03;B(c0,F.shoulder+.05,ze,c1,top,zc,pl);bx(up,c0,top,ze,c1,F.top-.3,zc,pl);
 bx(up,c0-.04,F.top-.3,ze-.04,c1+.04,F.top-.24,zc+.04,cap);bx(up,c0+.14,F.top-.24,ze+.1,c1-.14,F.top-.1,zc-.08,black);bx(up,c0-.04,F.top-.1,ze-.04,c1+.04,F.top-.05,zc+.04,cap)}
