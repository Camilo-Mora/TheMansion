// BBQ area by the pool, built from the floor plan "BBQ area" (bbq.json): raw concrete frame and chimney,
// black shelves with warm light behind them, concrete bar with a dark top. x = u (east), z = -v (south).
import * as THREE from 'three';
import P from './bbq.json';
const canvas=(n,fn)=>{const c=document.createElement('canvas');c.width=c.height=n;fn(c.getContext('2d'),n);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
export function buildBBQ({upper,add,bx,M}){
 let r=23;const R=()=>(r=r*16807%2147483647)/2147483647;
 // concrete as it comes out of the formwork: soft clouds, small air holes, panel joints every 2.4 x 1.2 m
 const raw=canvas(512,(g,n)=>{const W=[];for(let i=0;i<60;i++){const f=1+Math.floor(R()*R()*18);W.push([Math.round((R()*2-1)*f),Math.round((R()*2-1)*f),R()*6.28,1/(1+f*.35)])}
  const d=g.createImageData(n,n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let s=0;for(const[a,b,p,k]of W)s+=k*Math.cos((a*x+b*y)*2*Math.PI/n+p);const v=s*2.3+(R()-.5)*8,i=(y*n+x)*4;d.data[i]=176+v;d.data[i+1]=168+v;d.data[i+2]=154+v;d.data[i+3]=255}g.putImageData(d,0,0);
  for(let i=0;i<260;i++){g.fillStyle=`rgba(60,56,50,${.15+.3*R()})`;g.beginPath();g.arc(R()*n,R()*n,.5+R()*1.1,0,7);g.fill()}
  g.fillStyle='rgba(60,56,50,.4)';g.fillRect(0,0,n,1.6);g.fillRect(0,n/2,n,1.6);g.fillRect(0,0,1.6,n);
  for(const x of[.12,.38,.62,.88])for(const y of[.13,.37,.63,.87]){g.fillStyle='rgba(50,46,42,.65)';g.beginPath();g.arc(x*n,y*n,2.6,0,7);g.fill()}});raw.repeat.set(1/2.4,1/2.4);
 const conc=new THREE.MeshStandardMaterial({map:raw,roughness:.85}),std=(color,roughness=.6,o={})=>new THREE.MeshStandardMaterial({color,roughness,...o}),
  dark=std(0x34343a,.45),black=std(0x1b1c1e,.45,{metalness:.35}),steel=std(0xb9bcbd,.3,{metalness:.8}),copper=std(0xb06a3c,.35,{metalness:.7}),white=M.white,wood=M.wood,cloth=M.cloth,
  glow=std(0xffd9a0,.8,{emissive:0xffa94a,emissiveIntensity:1.25}),back=std(0xc98f52,.8,{emissive:0xff9a3a,emissiveIntensity:.62}),ember=std(0xff7a20,.8,{emissive:0xff5a10,emissiveIntensity:1.8}),
  oak=std(0xb8966c,.75),leaf=std(0x5f7d5a,.9,{side:2}),roof=new THREE.Group();upper.add(roof);
 const B=(x0,y0,z0,x1,y1,z1)=>new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),C=(rad,h,x,y,z,r2=rad,n=16)=>new THREE.CylinderGeometry(rad,r2,h,n).translate(x,y+h/2,z);
 const put=(o,parts)=>{for(const[g,m]of parts)add(upper,(g.index?g.toNonIndexed():g).rotateY(o.rotationDeg*Math.PI/180).translate(o.u,0,-o.v),m)};
 const all=k=>P.objects.filter(o=>o.kind===k),one=k=>all(k)[0],H=2.7;
 // ---- walls with their doors
 for(const w of P.walls){const a=[w.a.u,-w.a.v],b=[w.b.u,-w.b.v],k=a[0]===b[0]?1:0,lo=Math.min(a[k],b[k])-.075,hi=Math.max(a[k],b[k])+.075,c=a[1-k],L=b[k]-a[k];let e=lo;
  const box=(p,q,y0,y1,t,m)=>k?bx(upper,c-t,y0,p,c+t,y1,q,m):bx(upper,p,y0,c-t,q,y1,c+t,m);
  for(const o of P.openings.filter(o=>o.wallId===w.id)){const m=a[k]+L*o.offsetT,h=o.widthCm/200,y=o.heightCm/100;box(e,m-h,0,H,.075,conc);box(m-h,m+h,y,H,.075,conc);box(m-h,m+h,.02,y-.02,.03,wood);e=m+h}
  box(e,hi,0,H,.075,conc)}
 const bw=P.walls.find(w=>w.id==='bbq-w-back'),zw=-bw.a.v-.075,xl=Math.min(bw.a.u,bw.b.u)-.075,xr=Math.max(bw.a.u,bw.b.u)+.075,mid=one('fp-grill').u,gw=one('fp-grill').widthCm/200;
 // ---- frame: piers and a deep concrete roof edge, wood slats inside
 {const o=one('RoofSlab'),x0=o.u-o.widthCm/200,x1=o.u+o.widthCm/200,z0=-o.v-o.depthCm/200,z1=-o.v+o.depthCm/200,y=o.baseElevationCm/100,t=y+o.heightCm/100;
  for(const c of all('fp-column'))bx(upper,c.u-c.widthCm/200,0,-c.v-c.depthCm/200,c.u+c.widthCm/200,H,-c.v+c.depthCm/200,conc);
  for(const q of[[x0,z0,x1,z0+.4],[x0,z1-.4,x1,z1],[x0,z0+.4,x0+.4,z1-.4],[x1-.4,z0+.4,x1,z1-.4]])bx(roof,q[0],y,q[1],q[2],t,q[3],conc);
  bx(roof,x0+.4,y+.2,z0+.4,x1-.4,t-.08,z1-.4,conc);
  for(let z=z0+.46;z<z1-.5;z+=.16)bx(roof,x0+.4,y+.05,z,x1-.4,y+.2,z+.09,wood);
  for(const q of[[x0+.4,z0+.4,x1-.4,z0+.43],[x0+.4,z0+.4,x0+.43,zw],[x1-.43,z0+.4,x1-.4,zw]])bx(roof,q[0],y+.1,q[1],q[2],y+.13,q[3],glow,{cast:false});
  // chimney tower over the grill
  bx(roof,mid-.85,t-.05,zw-.75,mid+.85,5.4,zw+.65,conc);bx(roof,mid-.6,5.4,zw-.5,mid+.6,5.42,zw+.4,black)}
 // ---- kitchen wall
 const kl=xl+.4,kr=xr-.4,cz=zw-.7;                                       // between the wing walls, which line up with the front piers
 //                                                          // front of the counter
 bx(upper,kl,.8,cz,kr,.9,zw,conc);bx(upper,kl,0,cz+.09,kr,.1,zw,black);bx(upper,kl,.1,cz+.04,kr,.8,zw,black);
 bx(upper,mid-gw,.1,cz-.01,mid+gw,.92,zw,conc);
 for(const[a,b]of[[kl,mid-gw],[mid+gw,kr]])for(let i=0;i<3;i++)bx(upper,a+(b-a)*i/3+.005,.11,cz+.01,a+(b-a)*(i+1)/3-.005,.785,cz+.04,oak);
 bx(upper,mid-gw+.12,.9,cz+.06,mid+gw-.12,.93,zw-.1,black);bx(upper,mid-gw+.16,.925,cz+.1,mid+gw-.16,.94,zw-.14,ember,{cast:false});
 for(let i=0;i<=22;i++){const x=mid-gw+.15+(2*gw-.3)*i/22;bx(upper,x-.006,.985,cz+.08,x+.006,.997,zw-.12,steel)}
 for(const z of[cz+.08,zw-.12])bx(upper,mid-gw+.13,.98,z-.008,mid+gw-.13,1,z+.008,steel);for(const x of[mid-gw+.13,mid+gw-.13])for(const z of[cz+.08,zw-.12])bx(upper,x-.01,.92,z-.01,x+.01,1,z+.01,steel);
 bx(upper,mid-gw,.94,zw-.02,mid+gw,1.95,zw-.001,black);
 bx(upper,mid-.85,1.95,zw-.62,mid+.85,H,zw,conc);bx(upper,mid-.7,1.94,zw-.55,mid+.7,1.952,zw-.06,black);  // hood
 // shelves on both sides: concrete dividers, warm light behind, black shelves
 const bottle=(x,y,z)=>{const s=.85+R()*.3,c=[0x1d2a1c,0x2a1a10,0x15181c,0x6b3d16,0x3a4a2a][Math.floor(R()*5)],m=bm[c]??=std(c,.2);add(upper,C(.034,.17*s,x,y,z,.034,10),m);add(upper,C(.013,.09*s,x,y+.17*s,z,.03,10),m)},bm={};
 const stv=one('Stove');
 for(const[a,b]of[[kl,mid-.85],[mid+.85,kr]]){const p=a,q=b;
  bx(upper,p,1.62,zw-.02,q,H,zw-.001,back,{cast:false});
  for(const y of[1.62,1.98,2.34]){bx(upper,p,y,zw-.3,q,y+.035,zw-.045,black);bx(upper,p+.02,y+.035,zw-.045,q-.02,y+.05,zw-.022,glow,{cast:false});
   for(let x=p+.09;x<q-.06;x+=.085+R()*.05){if(R()<.16){x+=.12;continue}
    if(Math.abs(x-stv.u)<.55&&y<1.9){add(upper,C(.085,.05,x+.03,y+.035,zw-.17,.05),R()<.5?white:black);x+=.13}   // only plates and bowls above the gas stove
    else bottle(x,y+.035,zw-.17-R()*.05)}}}
 {const s=one('SinkCounter').u;bx(upper,s-.3,.9,cz+.14,s+.3,.905,cz+.55,black);add(upper,C(.014,.32,s,.9,cz+.62),black);bx(upper,s-.012,1.2,cz+.42,s+.012,1.224,cz+.62,black);
  const x=stv.u;bx(upper,x-.4,.9,cz+.08,x+.4,.915,cz+.6,black);for(const i of[-.22,.22])for(const j of[.2,.46])add(upper,C(.09,.02,x+i,.915,cz+j),steel);add(upper,C(.13,.16,x-.22,.935,cz+.46),dark)}
 // ---- bar: concrete, dark top that floats over a line of light, copper foot rail
 const bar=P.objects.find(o=>o.kind==='fp-counter'&&o.widthCm>400);
 {const x0=bar.u-bar.widthCm/200,x1=bar.u+bar.widthCm/200,z0=-bar.v-bar.depthCm/200,z1=-bar.v+bar.depthCm/200,h=(bar.heightCm||105)/100;
  bx(upper,x0+.14,0,z0+.28,x1-.14,h-.09,z1-.02,conc);bx(upper,x0,h-.08,z0,x1,h,z1,dark);bx(upper,x0+.12,h-.125,z0+.245,x1-.12,h-.085,z0+.28,glow,{cast:false});
  add(upper,new THREE.CylinderGeometry(.018,.018,x1-x0-.3,10).rotateZ(Math.PI/2).translate(bar.u,.2,z0+.16),copper);for(let i=0;i<5;i++){const x=x0+.3+(x1-x0-.6)*i/4;bx(upper,x-.01,.19,z0+.16,x+.01,.21,z0+.28,copper)}
  for(const[i,dx]of[[0,-1.6],[1,-1.47],[2,-1.34],[3,-1.2]])bottle(bar.u+dx,h,z1-.2);for(let i=0;i<4;i++)add(upper,C(.13,.012,bar.u+1.5,h+i*.014,z1-.28),white);
  // woven lamp
  add(roof,new THREE.IcosahedronGeometry(.27,2).toNonIndexed().translate(bar.u,2.02,(z0+z1)/2),std(0xd9a860,.9,{emissive:0xffb060,emissiveIntensity:.55,wireframe:true}),{cast:false});add(roof,new THREE.SphereGeometry(.1,14,10).translate(bar.u,2.02,(z0+z1)/2),glow,{cast:false});bx(roof,bar.u-.006,2.29,(z0+z1)/2-.006,bar.u+.006,2.8,(z0+z1)/2+.006,black)}
 // ---- furniture
 for(const o of P.objects){const w=(o.widthCm||0)/200,d=(o.depthCm||0)/200;switch(o.kind){
  case'fp-stool':{const g=[[B(-.2,.72,-.19,.2,.77,.2),black],[B(-.19,.77,-.21,.19,.95,-.17),black],[B(-.21,.77,-.2,-.18,.88,.06),black],[B(.18,.77,-.2,.21,.88,.06),black]];
   for(const x of[-.17,.17]){for(const z of[-.17,.17])g.push([B(x-.009,0,z-.009,x+.009,.72,z+.009),black]);g.push([B(x-.009,0,-.17,x+.009,.018,.17),black])}g.push([B(-.17,.26,.161,.17,.278,.179),black]);put(o,g);break}
  case'Sofa':case'Armchair':{const W=w||.475,D=d||.45;put(o,[[B(-W,.24,-D,W,.42,D),cloth],[B(-W,.42,-D,W,.8,-D+.2),cloth],[B(-W,.42,-D,-W+.13,.6,D),cloth],[B(W-.13,.42,-D,W,.6,D),cloth],...[[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,z])=>[B(x*(W-.05)-.02,0,z*(D-.05)-.02,x*(W-.05)+.02,.24,z*(D-.05)+.02),black])]);break}
  case'CoffeeTable':put(o,[[B(-w,.06,-d,w,.36,d),wood]]);break;
  case'fp-planter':{const g=[[B(-w,0,-d,w,.62,d),conc],[B(-w+.05,.6,-d+.05,w-.05,.63,d-.05),M.plant]];
   for(let i=0;i<3;i++){const cx=-w+2*w*(i+.5)/3;for(let j=0;j<13;j++){const a=j*2.4+i,t=.18+.055*j,l=.62-.012*j;g.push([new THREE.ConeGeometry(.05,l,4).toNonIndexed().scale(1,1,.35).translate(0,l/2,0).rotateX(Math.min(t,.95)).rotateY(a).translate(cx,.6,0),leaf])}}put(o,g);break}
  case'Toilet':put(o,[[B(-.2,0,-.33,.2,.85,-.15),white],[B(-.19,0,-.15,.19,.42,.33),white]]);break;
  case'Vanity':put(o,[[B(-w,.6,-d,w,.85,d),conc]]);break;
  case'fp-bench':put(o,[[B(-w,.38,-d,w,.45,d),wood]]);break;
  case'Freezer':put(o,[[B(-.45,0,-.37,.45,1.9,.37),black]]);break;
  case'Shower':{const out=o.u<xl;if(out){bx(upper,o.u-w,.004,-o.v-d,xl,.02,-o.v+d,dark);bx(upper,xl-.05,.9,-o.v-.012,xl-.026,2.25,-o.v+.012,steel);bx(upper,xl-.42,2.23,-o.v-.012,xl-.026,2.254,-o.v+.012,steel);add(upper,C(.12,.02,xl-.42,2.2,-o.v),steel)}else bx(upper,o.u-w,.004,-o.v-d,o.u+w,.02,-o.v+d,dark)}}}
 return{roof}}
