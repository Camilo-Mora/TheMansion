// Wall fireplace in the north-west corner of the living room (concrete style only). It takes the place of the first fixed
// panel of the north glass: a burnt brick wall with a raised, black framed fire, and a chimney that climbs outside the concrete beam.
// in: group for the parts below the roof, up: group for the parts that lift off with the roof. a,b: the wall runs from a to b along x. z: middle of the glass line. top: underside of the beam
import * as THREE from 'three';
export const FIRE={w:.95,h:.8,sill:.55,front:.2,back:.7,box:1.35,shaft:.66,side:.455,top:5.6,shoulder:2.55,wood:{y0:.1,y1:.42,back:.28}};   // metres. side: the chimney stands this much east of the fire, so it passes between two ribs of the grid roof. top: chimney top above the terrace. wood: the firewood niche under the fire
const tex=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
export function buildFireplace({inn,up,add,bx,a,b,z,top}){
 let r=31;const R=()=>(r=r*16807%2147483647)/2147483647,F=FIRE,std=(color,roughness,o={})=>new THREE.MeshStandardMaterial({color,roughness,...o});
 // ladrillo quemado: hand made burnt clay brick, 25 x 7.5 cm with its joint. Orange to deep red, some pieces darkened by the kiln, sandy mortar. One picture covers 2 x 1.2 m so the pattern does not show
 const tones=[[172,117,88],[180,125,95],[164,108,82],[187,135,104],[154,100,78],[175,121,92],[167,112,85],[138,92,75],[122,84,71],[192,144,112]];
 const bt=tex(2048,1229,(g,w,h)=>{g.fillStyle='#ab9c86';g.fillRect(0,0,w,h);for(let i=0;i<9000;i++){g.fillStyle=R()>.5?'rgba(214,198,170,.25)':'rgba(84,66,48,.22)';g.fillRect(R()*w,R()*h,2,2)}
  const bw=w/8,bh=h/16;for(let j=0;j<16;j++)for(let i=0;i<8;i++){const T=tones[Math.floor(R()*tones.length)],v=R()*18-9,x=(i+(j%2)/2)*bw+6+R()*3,y=j*bh+6+R()*3,W=bw-13-R()*3,H=bh-13-R()*3,burnt=R()<.3,bx0=R()*W,rad=[7,9,6,8].map(q=>q+R()*5),spots=[];
   for(let k=0;k<70;k++)spots.push([R()*W,R()*H,1+R()*7,1+R()*4,R()]);
   for(const X of x+W>w?[x,x-w]:[x]){g.save();g.beginPath();g.roundRect(X,y,W,H,rad);g.clip();g.fillStyle=`rgb(${T.map(c=>c+v|0)})`;g.fillRect(X,y,W,H);
    if(burnt){const q=g.createRadialGradient(X+bx0,y+H/2,4,X+bx0,y+H/2,W*.5);q.addColorStop(0,'rgba(58,42,38,.5)');q.addColorStop(1,'rgba(48,30,28,0)');g.fillStyle=q;g.fillRect(X,y,W,H)}
    for(const[a,b,c,d,t]of spots){g.fillStyle=t>.55?'rgba(236,172,122,.13)':t>.1?'rgba(70,28,18,.15)':'rgba(40,20,16,.4)';g.fillRect(X+a,y+b,c,d)}
    g.fillStyle='rgba(40,18,12,.28)';g.fillRect(X,y+H-4,W,4);g.fillStyle='rgba(255,205,160,.14)';g.fillRect(X,y,W,3);g.restore()}}});
 bt.wrapS=bt.wrapT=THREE.RepeatWrapping;bt.repeat.set(1/2,1/1.2);
 const brick=std(0xffffff,.9,{map:bt}),black=std(0x191a1b,.5,{metalness:.4}),soot=std(0x2a2523,1),cap=std(0x2f3336,.45,{metalness:.55}),log=std(0x3a2418,1),ember=std(0xff6a20,.9,{emissive:0xff4a08,emissiveIntensity:1.6});
 const c=(a+b)/2,x0=c-F.w/2,x1=c+F.w/2,y0=F.sill,y1=y0+F.h,zi=z+F.front,zo=z-.15,ze=z-F.back,n0=F.wood.y0,n1=F.wood.y1,nb=z-F.wood.back;      // zi: face in the room, zo: outer face of the wall, ze: back of the fire box outside
 // wall around the opening
 bx(inn,a,0,zo,x0,top,zi,brick);bx(inn,x1,0,zo,b,top,zi,brick);bx(inn,x0,0,zo,x1,n0,zi,brick);bx(inn,x0,n1,zo,x1,y0,zi,brick);bx(inn,x0,y1,zo,x1,top,zi,brick);
 // fire box outside: a brick shell around a dark steel box
 const s0=c-F.box/2,s1=c+Math.max(F.box/2,F.side+F.shaft/2);bx(inn,s0,-.45,ze,s1,y0-.06,nb,brick);bx(inn,s0,-.45,nb,x0,y0-.06,zo,brick);bx(inn,x1,-.45,nb,s1,y0-.06,zo,brick);bx(inn,x0,-.45,nb,x1,n0,zo,brick);bx(inn,x0,n1,nb,x1,y0-.06,zo,brick);bx(inn,s0,y1+.06,ze,s1,F.shoulder,zo,brick);for(const[p,q]of[[s0,x0-.06],[x1+.06,s1]])bx(inn,p,y0-.06,ze,q,y1+.06,zo,brick);bx(inn,x0-.06,y0-.06,ze,x1+.06,y1+.06,ze+.12,brick);
 bx(inn,s0-.03,F.shoulder,ze-.03,s1+.03,F.shoulder+.05,zo,cap);
 const zb=ze+.14;bx(inn,x0,y0,zb,x1,y1,zb+.02,soot);bx(inn,x0,y0,zb,x0+.02,y1,zi-.02,soot);bx(inn,x1-.02,y0,zb,x1,y1,zi-.02,soot);bx(inn,x0,y0,zb,x1,y0+.02,zi-.02,soot);bx(inn,x0,y1-.02,zb,x1,y1,zi-.02,soot);
 // black frame, proud of the brick
 const f=.05,e=zi+.015;for(const q of[[x0-f,y0-f,x1+f,y0],[x0-f,y1,x1+f,y1+f],[x0-f,y0,x0,y1],[x1,y0,x1+f,y1]])bx(inn,q[0],q[1],zi-.04,q[2],q[3],e,black);
 // firewood niche: thin black steel lining, and logs stacked with their ends to the room
 {const t=.012;for(const q of[[x0,n0,x1,n0+t],[x0,n1-t,x1,n1],[x0,n0+t,x0+t,n1-t],[x1-t,n0+t,x1,n1-t]])bx(inn,q[0],q[1],nb,q[2],q[3],zi+.008,black);bx(inn,x0,n0,nb,x1,n1,nb+t,soot);
  const bark=[0x5b4332,0x6b5240,0x4a372b].map(k=>std(k,1)),cut=[0xc9a06c,0xb98c5a,0xd6b382,0xa97c50].map(k=>std(k,.9));
  for(let j=0;j<3;j++)for(let i=0,m=j%2?8:9;i<m;i++){if(j===2&&(i===0||i===5))continue;const q=.046+R()*.006,x=c+(i-(m-1)/2)*.102,y=n0+t+.052+j*.09,l=.36+R()*.05,z1=zi-.04-R()*.05,a=R()*6;
   add(inn,new THREE.CylinderGeometry(q,q,l,9).rotateX(Math.PI/2).rotateZ(a).translate(x,y,z1-l/2),bark[Math.floor(R()*3)]);add(inn,new THREE.CircleGeometry(q*.9,9).rotateZ(a).translate(x,y,z1+.002),cut[Math.floor(R()*4)],{cast:false})}}
 // logs and flames
 const zm=(zb+zi)/2-.05,L=(l,rad,x,y,dz,ay,az=0)=>add(inn,new THREE.CylinderGeometry(rad,rad*1.1,l,9).rotateZ(Math.PI/2+az).rotateY(ay).translate(x,y,zm+dz),log);
 bx(inn,c-.3,y0+.02,zm-.12,c+.3,y0+.045,zm+.12,ember,{cast:false});L(.62,.045,c,y0+.09,.06,.08);L(.6,.045,c+.02,y0+.09,-.07,-.1);L(.5,.04,c-.02,y0+.17,0,.45,.08);
 const ft=tex(512,384,(g,w,h)=>{g.globalCompositeOperation='lighter';for(let i=0;i<15;i++){const m=(i+.5)/15,x=w*(.1+.8*m)+R()*14-7,H=h*(.34+.56*Math.sin(m*Math.PI)*(.55+.45*R())),W=w*(.045+.03*R()),k=(R()-.5)*70;
   for(const[s,q]of[[1,'255,90,10'],[.72,'255,150,30'],[.42,'255,225,130']]){const l=g.createLinearGradient(0,h,0,h-H*s);l.addColorStop(0,`rgba(${q},.75)`);l.addColorStop(.6,`rgba(${q},.5)`);l.addColorStop(1,`rgba(${q},0)`);g.fillStyle=l;
    g.beginPath();g.moveTo(x-W*s,h);g.bezierCurveTo(x-W*s*1.5,h-H*s*.45,x+k*.3,h-H*s*.6,x+k,h-H*s);g.bezierCurveTo(x+W*s*.9+k*.4,h-H*s*.55,x+W*s*1.6,h-H*s*.35,x+W*s,h);g.fill()}}});
 const flame=new THREE.MeshBasicMaterial({map:ft,transparent:true,depthWrite:false,side:2,toneMapped:false});
 for(const[dz,w,h,dx]of[[-.06,.66,.5,0],[.05,.56,.38,.04]]){const q=add(inn,new THREE.PlaneGeometry(w,h).translate(c+dx,y0+.08+h/2,zm+dz),flame,{raw:true,cast:false});q.receiveShadow=false}
 bx(inn,x0,y0,zi-.05,x1,y1,zi-.045,new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.06,roughness:.05,depthWrite:false}),{cast:false});   // glass door
 const glow=new THREE.PointLight(0xff8a3c,4,5.5,1.6);glow.position.set(c,y0+.4,zi+.35);inn.add(glow);const g2=new THREE.PointLight(0xff7a2c,1.2,1.2,1.4);g2.position.set(c,y0+.4,zm+.12);inn.add(g2);
 // chimney: passes outside the beam, through the eave, and ends above the roof with a wind cap
 const c0=c+F.side-F.shaft/2,c1=c+F.side+F.shaft/2,zs=zo-.03;bx(inn,c0,F.shoulder+.05,ze,c1,top,zs,brick);bx(up,c0,top,ze,c1,F.top-.3,zs,brick);
 bx(up,c0-.04,F.top-.3,ze-.04,c1+.04,F.top-.24,zs+.04,cap);bx(up,c0+.14,F.top-.24,ze+.1,c1-.14,F.top-.1,zs-.1,black);bx(up,c0-.04,F.top-.1,ze-.04,c1+.04,F.top-.05,zs+.04,cap)}
