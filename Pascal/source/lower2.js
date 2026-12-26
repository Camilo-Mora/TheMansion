// New lower floor, halfway between the garage and the main floor, from the floor plan "Lower - main bedroom beside garage".
// lower2.json holds the walls, doors, furniture, floors and patio walls of that plan and the ground around them. x = east, z = south, metres.
// SUITE is the main bedroom: it stands turned toward the valley, set into the hill under a flat roof with grass. First sizes, not engineered.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import D from './lower2.json';
export const LOW2=D.low;
// at: middle of the bedroom glass (east, south). az: where the glass looks, degrees from north. x0,x1,back: outer faces of the room, measured to the right and outward from that point.
// over: roof beyond the glass. half: half width of the terrace. ceil: ceiling at the back wall, falling 2 % to the front. slab, layers, soil: thickness of the roof
export const SUITE={at:[-24.25,-28.75],az:305,x0:-2.82,x1:8.31,back:-5.39,over:3.12,half:3.2,wall:.4,ceil:2.97,fall:.02,slab:.35,layers:.10,soil:.30};
const A=SUITE.az*Math.PI/180,OUTX=Math.sin(A),OUTZ=-Math.cos(A),RX=Math.cos(A),RZ=Math.sin(A);
export const toWorld=(x,y)=>[SUITE.at[0]+RX*x+OUTX*y,SUITE.at[1]+RZ*x+OUTZ*y];                     // x: to the right looking out, y: outward from the glass
export const toRoom=(X,Z)=>{const a=X-SUITE.at[0],b=Z-SUITE.at[1];return[a*RX+b*RZ,a*OUTX+b*OUTZ]};
const under=y=>LOW2+SUITE.ceil-(y-SUITE.back-.25)*SUITE.fall,roofTop=y=>under(y)+SUITE.slab+SUITE.layers+SUITE.soil;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),gap=(x,y,a,b,c,d)=>Math.hypot(Math.max(a-x,0,x-b),Math.max(c-y,0,y-d));
const onTerrace=(x,y,m=0)=>y>0&&(Math.abs(x)<SUITE.half+m&&y<=SUITE.over||y>SUITE.over-.05&&(x/(SUITE.half+m))**2+((y-SUITE.over)/(1.48+m))**2<1);
// ground around the main bedroom: g is the ground without it. The grass runs from the roof down to the slope on both sides; terrace and planting are cut in front
export function shape(X,Z,g){const S=SUITE,[x,y]=toRoom(X,Z);if(x<-19||x>24||y<-16||y>14)return g;
 const W=S.half+S.wall,d=Math.min(gap(x,y,S.x0,S.x1,S.back,.12),gap(x,y,-W,0,-1,.12));let h=-99;
 if(d<12){if(y<=.12||x<-W)h=roofTop(clamp(y,S.back,.1))-.02-Math.max(d-.25,0)/1.7-Math.max(y-.1,0)*.95;else if(x>S.x1)h=roofTop(0)-.02-(x-S.x1)/1.7-(y-.1)*1.45}
 let r=g;if(h>-90){const k=.35,e=Math.abs(g-h);r=Math.max(g,h)+(e<k?(k-e)*(k-e)/(4*k):0)}
 if(x>S.x0+.3&&x<S.x1-.3&&y>S.back+.3&&y<=.1)r=roofTop(y)-.16;
 else if(x>S.x0-.05&&x<S.x1-.05&&y>S.back&&y<=.1)r=roofTop(y)-.03;
 else if(x>-W&&x<W&&y>.1&&y<S.over-.02)r=LOW2-.45;           // under the roof grass, and under the terrace
 else if(onTerrace(x,y,.05))r=Math.min(r,LOW2-.45);
 else if(x>W-.05&&x<=S.x1&&y>.1&&y<1.75)r=LOW2+.5-.12*y;
 if(x>S.x1-.02&&x<S.x1+.34&&y>-.12&&y<2.75)r-=.32;                                        // under the sloping side wall
 return r}
// true where the ground lies hidden under the roof grass
export const under_=(X,Z)=>{const[x,y]=toRoom(X,Z);return x>SUITE.x0-.1&&x<SUITE.x1+.1&&y>SUITE.back-.1&&y<.2};
// how far a point lies inside the fine grid
export const inset=(X,Z)=>{const[x,y]=toRoom(X,Z);return Math.min(x+12,17.5-x,y+9.5,9.5-y)};
// cells of the ground that get the fine grid
export const near=(X,Z)=>inset(X,Z)>0;
// plants are taken out of the rooms and out of the view from the bed
export const clear=(X,Z,top)=>{const[x,y]=toRoom(X,Z);if(gap(x,y,-4.4,9,-5.6,4.9)<.4)return true;const r=Math.hypot(x,y+4.5);return y>2&&r<150&&Math.abs(Math.atan2(x,y+4.5)+.12)<.75&&top>LOW2+.75-.045*r};
export function buildLower2({lower,upper,add,slab,ribbon,M,lounger,lights,b64}){
 const L=LOW2,CE=L+2.8,parts=new Map();
 // boxes are collected per group and material and merged once
 const keep=(grp,m,g,o)=>{const k=grp.uuid+m.uuid+(o?'n':'');if(!parts.has(k))parts.set(k,[grp,m,[],o]);g=g.index?g.toNonIndexed():g;for(const a of Object.keys(g.attributes))if(a!=='position'&&a!=='normal')g.deleteAttribute(a);parts.get(k)[2].push(g)};
 const B=(x0,y0,z0,x1,y1,z1)=>new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
 const oak=new THREE.MeshStandardMaterial({map:M.wood.map,color:0xd8b48c,roughness:.75}),glow=new THREE.MeshStandardMaterial({color:0xffe0b0,emissive:0xffb868,emissiveIntensity:1.4}),inner=new THREE.MeshStandardMaterial({color:0xd8cbb4,roughness:.95}),throwM=new THREE.MeshStandardMaterial({color:0x7a4a2c,roughness:1}),grey=new THREE.MeshStandardMaterial({map:M.deck.map,color:0xdedad2,roughness:.8});
 // ---- floors and ceilings
 for(const f of D.faces){slab(lower,f.p,L+(f.k==='hall'?0:.012),.14,f.k==='room'?oak:f.k==='suite'?grey:f.k==='wet'?M.deck:M.path,[],{cast:false});
  const open=f.p.every(q=>q[1]>-17.2&&q[1]<-12.7&&q[0]>-1.9&&q[0]<2.4);              // stairs and lift stay open above
  if(f.k!=='suite'&&!open)slab(upper,f.p,CE+.25,.25,f.p.every(q=>q[1]<-32.5)?M.conc:inner)}
 // ---- walls with their openings
 const T=new Set();const run=(w)=>{const[ax,az,bx,bz,t,h0,kind,ops]=w,len=Math.hypot(bx-ax,bz-az),an=-Math.atan2(bz-az,bx-ax),H=kind==='s'&&h0>2?2.9:h0;
  const at=(grp,m,s0,s1,y0,y1,r0,r1,o)=>{if(s1-s0>.004&&y1-y0>.004)keep(grp,m,B(s0,y0,r0,s1,y1,r1).rotateY(an).translate(ax,L,az),o)};
  if(h0<1.5){at(lower,M.conc,-.02,len+.02,-1.9,.1,-.1,.1);at(lower,M.steel,0,len,1.07,1.1,-.03,.03);const n=Math.max(1,Math.round(len/.11));for(let i=0;i<n;i++)at(lower,M.steel,(i+.5)*len/n-.006,(i+.5)*len/n+.006,.1,1.08,-.006,.006);return}      // rail
  const stone=kind==='s'&&t>.35,m=stone||az<-32.5&&bz<-32.5&&ax>-4.2&&bx>-4.2&&kind!=='s'||ax>-4.2&&ax===bx&&Math.min(az,bz)<-34&&kind!=='s'?M.stone:kind==='s'?inner:M.warm,y00=stone?-1.7:0,o=ops.map(q=>({k:q[0],s:q[1],a:q[2]*len-q[3]/2,b:q[2]*len+q[3]/2,y0:q[4],y1:q[4]+q[5]>2.72?2.72:q[4]+q[5]})).map(q=>({...q,a:Math.max(q.a,0),b:Math.min(q.b,len)})).sort((p,q)=>p.a-q.a);
  let s=-t/2;const e=t/2;for(const q of o){at(lower,m,s,q.a,y00,H,-e,e);at(lower,m,q.a,q.b,0,q.y0,-e,e);at(lower,m,q.a,q.b,q.y1,H,-e,e);s=q.b;
   const W=q.b-q.a,glassy=q.k==='w'||q.s==='sliding';
   if(glassy){const n=Math.max(1,Math.round(W/1.1)),y0=q.y0,y1=q.y1;for(let i=0;i<=n;i++){const c=q.a+W*i/n;at(lower,M.steel,clamp(c-.025,q.a,q.b-.05),clamp(c+.025,q.a+.05,q.b),y0,y1,-.03,.03)}at(lower,M.steel,q.a,q.b,y0,y0+.05,-.03,.03);at(lower,M.steel,q.a,q.b,y1-.06,y1,-.03,.03);at(lower,M.glass,q.a+.03,q.b-.03,y0+.04,y1-.05,-.008,.008,{cast:false})}
   else if(q.s==='standard'){const g=B(0,.01,-.02,W-.04,q.y1-.02,.02).rotateY(1.25).translate(q.a+.02,0,e).rotateY(an).translate(ax,L,az);keep(lower,M.wood,g)}}   // door leaf, open
  at(lower,m,s,len+t/2,y00,H,-e,e)};
 D.walls.forEach(run);
 // ---- the other rooms: concrete edge over the glass, stone fins, patio and its walls
 for(const[k,r]of Object.entries(D.rooms)){const{x0,z0,x1,z1,face:f}=r,up=.95,e=.3,E={n:[x0-e,z0-up,x1+e,z0+.5],e:[x1-.5,z0-e,x1+up,z1+e],w:[x0-up,z0-e,x0+.5,z1+e]}[f];
  keep(upper,M.conc,B(E[0],CE-.05,E[1],E[2],CE+.55,E[3]));keep(upper,M.wood,B(E[0]+.05,CE-.1,E[1]+.05,E[2]-.05,CE-.05,E[3]-.05));
  if(f==='n')for(const X of[x0-.3,x1])keep(lower,M.stone,B(X,L,z0-.6,X+.3,CE+.3,z0+.3));else{const X=f==='e'?x1:x0,s=f==='e'?1:-1;for(const Z of[z0-.3,z1])keep(lower,M.stone,B(Math.min(X-.3*s,X+.6*s),L,Z,Math.max(X-.3*s,X+.6*s),CE+.3,Z+.3))}
  const pa=D.patios[k];slab(lower,pa,L,.35,M.deck);
  ribbon(lower,D.pwalls[k],p=>{const X=p[0],Z=p[1];if(f==='n'&&Z>z0-.35||f==='e'&&X<x1+.35||f==='w'&&X>x0-.35)return-99;return Math.max(L+.42,Math.min(p[4]+.18,-.35))},p=>Math.min(L-.3,p[4]-.6),M.stone,.62);
  let cx=0,cz=0;pa.forEach(p=>{cx+=p[0]/pa.length;cz+=p[1]/pa.length});if(k!=='R1'){const a={e:Math.PI/2+.45,w:-Math.PI/2+.45}[f];for(const o of[-.55,.55])lounger(lower,cx+o*.4,cz+(k==='W'?1.2:-1.6)+o,a+Math.PI,L)}
  const l=new THREE.PointLight(0xffb066,0,11,1.6);l.position.set((x0+x1)/2,L+2.1,(z0+z1)/2);lower.add(l);lights.push(l)}
 // lounge under the pool terrace: floor, ceiling and a paved strip outside the bent glass
 {const p=[[8.9,.38],[10.4,-.93],[11.45,-2.58],[11.68,-5.53],[10.53,-8.22],[9.03,-8.94],[7.58,-10.2],[-3.6,-10.2],[-4.67,-8.83],[-4.33,-8.02],[2.68,-7.95],[4.64,-7.59],[5.53,-7.13],[6.18,-6.38],[6.32,-4.41],[6.92,-2.52],[7.02,.48]];
  slab(lower,p,L+.012,.14,oak,[],{cast:false});slab(upper,p,CE+.25,.25,inner);slab(lower,[[8.4,1],[9.4,1.1],[11.3,-.4],[12.35,-2.4],[12.65,-5.6],[11.35,-8.9],[9.6,-9.8],[8.4,-9.2]],L-.02,.5,M.path,[],{cast:false})}
 // terrace of the main bedroom
 {const p=[],h=SUITE.half,o=SUITE.over;for(const q of[[-h,.04],[h,.04]])p.push(toWorld(...q));for(let i=0;i<=24;i++){const a=Math.PI*i/24;p.push(toWorld(h*Math.cos(a),o+1.42*Math.sin(a)))}slab(lower,p,L+.012,.3,M.deck,[],{cast:false})}
 // ---- furniture
 const put=(o,list)=>{const a=o.rotationDeg*Math.PI/180;for(const[g,m]of list)keep(lower,m,g.rotateY(a).translate(o.u,L+.012,-o.v))},C=(r,h,y,x=0,z=0)=>new THREE.CylinderGeometry(r,r,h,18).translate(x,y+h/2,z);
 for(const o of D.objects){const w=(o.widthCm||0)/200,d=(o.depthCm||0)/200;switch(o.kind){
  case'Bed':put(o,[[B(-1,.08,-1.05,1,.3,1.05),M.wood],[B(-.95,.3,-1,.95,.54,1.03),M.cloth],[B(-1.45,.1,-1.12,1.45,1.2,-1.05),M.wood],[B(-.85,.54,-.96,-.08,.7,-.52),M.white],[B(.08,.54,-.96,.85,.7,-.52),M.white],[B(-.97,.33,.15,.97,.565,.8),throwM],[B(-1.42,.2,-1.04,-1.06,.5,-.7),M.wood],[B(1.06,.2,-1.04,1.42,.5,-.7),M.wood],[C(.09,.2,.52,-1.24,-.87),glow],[C(.09,.2,.52,1.24,-.87),glow]]);break;
  case'fp-bunk':put(o,[[B(-.5,.3,-1,.5,.5,1),M.cloth],[B(-.5,1.5,-1,.5,1.7,1),M.cloth],[B(-.55,.25,-1.05,.55,1.95,-1),M.wood],[B(-.55,.25,1,.55,1.95,1.05),M.wood]]);break;
  case'Sofa':{const W=w||1.15,E=d||.475;put(o,[[B(-W,.1,-E,W,.42,E),M.cloth],[B(-W,.42,-E,W,.8,-E+.22),M.cloth],[B(-W,.42,-E,-W+.18,.6,E),M.cloth],[B(W-.18,.42,-E,W,.6,E),M.cloth]]);break}
  case'CoffeeTable':{const W=w||.6,E=d||.35;put(o,[[B(-W,.3,-E,W,.36,E),M.wood],[B(-W+.15,0,-E+.12,W-.15,.3,E-.12),M.dark]]);break}
  case'Wardrobe':put(o,[[B(-w,0,-d,w,2.35,d),M.wood]]);break;
  case'Vanity':put(o,[[B(-w,.62,-d,w,.8,d),M.wood],[B(-w,.8,-d,w,.85,d),M.white]]);break;
  case'Toilet':put(o,[[B(-.18,0,-.34,.18,.42,.26),M.white],[C(.18,.42,0,0,.17),M.white],[B(-.2,.42,-.34,.2,.8,-.2),M.white]]);break;
  case'Shower':{const W=w||.55,E=d||.55;put(o,[[B(-W,0,-E,W,.015,E),M.dark],[C(.11,.02,2.2),M.steel],[B(-.012,2.2,-.02,.012,2.72,.02),M.steel]]);break}
  case'Lounger':put(o,[[B(-.36,.2,-.35,.36,.34,.98),M.cloth],[B(-.36,0,-.4,.36,.08,.45).rotateX(.62).translate(0,.5,-.62),M.cloth],[B(-.38,.12,-.95,.38,.2,.98),M.wood]]);break;
  case'fp-bench':put(o,[[B(-w,.36,-d,w,.44,d),M.wood],[B(-w+.05,0,-d+.06,w-.05,.36,d-.06),M.conc]]);break;
  case'fp-counter':put(o,[[B(-w,0,-d,w,1,d),M.white],[new THREE.IcosahedronGeometry(.2,1).translate(0,1.2,0),M.rust]]);break}}
 // ---- main bedroom: roof, grass, side wall by the garage, planting. Q makes a block with corners in room lines and heights that follow the roof
 const S=SUITE,W=S.half+S.wall,quad=(P,a,b,c,d)=>P.push(...a,...b,...c,...a,...c,...d),v=(x,y,h)=>{const q=toWorld(x,y);return[q[0],h,q[1]]},tri=P=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(P),3));g.computeVertexNormals();return g};
 const Q=(grp,m,x0,x1,y0,y1,lo,hi)=>{const p=[],a=(x,y)=>v(x,y,lo(y)),b=(x,y)=>v(x,y,hi(y));quad(p,b(x0,y0),b(x1,y0),b(x1,y1),b(x0,y1));quad(p,a(x0,y1),a(x1,y1),a(x1,y0),a(x0,y0));quad(p,a(x0,y0),a(x1,y0),b(x1,y0),b(x0,y0));quad(p,a(x1,y1),a(x0,y1),b(x0,y1),b(x1,y1));quad(p,a(x0,y1),a(x0,y0),b(x0,y0),b(x0,y1));quad(p,a(x1,y0),a(x1,y1),b(x1,y1),b(x1,y0));keep(grp,m,tri(p))};
 const u=y=>under(y),u1=y=>under(y)+S.slab,t0=y=>roofTop(y)-.1;
 Q(upper,M.conc,S.x0,S.x1,S.back,.55,u,u1);Q(upper,M.conc,-W-.02,W+.02,.55,S.over,u,u1);Q(upper,M.conc,-W-.02,S.x0,.0,.55,u,u1);
 Q(upper,M.conc,-W,W,S.over-.5,S.over-.2,u1,t0);Q(upper,M.conc,W,S.x1,.12,.4,u1,t0);Q(upper,M.conc,-W,-W+.12,.1,S.over-.2,u1,t0);Q(upper,M.conc,W-.12,W,.4,S.over-.2,u1,t0);
 Q(lower,M.conc,S.x1-.31,S.x1+.32,-.1,2.75,()=>L-3.2,y=>L+3.66-Math.max(y-.12,0)*1.42);
 Q(lower,M.conc,W,S.x1-.31,.08,.32,()=>L-1.8,()=>L+.55);
 // roof grass, a little uneven, coloured like the hill
 const turf=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}),tp=[],tc=[],col=new THREE.Color(),c1=new THREE.Color(0x6d7a3a),c2=new THREE.Color(0x978a50),hh=(x,y)=>roofTop(y)-.02+.025*Math.sin(x*2.3+Math.sin(y*1.9))*Math.sin(y*2.9+x*.7),grass=(x0,x1,y0,y1)=>{const s=.2,n=Math.ceil((x1-x0)/s),k=Math.ceil((y1-y0)/s);for(let i=0;i<n;i++)for(let j=0;j<k;j++){const a=x0+(x1-x0)*i/n,b=x0+(x1-x0)*(i+1)/n,c=y0+(y1-y0)*j/k,d=y0+(y1-y0)*(j+1)/k;quad(tp,v(a,c,hh(a,c)),v(b,c,hh(b,c)),v(b,d,hh(b,d)),v(a,d,hh(a,d)));for(const[p,q]of[[a,c],[b,c],[b,d],[a,c],[b,d],[a,d]]){const w0=Math.abs(Math.sin(p*12.9898+q*78.233)*43758.5453)%1;col.copy(c1).lerp(c2,.12*w0).multiplyScalar(.9+.2*w0);tc.push(col.r,col.g,col.b)}}};
 grass(S.x0,S.x1,S.back,.14);grass(-W+.1,W-.1,.14,S.over-.5);grass(-W+.1,S.x0,-.1,.14);{const g=tri(tp);g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(tc),3));const q=new THREE.Mesh(g,turf);turf.side=2;q.receiveShadow=true;upper.add(q)}
 // plants along the roof edge and under the bath window
 let sd=11;const R=()=>(sd=sd*16807%2147483647)/2147483647,bush=(grp,x,y,h,s,f=1)=>{const g=new THREE.IcosahedronGeometry(s,1).scale(1,f,1),p=toWorld(x,y);keep(grp,M.plant,g.rotateY(R()*6).translate(p[0],h,p[1]))};
 for(let x=-W+.1;x<W-.05;x+=.13)bush(upper,x,S.over-.16+R()*.08,u1(S.over)+.06+R()*.16,.09+R()*.07,1.1);
 for(let x=W+.1;x<S.x1-.1;x+=.13)bush(upper,x,.45+R()*.06,u1(.5)+.06+R()*.16,.09+R()*.07,1.1);
 for(let i=0;i<26;i++){const x=W+.35+R()*(S.x1-W-1),y=.45+R()*1.1,s=.16+R()*.2;bush(lower,x,y,L+.42+s*.6,s,1.1)}
 {const p=toWorld(-.15,1.35);keep(lower,M.wood,C(.27,.36,L).translate(p[0],0,p[1]))}
 for(const[x,y]of[[0,-2.6],[6.8,-2.4]]){const p=toWorld(x,y),l=new THREE.PointLight(0xffb066,0,11,1.6);l.position.set(p[0],L+2.3,p[1]);lower.add(l);lights.push(l)}
 // the lift up to the house: cabin at this floor, shaft above
 keep(lower,M.steel,B(-1.62,L+.01,-16.95,-.32,L+.05,-15.5));keep(lower,M.steel,B(-.32,L,-17.0,-.2,CE-.05,-15.42));keep(lower,M.glass,B(-1.6,L+.05,-16.95,-.35,L+1.1,-16.92),{cast:false});
 for(const q of[[-1.92,-17.22,.07,-17.08],[-1.92,-15.32,.07,-15.18],[-1.92,-17.08,-1.78,-15.32],[-.07,-17.08,.07,-15.32]])keep(upper,M.white,B(q[0],CE+.25,q[1],q[2],-.31,q[3]));
 // ---- way down to the garage, drawn only with the highest garages (floor 5.87 m lower): lift 1 and four short flights, 34 steps
 const down={lower:new THREE.Group(),upper:new THREE.Group()};lower.add(down.lower);{const G0=2*L,r=-L/34,X0=-.4,z1=-35.36,g=down.lower,mid=-33.98;
  for(const q of[[-3.92,-34.82,-3.68,-32.48],[-1.82,-34.82,-1.58,-32.48],[-3.92,-32.72,-1.58,-32.48],[X0-.12,-32.72,3.77,-32.48],[3.53,z1,3.77,-32.48],[X0-.12,z1-.0,3.77,z1+.2]])keep(g,M.white,B(q[0],G0,q[1],q[2],L-.14,q[3]));
  const fl=[[9,1,-33.35],[9,-1,-34.6],[8,1,-33.35],[8,-1,-34.6]];let h=L;const a=.62,b=2.62;for(const[n,s,z]of fl){for(let i=0;i<n-1;i++){const c=s>0?a+.125+i*.25:b-.125-i*.25;keep(g,M.wood,B(c-.13,h-r*(i+1)-.05,z-.57,c+.13,h-r*(i+1),z+.57))}h-=r*n;keep(g,M.conc,s>0?B(b,h-.12,z1+.2,3.53,h,-32.72):B(X0+.1,h-.12,z1+.2,a,h,-32.72))}
  keep(g,M.steel,B(-3.35,G0+.05,z1-.24,-2.15,G0+2.15,z1-.2));keep(g,M.wood,B(-1.5,G0+.05,z1-.24,-.55,G0+2.1,z1-.2));keep(g,M.steel,B(-3.5,L+.01,-34.55,-2,L+.05,-32.85))}
 for(const[grp,m,list,o]of parts.values())add(grp,mergeGeometries(list),m,o||{});
 // ---- ground of this floor, over the same grid as the old one
 const cells=s=>b64(s,Int32Array);return{low:L,rooms:D.rooms,lounge:D.walls.filter(w=>w[0]>8.9&&w[0]<12&&w[2]>8.9&&w[1]>-9.1&&w[1]<.5&&w[3]>-9.1),i:cells(D.i),h:b64(D.h,Int16Array),mask:cells(D.mask),hard:new Set(cells(D.hard)),down:down.lower}}
