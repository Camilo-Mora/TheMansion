import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import G from './geom.json';
const V=(x,y,z)=>new THREE.Vector3(x,y,z), LOW=-4;
let seed=7; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
function tex(w,h,fn,rx,ry){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
const speck=(g,w,h,n,a)=>{for(let i=0;i<n;i++){const v=rnd()>.5?255:0;g.fillStyle=`rgba(${v},${v},${v},${a*rnd()})`;g.fillRect(rnd()*w,rnd()*h,1+rnd()*3,1+rnd()*3)}};
const stoneT=tex(512,512,(g,w,h)=>{g.fillStyle='#4d463c';g.fillRect(0,0,w,h);let y=0;while(y<h){const rh=26+rnd()*26;let x=-rnd()*40;while(x<w){const rw=34+rnd()*62,l=40+rnd()*26;g.fillStyle=`hsl(${30+rnd()*14},${10+rnd()*14}%,${l}%)`;g.beginPath();g.roundRect(x+2,y+2,rw-4,rh-4,9);g.fill();x+=rw}y+=rh}speck(g,w,h,5000,.16)},.36,.36);
const concT=tex(512,512,(g,w,h)=>{g.fillStyle='#cfc9bd';g.fillRect(0,0,w,h);speck(g,w,h,9000,.07);g.strokeStyle='rgba(70,65,55,.35)';g.lineWidth=2;g.strokeRect(0,0,w,h)},.4,.4);
const woodT=tex(512,512,(g,w,h)=>{for(let i=0;i<16;i++){g.fillStyle=`hsl(${24+rnd()*8},${42+rnd()*12}%,${30+rnd()*12}%)`;g.fillRect(i*32,0,31,h);for(let k=0;k<16;k++){g.fillStyle=`rgba(30,12,0,${.12*rnd()})`;g.fillRect(i*32+rnd()*30,0,1.5,h)}}},.5,.5);
const M={
 stone:new THREE.MeshStandardMaterial({map:stoneT,roughness:.95}),
 deck:new THREE.MeshStandardMaterial({map:concT,roughness:.85}),
 conc:new THREE.MeshStandardMaterial({color:0x8f8c85,roughness:.9}),
 roof:new THREE.MeshStandardMaterial({color:0x76736c,roughness:.85}),
 wood:new THREE.MeshStandardMaterial({map:woodT,roughness:.7}),
 steel:new THREE.MeshStandardMaterial({color:0x26231f,roughness:.5,metalness:.4}),
 rust:new THREE.MeshStandardMaterial({color:0x4a2118,roughness:.6}),
 glass:new THREE.MeshPhysicalMaterial({color:0xa9c4cb,roughness:.05,metalness:0,transparent:true,opacity:.24,envMapIntensity:1.4,side:2,depthWrite:false}),
 beach:new THREE.MeshStandardMaterial({color:0xd9bf95,roughness:.95}),
 water:new THREE.MeshPhysicalMaterial({color:0x1fa3b4,roughness:.08,transparent:true,opacity:.86,envMapIntensity:.8}),
 basin:new THREE.MeshStandardMaterial({color:0x5fc4cc,roughness:.8,side:2}),
 cloth:new THREE.MeshStandardMaterial({color:0xe4ddd0,roughness:1}),
 dark:new THREE.MeshStandardMaterial({color:0x4b4a48,roughness:1}),
 warm:new THREE.MeshStandardMaterial({color:0xd9b98c,roughness:1,emissive:0xff9a3d,emissiveIntensity:.18}),
 fire:new THREE.MeshStandardMaterial({color:0xff7a20,emissive:0xff6a10,emissiveIntensity:2}),
 path:new THREE.MeshStandardMaterial({color:0xb7b1a6,roughness:.9}),
 white:new THREE.MeshStandardMaterial({color:0xe9e4da,roughness:.9}),
 road:new THREE.MeshStandardMaterial({color:0xa39e94,roughness:.95}),
 turf:new THREE.MeshStandardMaterial({color:0x5d6f33,roughness:1}),
 plant:new THREE.MeshStandardMaterial({color:0x3f6a2c,roughness:1,flatShading:true})
};
function worldUV(g){ // box-project so textures keep real-world size
 g=g.index?g.toNonIndexed():g;g.computeVertexNormals();const p=g.attributes.position,n=g.attributes.normal,u=new Float32Array(p.count*2);
 for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));if(ay>ax&&ay>az){u[2*i]=p.getX(i);u[2*i+1]=p.getZ(i)}else if(ax>az){u[2*i]=p.getZ(i);u[2*i+1]=p.getY(i)}else{u[2*i]=p.getX(i);u[2*i+1]=p.getY(i)}}
 g.setAttribute('uv',new THREE.BufferAttribute(u,2));return g}
const b64=(s,T)=>new T(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
export function build(){
 const scene=new THREE.Scene(),upper=new THREE.Group(),lower=new THREE.Group(),veg=new THREE.Group();scene.add(upper,lower,veg);
 const add=(grp,g,m,o={})=>{const q=new THREE.Mesh(o.raw?g:worldUV(g),m);q.castShadow=o.cast!==false;q.receiveShadow=true;grp.add(q);return q};
 const bx=(grp,x0,y0,z0,x1,y1,z1,m,o)=>add(grp,new THREE.BoxGeometry(Math.abs(x1-x0),Math.abs(y1-y0),Math.abs(z1-z0)).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),m,o);
 const slab=(grp,poly,top,th,m,holes=[],o)=>{const s=new THREE.Shape(poly.map(p=>new THREE.Vector2(p[0],-p[1])));holes.forEach(h=>s.holes.push(new THREE.Path(h.map(p=>new THREE.Vector2(p[0],-p[1])))));return add(grp,new THREE.ExtrudeGeometry(s,{depth:th,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,top-th,0),m,o)};
 // ---------- terrain
 const T=G.t,H=b64(T.h,Int16Array),K=b64(T.m,Uint8Array),nx=T.nx,nz=T.nz,pos=new Float32Array(nx*nz*3),col=new Float32Array(nx*nz*3);
 const hAt=(x,z)=>{let i=0,j=0;while(i<nx-2&&T.xs[i+1]<x)i++;while(j<nz-2&&T.zs[j+1]<z)j++;return H[j*nx+i]/40};
 const c=new THREE.Color(),c1=new THREE.Color(0x6d7a3a),c2=new THREE.Color(0x978a50),c3=new THREE.Color(0x46592c),c4=new THREE.Color(0x7a5a3a);
 const ns=(x,z)=>(Math.sin(x*.31+Math.sin(z*.23)*2)+Math.sin(z*.37+Math.sin(x*.19)*2.3)+Math.sin((x+z)*.9)*.5)/2.5;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i,x=T.xs[i],z=T.zs[j],y=H[k]/40;pos.set([x,y,z],k*3);
  const i0=Math.max(i-1,0),i1=Math.min(i+1,nx-1),j0=Math.max(j-1,0),j1=Math.min(j+1,nz-1),sl=Math.hypot((H[j*nx+i1]-H[j*nx+i0])/40/(T.xs[i1]-T.xs[i0]),(H[j1*nx+i]-H[j0*nx+i])/40/(T.zs[j1]-T.zs[j0]));
  const n=ns(x,z)*.5+.5;c.copy(c1).lerp(c2,n*.75);c.lerp(c3,Math.min(1,Math.max(0,sl-.25)*.9));if(sl>1.1)c.lerp(c4,.25*n);
  const R=Math.hypot(x,z);if(R>90){const f=Math.min(1,(R-90)/200),m=ns(x/60,z/50)*.5+.5;c.lerp(new THREE.Color(0x3a4f2c).lerp(new THREE.Color(0x6b7a42),m*.7),f)}
  {const q=R>90?.03:.14;c.multiplyScalar(1-q+rnd()*2*q)};col.set([c.r,c.g,c.b],k*3)}
 const mkIdx=drop=>{const D=new Set(drop||[]),idx=[];for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){if(D.has(j*(nx-1)+i))continue;const a=j*nx+i,b=a+1,d=a+nx,e=d+1;for(const t of[[a,d,b],[b,d,e]]){const s=K[t[0]]+K[t[1]]+K[t[2]];if(s===0||s===3)idx.push(...t)}}return idx};
 const pub=b64(G.pub,Int32Array);for(const k of pub){const v=.93+rnd()*.14;col.set([.40*v,.35*v,.28*v],k*3)}
 const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(pos,3));tg.setAttribute('color',new THREE.BufferAttribute(col,3));tg.setIndex(mkIdx());tg.computeVertexNormals();
 const full=pos.slice(),cut=pos.slice(),colF=col.slice(),colC=col.slice();for(let k=0;k<nx*nz;k++)if(cut[k*3+1]>LOW-.15){cut[k*3+1]=LOW-.15;colC.set([.30,.20,.12],k*3)}
 const ground=new THREE.Mesh(tg,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));ground.receiveShadow=ground.castShadow=true;scene.add(ground);
 // ---------- upper terrace, pool
 const inP=(p,q)=>{let r=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])r=!r}return r};
 slab(upper,G.terrace,0,.3,M.deck,[G.pool]);
 const grow=(q,d)=>{let A=0;q.forEach((p,i)=>{const n=q[(i+1)%q.length];A+=p[0]*n[1]-n[0]*p[1]});const s=A>0?1:-1;return q.map((p,i)=>{const a=q[(i+q.length-1)%q.length],b=q[(i+1)%q.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[p[0]+s*d*(b[1]-a[1])/l,p[1]-s*d*(b[0]-a[0])/l]})};
 slab(upper,grow(G.pool,.75),.04,.05,M.beach,[G.pool]);
 slab(upper,G.pool,-.12,.02,M.water,[],{cast:false});
 const ribbon=(grp,w,top,bot,m,th)=>{const P=[];const n=w.length,V3=(p,y,o)=>[p[0]+p[2]*o,y,p[1]+p[3]*o];for(let i=0;i<n;i++){const a=w[i],b=w[(i+1)%n];if(Math.hypot(a[0]-b[0],a[1]-b[1])>1.2)continue;const at=top(a),btm=bot(a),bt=top(b),bb=bot(b);if(at<=btm||bt<=bb)continue;const q=(A,B,C,D)=>P.push(...A,...B,...C,...A,...C,...D);
   q(V3(a,btm,0),V3(a,at,0),V3(b,bt,0),V3(b,bb,0));q(V3(a,btm,th),V3(b,bb,th),V3(b,bt,th),V3(a,at,th));q(V3(a,at,0),V3(a,at,th),V3(b,bt,th),V3(b,bt,0))}
  if(!P.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(P),3));const mm=m.clone();mm.side=2;return add(grp,g,mm)};
 ribbon(upper,G.twall,()=>.0,p=>Math.min(-.3,p[4]-.4),M.conc,.12);
 ribbon(upper,G.pool.map((p,i)=>{const q=G.pool,b=q[(i+1)%q.length],l=Math.hypot(b[0]-p[0],b[1]-p[1])||1;return[p[0],p[1],0,0,0]}),()=>-.0,()=>-2.2,M.basin,.01);
 slab(upper,G.pool,-1.7,.1,M.basin);
 // glass rail where the terrace drops off
 for(let i=0;i<G.twall.length;i++){const a=G.twall[i],b=G.twall[(i+1)%G.twall.length];if(Math.min(a[4],b[4])>-.55||Math.hypot(a[0]-b[0],a[1]-b[1])>1.2)continue;const L=Math.hypot(b[0]-a[0],b[1]-a[1]),g=new THREE.BoxGeometry(L,1,.03).rotateY(-Math.atan2(b[1]-a[1],b[0]-a[0])).translate((a[0]+b[0])/2,.5,(a[1]+b[1])/2);add(upper,g,M.glass,{cast:false})}
 // ---------- main house
 const u=(x,y)=>[(x+4409.55)/22.29-214,-((3746.12-y)/22.29-134)];
 const [hx0,hz0,hx1,hz1]=G.house,HH=3;
 const wall=(x0,y0,x1,y1,m=M.stone,h=HH,t=.3)=>{const a=u(x0,y0),b=u(x1,y1);bx(upper,Math.min(a[0],b[0])-(a[0]===b[0]?t/2:0),0,Math.min(a[1],b[1])-(a[1]===b[1]?t/2:0),Math.max(a[0],b[0])+(a[0]===b[0]?t/2:0),h,Math.max(a[1],b[1])+(a[1]===b[1]?t/2:0),m)};
 const glaze=(grp,ax,az,bx_,bz,y0,y1,st=1.6)=>{const L=Math.hypot(bx_-ax,bz-az),n=Math.max(1,Math.round(L/st)),al=ax===bx_;for(let i=0;i<=n;i++){const x=ax+(bx_-ax)*i/n,z=az+(bz-az)*i/n;bx(grp,x-.04,y0,z-.04,x+.04,y1,z+.04,M.steel)}
  for(const y of[y0+.03,y1-.05])bx(grp,Math.min(ax,bx_)-.04,y-.03,Math.min(az,bz)-.04,Math.max(ax,bx_)+.04,y+.05,Math.max(az,bz)+.04,M.steel);
  add(grp,new THREE.BoxGeometry(al?.02:L,y1-y0,al?L:.02).translate((ax+bx_)/2,(y0+y1)/2,(az+bz)/2),M.glass,{cast:false})};
 wall(278,336,278,511);wall(278,557,452,557);wall(452,323,452,408);wall(452,447,452,557);
 {const a=u(278,123),b=u(278,336),d=u(452,123),e=u(452,323),f=u(452,408),g=u(452,447);glaze(upper,a[0],a[1],d[0],d[1],0,HH);glaze(upper,a[0],a[1],b[0],b[1],0,HH);glaze(upper,d[0],d[1],e[0],e[1],0,HH);glaze(upper,f[0],f[1],g[0],g[1],0,HH)}
 wall(323,337,323,465,M.white);wall(323,337,408,337,M.white);wall(323,394,452,394,M.white,HH,.15);wall(323,465,452,465,M.white);wall(278,511,413,511,M.white);
 bx(upper,hx0,.0,hz0,hx1,.04,hz1,M.wood);
 bx(upper,hx0-1.3,HH+.06,hz0-2,hx1+1.3,HH+.12,hz1+1,M.wood);bx(upper,hx0-1.35,HH+.12,hz0-2.05,hx1+1.35,HH+.42,hz1+1.05,M.roof);
 bx(upper,hx0+.8,HH+.42,hz0+9,hx1-.8,HH+.85,hz1-1,M.roof);bx(upper,1.4,HH+.4,-18.2,2,HH+1.5,-17.6,M.steel);
 for(let i=0;i<=8;i++){const z=hz0+1+(hz1-hz0-2)*i/8;bx(upper,hx0-1.2,HH-.16,z-.05,hx1+1.2,HH+.06,z+.05,M.steel)}
 const box2=(grp,x0,y0,x1,y1,b,t,m)=>{const a=u(x0,y0),q=u(x1,y1);return bx(grp,a[0],b,a[1],q[0],t,q[1],m)};
 box2(upper,322,278,402,305,0,.92,M.conc);box2(upper,330,338,404,350,0,.9,M.wood);
 [[339,149,388,166],[339,205,388,222],[315,169,334,202],[397,169,417,202]].forEach(s=>box2(upper,...s,.1,.5,M.cloth));box2(upper,345,173,387,197,.1,.35,M.wood);
 box2(upper,373,416,416,442,.1,.55,M.cloth);
 // lookout
 const lounger=(grp,x,z,a,y)=>{const g=worldUV(mergeGeometries([new THREE.BoxGeometry(.75,.16,1.35).translate(0,.3,.3),new THREE.BoxGeometry(.75,.14,.8).rotateX(.6).translate(0,.5,-.65)].map(q=>q.toNonIndexed()))).rotateY(a).translate(x,y,z);add(grp,g,M.cloth);const f=worldUV(new THREE.BoxGeometry(.8,.1,1.95).translate(0,.17,0)).rotateY(a).translate(x,y,z);add(grp,f,M.wood)};
 let q=u(215,119);lounger(upper,q[0],q[1],-1,0);q=u(193,156);lounger(upper,q[0],q[1],-1,0);
 q=u(157,117);add(upper,new THREE.CylinderGeometry(.62,.5,.42,28).translate(q[0],.21,q[1]),M.steel);add(upper,new THREE.ConeGeometry(.3,.6,9).translate(q[0],.6,q[1]),M.fire,{cast:false});
 // ---------- BBQ
 {const a=u(447,843),b=u(600,998),s=u(467,945),e=u(576,992);
 bx(upper,s[0],0,s[1],e[0],2.7,e[1],M.stone);
 for(const X of[a[0]+.3,b[0]-.3])for(const Z of[a[1]+.3,b[1]-.3])bx(upper,X-.09,0,Z-.09,X+.09,2.75,Z+.09,M.rust);
 for(const Z of[a[1]+.3,(a[1]+b[1])/2+.6,b[1]-.3])bx(upper,a[0]-.3,2.72,Z-.08,b[0]+.3,2.92,Z+.08,M.rust);
 for(let i=0;i<13;i++){const X=a[0]+(b[0]-a[0])*i/12;bx(upper,X-.05,2.92,a[1]-.4,X+.05,3.08,b[1]+.4,M.rust)}
 bx(upper,a[0]-.35,3.08,s[1]-1.2,b[0]+.35,3.24,b[1]+.4,M.roof);
 box2(upper,467,888,576,905,0,1.05,M.stone);box2(upper,465,886,578,907,1.05,1.12,M.conc);box2(upper,467,905,482,940,0,1.05,M.stone);
 bx(upper,s[0]+1.6,2.7,s[1]+.2,s[0]+2.6,4.3,s[1]+1.1,M.stone);
 for(let i=0;i<5;i++)add(upper,new THREE.CylinderGeometry(.17,.17,.72,14).translate(s[0]+.8+i*.85,.36,u(0,876)[1]),M.wood);
 [[495,772,516,792],[540,832,561,852]].forEach(s=>box2(upper,...s,.1,.5,M.cloth));const cg=worldUV(new THREE.BoxGeometry(2.3,.45,.85)).rotateY(-.85),cp=u(549,795);cg.translate(cp[0],.3,cp[1]);add(upper,cg,M.cloth)}
 // ---------- lower level
 slab(lower,G.corridor,LOW,.12,M.path);
 const tl=new THREE.TextureLoader(),lights=[];
 for(const[k,r]of Object.entries(G.rooms)){const{x0,z0,x1,z1,face:f}=r,t=.25,y0=LOW,y1=LOW+2.75;
  if(G.tex[k]){const tx=tl.load(G.tex[k]);tx.colorSpace=THREE.SRGBColorSpace;const fl=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,z1-z0).rotateX(-Math.PI/2).translate((x0+x1)/2,y0+.03,(z0+z1)/2),new THREE.MeshStandardMaterial({map:tx,roughness:.8}));fl.receiveShadow=true;lower.add(fl)}
  if(k!=='LO'){if(f!=='n')bx(lower,x0,y0,z0,x1,y1,z0+t,M.warm);bx(lower,x0,y0,z1-t,x1,y1,z1,M.warm);if(f!=='w')bx(lower,x0,y0,z0,x0+t,y1,z1,M.warm);if(f!=='e')bx(lower,x1-t,y0,z0,x1,y1,z1,M.warm)}
  else{bx(lower,x0+3,y0,z0,x1,y1,z0+t,M.warm);bx(lower,x0+3,y0,z1-t,x1,y1,z1,M.warm)}
  const up=.95,e=.3;const roof=new THREE.Group();upper.add(roof);const E={n:[x0-e,z0-up,x1+e,z0+.5],e:[x1-.5,z0-e,x1+up,z1+e],w:[x0-up,z0-e,x0+.5,z1+e]}[f];
  bx(roof,E[0],y1,E[1],E[2],y1+.62,E[3],M.conc);bx(roof,E[0]+.05,y1-.05,E[1]+.05,E[2]-.05,y1,E[3]-.05,M.wood);bx(roof,x0,y1,z0,x1,y1+.2,z1,M.warm);
  if(f==='n'){glaze(lower,x0+.3,z0,x1-.3,z0,y0,y1);for(const X of[x0-.3,x1])bx(upper,X,y0,z0-.6,X+.3,y1+.4,z0+.3,M.stone)}
  else{const X=f==='e'?x1:x0;glaze(lower,X,z0+.3,X,z1-.3,y0,y1);const s=f==='e'?1:-1;for(const Z of[z0-.3,z1])bx(upper,X-.3*s,y0,Z,X+.6*s,y1+.4,Z+.3,M.stone)}
  const L=new THREE.PointLight(0xffb066,0,11,1.6);L.position.set((x0+x1)/2,y0+2.1,(z0+z1)/2);lower.add(L);lights.push(L);
  const pa=G.patios[k];slab(lower,pa,LOW,.35,M.deck);
  ribbon(lower,G.pwalls[k],p=>{const X=p[0],Z=p[1];if(f==='n'&&Z>z0-.35||f==='e'&&X<x1+.35||f==='w'&&X>x0-.35)return-99;return Math.max(LOW+.42,Math.min(p[4]+.18,-.35))},p=>Math.min(LOW-.3,p[4]-.6),k==='LO'?M.conc:M.stone,.34);
  let cx=0,cz=0;pa.forEach(p=>{cx+=p[0]/pa.length;cz+=p[1]/pa.length});
  if(k!=='LO'){const a={n:Math.PI,e:Math.PI/2+.45,w:-Math.PI/2+.45}[f];const dz=f==='n'?0:-1.6,dx=f==='n'?-1.8:0;for(const o of[-.55,.55])lounger(lower,cx+dx+(f==='n'?o:o*.4),cz+dz+(f==='n'?0:o),a+Math.PI,LOW);
   for(let i=0,n=0;i<500&&n<34;i++){const X=cx+(rnd()-.5)*12,Z=cz+(rnd()-.5)*12;const zone=f==='n'?X>x1-3.4:Z>z1-3.2;if(!zone||!inP([X,Z],pa))continue;n++;const s=.22+rnd()*.3;add(lower,new THREE.IcosahedronGeometry(s,1).scale(1,1.2,1).translate(X,LOW+s*.8,Z),M.plant)}}
  else{bx(lower,cx-.6,LOW+.1,-6,cx+.1,LOW+.5,-3.2,M.cloth);bx(lower,cx+.5,LOW+.1,-5.2,cx+1.2,LOW+.38,-3.9,M.wood)}
 }
 const li=new THREE.PointLight(0xffb066,0,16,1.5);li.position.set(.2,2.5,-23);upper.add(li);const l2=new THREE.PointLight(0xffb066,0,12,1.5);l2.position.set(.8,2.4,-13);const l3=new THREE.PointLight(0xffb066,0,12,1.5);l3.position.set(7.6,2.4,8.5);upper.add(l2,l3);lights.push(li,l2,l3);
 // ---------- trees and shrubs
 const blob=(n,s)=>{const gs=[];for(let i=0;i<n;i++){let g=new THREE.IcosahedronGeometry(s*(.55+rnd()*.4),n>3?2:1);g.deleteAttribute('normal');g.deleteAttribute('uv');g=mergeVertices(g);const p=g.attributes.position;for(let k=0;k<p.count;k++){const v=V(p.getX(k),p.getY(k),p.getZ(k)),f=1+.16*Math.sin(v.x*7+i)*Math.sin(v.y*6+i*2)*Math.sin(v.z*7)+.08*Math.sin(v.x*17)*Math.sin(v.z*19+v.y*13);p.setXYZ(k,v.x*f,v.y*f*.8,v.z*f)}g.translate((rnd()-.5)*s*1.5,(rnd()-.3)*s*.7,(rnd()-.5)*s*1.5);gs.push(g)}const g=mergeGeometries(gs);g.computeVertexNormals();return g};
 const all=[G.terrace,...Object.values(G.patios),...Object.values(G.rooms).map(r=>[[r.x0,r.z0],[r.x1,r.z0],[r.x1,r.z1],[r.x0,r.z1]])].map(p=>grow(p,1));
 const feet=Object.values(G.opt).filter(o=>o.foot).map(o=>o.foot),PK=new Set([...pub,...b64(G.opt.now.paint,Int32Array)]),cell=(x,z)=>{let i=0,j=0;while(i<nx-2&&T.xs[i+1]<x)i++;while(j<nz-2&&T.zs[j+1]<z)j++;return j*nx+i};
 const free=(x,z)=>!all.some(p=>inP([x,z],p))&&!feet.some(p=>inP([x,z],p))&&!PK.has(cell(x,z))&&!(x>-14&&x<66&&z<-80&&z>-135);
 // keep the valley side of every patio open
 const view=(x,z)=>Object.entries(G.patios).some(([k,p])=>{const f=G.rooms[k].face;let a=1e9,b=-1e9,c=1e9,d=-1e9;p.forEach(q=>{a=Math.min(a,q[0]);b=Math.max(b,q[0]);c=Math.min(c,q[1]);d=Math.max(d,q[1])});return f==='n'?x>a-1&&x<b+1&&z<c+2&&z>c-16:z>c-1&&z<d+1&&(f==='e'?x>b-2&&x<b+16:x<a+2&&x>a-16)});
 const fm=()=>new THREE.MeshStandardMaterial({color:0xffffff,roughness:1});
 const moving=[];const inst=(g,list)=>{const m=new THREE.InstancedMesh(g,fm(),list.length),o=new THREE.Object3D(),cc=new THREE.Color();list.forEach((t,i)=>{o.position.set(t[0],t[1],t[2]);o.rotation.set(0,rnd()*6.3,0);o.scale.set(t[3],t[3]*(.8+rnd()*.4),t[3]);o.updateMatrix();m.setMatrixAt(i,o.matrix);moving.push([m,i,o.matrix.clone(),cell(t[0],t[2])]);cc.setHSL(.19+rnd()*.085,.34+rnd()*.2,.13+rnd()*.12);m.setColorAt(i,cc)});m.castShadow=m.receiveShadow=true;veg.add(m)};
 const S=[[],[],[]],Tt=[[],[]],tr=[];
 for(let i=0;i<8500;i++){const a=rnd()*6.283,R=14+Math.pow(rnd(),.8)*110,x=Math.cos(a)*R,z=Math.sin(a)*R*1.15;if(!free(x,z))continue;const y=hAt(x,z);if(y>-1.2&&rnd()>.12)continue;const s=.3+rnd()*.75;S[i%3].push([x,y+s*.25,z,s])}
 for(let i=0;i<4200;i++){const a=rnd()*6.283,R=26+Math.pow(rnd(),.7)*330,x=Math.cos(a)*R,z=Math.sin(a)*R*1.1;if(!free(x,z)||R<75&&(view(x,z)||rnd()>.3))continue;const y=hAt(x,z);if(y>-5)continue;const s=1.3+rnd()*2.1;Tt[i%2].push([x,y+s*1.5,z,s]);if(R<120)tr.push([x,y,z,s])}
 S.forEach(l=>inst(blob(2,.85),l));Tt.forEach(l=>inst(blob(5,1),l));
 {const m=new THREE.InstancedMesh(new THREE.CylinderGeometry(.08,.13,1.6,6).translate(0,.8,0),new THREE.MeshStandardMaterial({color:0x4b3a2a}),tr.length),o=new THREE.Object3D();tr.forEach((t,i)=>{o.position.set(t[0],t[1]-.2,t[2]);o.scale.setScalar(t[3]);o.updateMatrix();m.setMatrixAt(i,o.matrix);moving.push([m,i,o.matrix.clone(),cell(t[0],t[2])])});m.castShadow=true;veg.add(m)}
 let moved=[];const settle=(f,C2)=>{const mm=new THREE.Matrix4(),hit=new Set();for(const q of moved){q[0].setMatrixAt(q[1],q[2]);hit.add(q[0])}moved=[];for(const q of moving){const k=q[3],dy=f[k*3+1]-full[k*3+1];if(Math.abs(dy)<.04&&!C2.has(k))continue;mm.copy(q[2]);if(C2.has(k))mm.scale(new THREE.Vector3(0,0,0));else mm.elements[13]+=dy;q[0].setMatrixAt(q[1],mm);hit.add(q[0]);moved.push(q)}hit.forEach(m=>m.instanceMatrix.needsUpdate=true)};
 // ---------- light
 const sun=new THREE.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);Object.assign(sun.shadow.camera,{left:-52,right:52,top:52,bottom:-52,near:10,far:400});sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;scene.add(sun,sun.target);
 const hemi=new THREE.HemisphereLight(0xdfe8f2,0x5d5a3c,1);scene.add(hemi);
 const sky=new Sky();sky.scale.setScalar(9000);scene.add(sky);
 const api={scene,upper,lower,veg,ground,sky,sun,M,G,
  time(d,renderer){const dusk=d==='dusk',s=dusk?V(-.9,.17,.42):V(.55,.72,.42);s.normalize();sun.position.copy(s).multiplyScalar(180);sun.color.set(dusk?0xffa262:0xfff3df);sun.intensity=dusk?2.6:3.3;hemi.intensity=dusk?1.7:1;hemi.color.set(dusk?0x9aa6d6:0xdde6ee);
   const q=sky.material.uniforms;q.turbidity.value=dusk?5:3;q.rayleigh.value=dusk?2.2:.9;q.mieCoefficient.value=.004;q.mieDirectionalG.value=.8;q.sunPosition.value.copy(s);
   scene.fog=new THREE.FogExp2(dusk?0xb79a94:0xbccfdc,dusk?.00034:.00036);lights.forEach(l=>l.intensity=dusk?26:3);M.warm.emissiveIntensity=dusk?.75:.18;renderer.toneMappingExposure=dusk?.85:.68;
   const pm=new THREE.PMREMGenerator(renderer),es=new THREE.Scene(),s2=new Sky();s2.scale.setScalar(900);for(const k in q)if(s2.material.uniforms[k]&&q[k].value!==undefined)s2.material.uniforms[k].value=q[k].value;es.add(s2);scene.environment=pm.fromScene(es,0,1,2000).texture;scene.environmentIntensity=dusk?.35:.28;pm.dispose()},
  // ---------- road options: each one is a patch over the untouched ground, built on first use
  road(name){cur=name;for(const k in grp)grp[k].visible=k===name;const f=full.slice(),c=colF.slice(),o=G.opt[name],paved=new Set();
   if(o&&o.paint)for(const k of b64(o.paint,Int32Array)){const v=.9+rnd()*.2;c.set([.42*v,.31*v,.20*v],k*3)}
   if(o&&o.i){const I=b64(o.i,Int32Array),H2=b64(o.h,Int16Array),C=b64(o.c,Uint8Array);I.forEach((k,n)=>{f[k*3+1]=H2[n]/40;const v=.88+rnd()*.24;if(C[n]===1)c.set([.36*v,.31*v,.25*v],k*3);else if(C[n]===3)c.set([.17*v,.23*v,.085*v],k*3);else if(C[n]===2)paved.add(k)});if(!grp[name])grp[name]=mkRoad(o)}
   now=[f,c,o&&o.drop];settle(f,paved);paint()},
  cut(on){cutOn=on;upper.visible=!on;paint()}};
 let cutOn=false,cur='none',now=[full,colF,null];const grp={};
 const paint=()=>{const[f,c,d]=now,P=tg.attributes.position.array,Q=tg.attributes.color.array;P.set(f);Q.set(c);if(cutOn)for(let k=0;k<nx*nz;k++)if(P[k*3+1]>LOW-.15){P[k*3+1]=LOW-.15;Q.set([.30,.20,.12],k*3)}
  tg.setIndex(mkIdx(d));tg.attributes.position.needsUpdate=tg.attributes.color.needsUpdate=true;tg.computeVertexNormals()};
 function mkRoad(o){const g=new THREE.Group();scene.add(g);
  const strip=(p,w,dy,m)=>{const V3=[];for(let i=0;i<p.length;i++){const a=p[Math.max(i-1,0)],b=p[Math.min(i+1,p.length-1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx_=-(b[1]-a[1])/l,nz_=(b[0]-a[0])/l;V3.push([p[i][0]-nx_*w,p[i][2]+dy,p[i][1]-nz_*w],[p[i][0]+nx_*w,p[i][2]+dy,p[i][1]+nz_*w])}
   const q=[];for(let i=0;i<p.length-1;i++){const a=V3[2*i],b=V3[2*i+1],c=V3[2*i+2],d=V3[2*i+3];q.push(...a,...b,...c,...b,...d,...c)}const G_=new THREE.BufferGeometry();G_.setAttribute('position',new THREE.BufferAttribute(new Float32Array(q),3));const mm=m.clone();mm.side=2;return add(g,G_,mm,{cast:false})};
  if(!o.lip)o.roads.forEach((r,i)=>{strip(r.p,r.w,i?.0:.02,M.road)});
  if(o.lip){softGarage(g,o)}
  else if(o.court){const[a,b,c,d,y]=o.court;bx(g,a,y-.3,b,c,y+.01,d,M.deck,{cast:false})}
  if(o.garage){const[a,b,c,d,s]=o.garage,y=o.court[4],H=3,n=5,N=s==='n';
   bx(g,a,y-.2,b,c,y+.03,d,M.conc);if(N){bx(g,a-.3,y,b,a,y+H,d,M.stone);bx(g,c,y,b,c+.3,y+H,d,M.stone);bx(g,a,y,d-.2,c,y+H,d,M.warm)}else{bx(g,a,y,b-.3,c,y+H,b,M.stone);bx(g,a,y,d,c,y+H,d+.3,M.stone);bx(g,c-.2,y,b,c,y+H,d,M.warm)}
   bx(g,a-.3,y+H,b-(N?1:.3),c+.3,y+H+.4,d+.3,M.conc);if(!N)bx(g,a-1,y+H,b-.3,a,y+H+.4,d+.3,M.conc);
   // stone wall above the opening, up to the hillside
   let top=-99;for(let i=0;i<=8;i++){const t=i/8;top=Math.max(top,N?hAt(a+(c-a)*t,b+.8):hAt(a+.8,b+(d-b)*t))}top=Math.max(top+.25,y+H+.7);
   if(N)bx(g,a-.3,y+H+.4,b-.15,c+.3,top,b+.6,M.stone);else bx(g,a-.15,y+H+.4,b-.3,a+.6,top,d+.3,M.stone);
   const step=(N?c-a:d-b)/n;for(let i=1;i<n;i++)if(i===2||i===4){const t=(N?a:b)+step*i;N?bx(g,t-.15,y,b,t+.15,y+H,b+.3,M.conc):bx(g,a,y,t-.15,a+.3,y+H,t+.15,M.conc)}
   const cl=[0x2b2d30,0x8f2a22,0xd9d6cf,0x33506b];[0,1,2,4].forEach((i,k)=>{const t=(N?a:b)+step*(i+.5),m=new THREE.MeshStandardMaterial({color:cl[k],roughness:.35,metalness:.3}),e=N?b+.6:a+.6;car(g,N?t:e+2.3,y+.03,N?e+2.3:t,N?-Math.PI/2:0,m)});
   const L=new THREE.PointLight(0xffd9a0,14,16,1.5);L.position.set((a+c)/2,y+2.6,(b+d)/2);g.add(L)}
  else if(o.court&&o===G.opt.truck){const[a,b,c,d,y]=o.court;truck(g,a+7.2,y,d-6.8,-Math.PI/2);const pile=(x,z,w,h,l,m)=>bx(g,x,y,z,x+w,y+h,z+l,m);pile(a+1,d-3,2.4,1.1,1.6,M.stone);pile(a+1,d-5.4,2.4,.7,1.6,M.wood);pile(a+1,d-7.6,3,.4,1.4,M.steel)}
  if(o===G.opt.truck||o===G.opt.garage||o===G.opt.high||o===G.opt.near||o===G.opt.soft){const p=o.roads[0].p,i=Math.round(p.length*.42),a=p[i],b=p[i+1],h=Math.atan2(b[1]-a[1],b[0]-a[0]);(o===G.opt.truck?truck:(q,x,y,z,r)=>car(q,x,y,z,r,new THREE.MeshStandardMaterial({color:0xe8e6e0,roughness:.35,metalness:.3})))(g,a[0],a[2]+.05,a[1],h)}
  for(const r of o.rail){const[x0,z0,y0,x1,z1,y1]=r,L=Math.hypot(x1-x0,z1-z0),t=Math.atan2(z1-z0,x1-x0);add(g,new THREE.BoxGeometry(.1,.9,.1).translate(x0,y0+.45,z0),M.steel);for(const e of[.5,.85])add(g,new THREE.BoxGeometry(L+.05,.12,.06).rotateZ(Math.atan2(y1-y0,L)).rotateY(-t).translate((x0+x1)/2,(y0+y1)/2+e,(z0+z1)/2),M.wood)}
  return g}
 function mesh3(g,tri,m){const G_=new THREE.BufferGeometry();G_.setAttribute('position',new THREE.BufferAttribute(new Float32Array(tri.flat()),3));const mm=m.clone();mm.side=2;return add(g,G_,mm)}
 function softGarage(g,o){const y=o.court[4],L=o.lip.p,[a,b,c,d]=o.lip.box,N=L.length,quad=(T_,A,B,C_,D)=>T_.push(A,B,C_,A,C_,D);
  const P=o.pave.v;mesh3(g,o.pave.t.flatMap(t=>t.map(i=>[P[i][0],P[i][2]+.01,P[i][1]])),M.deck);
  slab(g,o.lip.und,y+.04,.25,M.deck);
  const off=(i,w)=>{const p=L[Math.max(i-1,0)],q=L[Math.min(i+1,N-1)],l=Math.hypot(q[0]-p[0],q[1]-p[1]);return[L[i][0]+(q[1]-p[1])/l*w,L[i][1]-(q[0]-p[0])/l*w]};
  // slim concrete arch: raised lip in front, vaulted ceiling behind, gravel drain and grass on top
  const lip=[],vault=[],grav=[],turf=[];
  for(let i=0;i<N-1;i++){const f=(k,w,h)=>{const q=off(k,w);return[q[0],h,q[1]]},t0=L[i][2],t1=L[i+1][2],u0=L[i][3],u1=L[i+1][3],k=i+1;
   quad(lip,f(i,.4,u0),f(k,.4,u1),f(k,.4,t1),f(i,.4,t0));quad(lip,f(i,.4,t0),f(k,.4,t1),f(k,.12,t1),f(i,.12,t0));quad(lip,f(i,.12,t0),f(k,.12,t1),f(k,.12,t1-.4),f(i,.12,t0-.4));quad(lip,f(i,-.2,u0),f(k,-.2,u1),f(k,.4,u1),f(i,.4,u0));
   quad(grav,f(i,.13,t0-.2),f(k,.13,t1-.2),f(k,-.4,t1-.2),f(i,-.4,t0-.2));quad(turf,f(i,-.4,t0-.2),f(k,-.4,t1-.2),f(k,-1.25,t1+.38),f(i,-1.25,t0+.38));
   quad(vault,[L[i][0],u0,L[i][1]],[L[k][0],u1,L[k][1]],[L[k][0],u1,d],[L[i][0],u0,d])}
  mesh3(g,lip,M.conc);mesh3(g,vault,M.white);mesh3(g,grav,M.path);mesh3(g,turf,M.turf);
  const sd=[];o.lip.sides.forEach((s,n)=>{const m=n?1:-1;for(let i=0;i<s.length-1;i++){const e=k=>{const p=s[Math.max(k-1,0)],q=s[Math.min(k+1,s.length-1)],l=Math.hypot(q[0]-p[0],q[1]-p[1]);return[s[k][0]-m*(q[1]-p[1])/l*.6,s[k][1]+m*(q[0]-p[0])/l*.6]},A=s[i],B=s[i+1],C=e(i),D=e(i+1),h=y+2.85;
   quad(sd,[A[0],y,A[1]],[B[0],y,B[1]],[B[0],h,B[1]],[A[0],h,A[1]]);quad(sd,[A[0],h,A[1]],[B[0],h,B[1]],[D[0],h,D[1]],[C[0],h,C[1]]);quad(sd,[C[0],y,C[1]],[D[0],y,D[1]],[D[0],h,D[1]],[C[0],h,C[1]])}});mesh3(g,sd,M.stone);
  const bk=new THREE.Shape([new THREE.Vector2(a,y),...L.map(q=>new THREE.Vector2(q[0],q[3])),new THREE.Vector2(c,y)]);add(g,new THREE.ExtrudeGeometry(bk,{depth:.2,bevelEnabled:false}).translate(0,0,d-.2),M.warm);
  for(const t of[.345,.655]){const i=Math.round(t*(N-1));add(g,new THREE.CylinderGeometry(.17,.17,L[i][3]-y,16).translate(L[i][0],(y+L[i][3])/2,b+.1),M.conc)}
  // stone wall that sweeps down from the arch, with the same concrete edge on top
  const W=o.toe,near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<.1,hs=W.map((w,i)=>{const A=W[i-1],B=W[i+1];return[A&&near([A[2],A[3]],[w[0],w[1]])?(A[6]+w[6])/2:w[6],B&&near([w[2],w[3]],[B[0],B[1]])?(B[6]+w[6])/2:w[6]]}),st=[],cp=[];
  W.forEach(([x0,z0,x1,z1,y0,y1,,nx_,nz_,dp=.6],i)=>{const[h0,h1]=hs[i],nn=(w)=>{let a=nx_,b=nz_;if(w){a+=w[7];b+=w[8]}const l=Math.hypot(a,b)||1;return[a/l,b/l]},pv=W[i-1],nx=W[i+1],n0=nn(pv&&near([pv[2],pv[3]],[x0,z0])&&pv),n1=nn(nx&&near([x1,z1],[nx[0],nx[1]])&&nx),q=(e,w,h)=>e?[x1+n1[0]*w,y1+h,z1+n1[1]*w]:[x0+n0[0]*w,y0+h,z0+n0[1]*w],bk=dp>.7?.02:.7;quad(st,q(0,0,-.3),q(1,0,-.3),q(1,0,h1),q(0,0,h0));
   quad(cp,q(0,-.08,h0),q(1,-.08,h1),q(1,-.08,h1+.2),q(0,-.08,h0+.2));quad(cp,q(0,-.08,h0+.2),q(1,-.08,h1+.2),q(1,.45,h1+.2),q(0,.45,h0+.2));quad(cp,q(0,.45,h0+.2),q(1,.45,h1+.2),q(1,.45,h1-bk),q(0,.45,h0-bk));if(dp>.7)quad(st,q(0,.44,h0+.02),q(1,.44,h1+.02),q(1,.44,-dp),q(0,.44,-dp))});
  mesh3(g,st,M.stone);mesh3(g,cp,M.conc);
  const cl=[0x2b2d30,0x8f2a22,0xd9d6cf,0x33506b],step=(c-a)/5;[0,1,2,3].forEach((i,k)=>car(g,a+step*(i+.5),y+.04,b+2.9,-Math.PI/2,new THREE.MeshStandardMaterial({color:cl[k],roughness:.35,metalness:.3})));
  const li=new THREE.PointLight(0xffd9a0,14,16,1.5);li.position.set((a+c)/2,y+2.5,(b+d)/2);g.add(li);
  const scat=(q,l,mt,fn)=>{const m=new THREE.InstancedMesh(q,mt,l.length),ob=new THREE.Object3D(),cc=new THREE.Color();l.forEach((t,i)=>{fn(ob,cc,t);ob.updateMatrix();m.setMatrixAt(i,ob.matrix);m.setColorAt(i,cc)});m.receiveShadow=true;g.add(m);return m};
  [0,1].forEach(n=>scat(blob(2,.85),o.plants.filter((_,i)=>i%2===n),fm(),(ob,cc,t)=>{ob.position.set(t[0],t[2],t[1]);ob.rotation.set(0,rnd()*6.3,0);ob.scale.set(t[3],t[3]*(.8+rnd()*.4),t[3]);cc.setHSL(.19+rnd()*.085,.34+rnd()*.2,.13+rnd()*.12)}).castShadow=true);
  const rk=new THREE.MeshStandardMaterial({color:0x8a7f6d,roughness:1,flatShading:true});for(const[x,z,yy,t]of o.rocks){const q=mergeVertices((()=>{const g0=new THREE.IcosahedronGeometry(1,1);g0.deleteAttribute('normal');g0.deleteAttribute('uv');return g0})()),v=q.attributes.position;for(let i=0;i<v.count;i++){const f=.78+rnd()*.4;v.setXYZ(i,v.getX(i)*f,v.getY(i)*f,v.getZ(i)*f)}
   q.scale(.3+rnd()*.22,.28+t*.42,.3+rnd()*.12).rotateY(rnd()*3).translate(x,yy+t*.45,z+rnd()*.16);const c0=rk.clone();c0.color.offsetHSL(0,0,(rnd()-.5)*.1);add(g,q,c0)}}
 const put=(g,x,y,z,r,parts)=>parts.forEach(([a,b,c,d,e,f,m])=>add(g,new THREE.BoxGeometry(d,e,f).translate(a,b+e/2,c).rotateY(-r).translate(x,y,z),m));
 function car(g,x,y,z,r,m){put(g,x,y,z,r,[[0,.45,0,4.9,.55,1.85,m],[-.2,1,0,2.8,.6,1.65,M.dark],[-.2,1.6,0,2.5,.06,1.6,m],[1.5,.05,0,.7,.6,1.9,M.steel],[-1.5,.05,0,.7,.6,1.9,M.steel]])}
 function truck(g,x,y,z,r){const w=new THREE.MeshStandardMaterial({color:0xd98a1c,roughness:.5});put(g,x,y,z,r,[[3.3,.6,0,2.2,2.2,2.4,M.white],[4.2,1.6,0,.45,.9,2.2,M.dark],[-1,.8,0,6.2,.3,2.3,M.steel],[-1,1.1,0,6.2,1.5,2.45,w],[3.1,.0,0,1,.95,2.5,M.dark],[-1.4,.0,0,1,.95,2.5,M.dark],[-2.8,.0,0,1,.95,2.5,M.dark]])}
 return api}
export {THREE};
