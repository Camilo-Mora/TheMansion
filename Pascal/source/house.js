// Main house, built from the floor plan "Upper 6m - aligned" (plan.json), with concrete columns,
// a ring of beams (three styles, see BEAM STYLES) and a four-slope wood roof. Plan u = x (east), v = -z (north).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import P from './plan.json';
import {buildFireplace} from './fireplace.js';
const S=4.1;                                                         // the house stands 4.1 m south of its first place, on the flat hilltop
export const X0=-3.2,X1=3.7,Z0=-32.5+S,Z1=-13.15+S,ZK=-22.1+S;      // wall lines, and the line of the inner columns
const OUT=1.75,TAN=Math.tan(20*Math.PI/180),TOP=2.8,BEAM=.4,SIDE=.3,SHOE=.06,RAFT=.2;   // SIDE: beam centre to column centre
const YW=TOP+BEAM+SHOE+SIDE*TAN;                                     // underside of the wood beams above the wall line
// BEAM STYLES. 'now': steel beam on a seat. 'bolt': the same beam bolted to a plate on the side of the column, no seat.
// 'conc': concrete beams in line with the columns. In the two new styles the doors slide right under the beam, each on its own track: four with steel, five standard panels with concrete.
const TRACK=.07,PLATE=.02,CONC={w:.15,y0:2.65,y1:3.25};                // concrete: half width, underside and top (30 x 60 cm), before LIFT
// STANDARD PANEL (concrete style): 3 x 4 square panes of 64 cm glass in 1 inch square tube, 2.02 x 2.69 m. Everything glazed on the main floor uses it, or the same square pane.
// LIFT: the beams and roof sit this much higher in the concrete style, so the standard panel fits under the beam
const PANE=.64,TUBE=.0254,TR=.04,LIFT=.13,span=n=>n*PANE+(n+1)*TUBE,PW=span(3),PH=span(4),PY=.05;
export const FEET=[X0-OUT,Z0-OUT,X1+OUT,Z1+OUT];
export function buildHouse({upper,add,bx,glaze,M,hAt}){
 const steel=new THREE.MeshStandardMaterial({color:0x2f3336,roughness:.45,metalness:.55}),sheet=new THREE.MeshStandardMaterial({color:0x4b4f50,roughness:.55,metalness:.35}),
  col=new THREE.MeshStandardMaterial({map:M.deck.map,color:0xd8d4ca,roughness:.85}),white=M.white,wood=M.wood;
 const pine=new THREE.MeshStandardMaterial({map:M.wood.map,color:0xffffff,roughness:.8,emissive:0xc99a5e,emissiveIntensity:.32}),beamW=new THREE.MeshStandardMaterial({map:M.wood.map,color:0xb98a66,roughness:.7});
 const roof=new THREE.Group();upper.add(roof);
 const style={};for(const k of['now','bolt','conc']){const q=style[k]={beams:new THREE.Group(),shut:new THREE.Group(),open:new THREE.Group(),track:new THREE.Group()};roof.add(q.beams);upper.add(q.shut,q.open,q.track)}
 const xz=(u,v)=>[u,-v];
 // exterior walls exist twice: 'old' windows for the two steel styles, 'std' panels for the concrete style. The flat ceiling stays at its height when the roof goes up
 const wallG={old:new THREE.Group(),std:new THREE.Group()},ceil=new THREE.Group();upper.add(wallG.old,wallG.std);roof.add(ceil);
 // fireplace: fire holds the new wall and its chimney, noFire what it replaces (one north panel, the iron stove, the sofa in front of it). The chimney top lifts off with the roof
 const fire=[new THREE.Group(),new THREE.Group()],noFire=[new THREE.Group(),new THREE.Group()],pane1=new THREE.Group();upper.add(fire[0],noFire[0]);roof.add(fire[1],noFire[1]);wallG.std.add(pane1);fire[1].position.y=-LIFT;
 // a panel of nx by ny square panes; al: it runs along z, line: middle of the tube, t0,y0: its lowest corner
 const grid=(g,al,line,t0,y0,nx,ny)=>{const b=(a0,h0,a1,h1,r,m,o)=>al?bx(g,line-r,h0,a0,line+r,h1,a1,m,o):bx(g,a0,h0,line-r,a1,h1,line+r,m,o),w=span(nx),h=span(ny),s=PANE+TUBE,r=TUBE/2;
  for(let i=0;i<=nx;i++)b(t0+i*s,y0,t0+i*s+TUBE,y0+h,r,steel);for(let i=0;i<=ny;i++)b(t0,y0+i*s,t0+w,y0+i*s+TUBE,r,steel);b(t0+TUBE,y0+TUBE,t0+w-TUBE,y0+h-TUBE,.003,M.glass,{cast:false})};
 // a straight piece from a to b, w wide and h high; its top edge stays level across
 const stick=(a,b,w,h)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),L=d.length();d.normalize();const s=new THREE.Vector3(0,1,0).cross(d);if(s.lengthSq()<1e-6)s.set(1,0,0);s.normalize();const t=d.clone().cross(s);
  return new THREE.BoxGeometry(w,h,L).applyMatrix4(new THREE.Matrix4().makeBasis(s,t,d)).translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2)};
 const batch=(grp,l,m,o)=>l.length&&add(grp,mergeGeometries(l.map(g=>g.index?g.toNonIndexed():g)),m,o);
 // ---- floor, and what carries it beyond the terrace
 const hole=[-1.775,-21.175+S,2.275,-18.825+S];
// polished concrete everywhere inside, with soft clouds like a trowelled slab and thin saw cuts to control cracks
 const cv=document.createElement('canvas');cv.width=cv.height=256;{const g=cv.getContext('2d'),d=g.createImageData(256,256),W=[];let r=7;const R=()=>(r=r*16807%2147483647)/2147483647;
  for(let i=0;i<46;i++){const f=1+Math.floor(R()*R()*13);W.push([Math.round((R()*2-1)*f),Math.round((R()*2-1)*f),R()*6.28,1/(1+f*.45)])}
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){let n=0;for(const[a,b,p,k]of W)n+=k*Math.cos((a*x+b*y)*Math.PI/128+p);const v=n*3.4+(R()-.5)*7,i=(y*256+x)*4;d.data[i]=186+v;d.data[i+1]=181+v;d.data[i+2]=172+v;d.data[i+3]=255}g.putImageData(d,0,0)}
 const ft=new THREE.CanvasTexture(cv);ft.wrapS=ft.wrapT=THREE.RepeatWrapping;ft.repeat.set(.19,.19);ft.colorSpace=THREE.SRGBColorSpace;ft.anisotropy=8;
 const slab=new THREE.MeshStandardMaterial({map:ft,color:0xd9d4ca,roughness:.42,envMapIntensity:.7}),cut=new THREE.MeshStandardMaterial({color:0x6d6a64,roughness:1});
 bx(upper,X0-.1,0,Z0-.1,X1+.1,.045,hole[1],slab);bx(upper,X0-.1,0,hole[3],X1+.1,.045,Z1+.1,slab);bx(upper,X0-.1,0,hole[1],hole[0],.045,hole[3],slab);bx(upper,hole[2],0,hole[1],X1+.1,.045,hole[3],slab);
 {const c=(a,b,x,d)=>bx(upper,a,.044,b,x,.0465,d,cut,{cast:false}),m=(X0+X1)/2;for(const z of[Z0+(ZK-Z0)/3,Z0+(ZK-Z0)*2/3,ZK,-13.2])c(X0,z-.004,X1,z+.004);c(m-.004,Z0,m+.004,hole[1]);c(m-.004,hole[3],m+.004,Z1)}
 bx(upper,X0-.2,-.45,Z0-.2,X1+.2,0,Z0+2,M.conc);                      // the terrace is rounded here: a low base closes the corner
 // ---- walls with their openings
 const outer=w=>[w.a,w.b].every(p=>p.u===X0)||[w.a,w.b].every(p=>p.u===X1)||[w.a,w.b].every(p=>-p.v===Z0)||[w.a,w.b].every(p=>-p.v===Z1);
 // standard sizes for the concrete style: the living room glass becomes whole bays between columns, large windows become one standard panel lying on its side (4 wide, 3 high) over a low wall, small ones a row of square panes in line with the top row of the panels
 const row=PY+3*(PANE+TUBE),std=(w,ops,L)=>{const n=[w.a,w.b].every(p=>-p.v===Z0),e=w.id==='pw-my0x0inx8',full=o=>({...o,widthCm:PH*100,sillCm:(PY+PANE+TUBE)*100,heightCm:PW*100,nx:4,ny:3}),small=o=>{const nx=o.widthCm>90?2:1;return{...o,widthCm:span(nx)*100,sillCm:row*100,heightCm:span(1)*100,nx,ny:1}};
  if(n)return[{bay:true,c:L/2,widthCm:L*100}];
  const l=ops.filter(o=>!(e&&o.sillCm<10)).map(o=>o.kind!=='window'?o:o.widthCm>=200?full(o):small(o));return e?[{bay:true,c:5.1,widthCm:1020},...l]:l};
 for(const w of P.walls)for(const v of outer(w)?['old','std']:['all']){const G=wallG[v]||upper,[a,b]=[xz(w.a.u,w.a.v),xz(w.b.u,w.b.v)],al=a[0]===b[0],k=al?1:0,L=Math.abs(b[k]-a[k]),s=Math.sign(b[k]-a[k]),ex=outer(w),t=ex?.1:.075,stub=L<1;
  const all=P.openings.filter(o=>P.walls.find(q=>q.id===o.wallId)===w).map(o=>({...o,c:o.offsetT*L})).sort((p,q)=>p.c-q.c),ops=v==='std'?std(w,all,L):all;
  const piece=(p,q,y0,y1)=>{if(q-p<.012||y1-y0<.012)return;const m=a[k]+s*p,n=a[k]+s*q,thin=v!=='std'&&ex&&q-p<.32,mt=thin?steel:ex?M.stone:white,r=thin?.05:t;const B=al?[a[0]-r,m,a[0]+r,n]:[m,a[1]-r,n,a[1]+r];
   bx(G,Math.min(B[0],B[2]),y0,Math.min(B[1],B[3]),Math.max(B[0],B[2]),y1,Math.max(B[1],B[3]),mt);
   if(ex&&!thin){const inn=al?(a[0]===X0?1:-1):(a[1]===Z0?1:-1);if(al)bx(G,a[0]+inn*r,y0,Math.min(m,n),a[0]+inn*(r+.02),y1,Math.max(m,n),white);else bx(G,Math.min(m,n),y0,a[1]+inn*r,Math.max(m,n),y1,a[1]+inn*(r+.02),white)}};
  let e=ops.length?0:stub?0:-.075;const end=ops.length||stub?L:L+.075;
  for(const o of ops){const p=o.c-o.widthCm/200,q=o.c+o.widthCm/200;if(o.bay){e=q;continue}const y0=o.sillCm/100,y1=Math.min(TOP,y0+o.heightCm/100);piece(e,p,0,TOP);piece(p,q,0,y0>.06?y0:0);piece(p,q,y1,TOP);e=q;
   const pt=t=>al?[a[0],a[1]+s*t]:[a[0]+s*t,a[1]],A=pt(p),C=pt(q);
   if(al&&a[0]===X0&&o.doorStyle==='sliding')continue;                 // the open side is made below
   if(o.nx)grid(G,al,al?a[0]:a[1],al?Math.min(A[1],C[1]):Math.min(A[0],C[0]),y0,o.nx,o.ny);
   else if(o.kind==='window'||ex)glaze(G,A[0],A[1],C[0],C[1],y0>.06?y0:.05,y1,o.widthCm>200?1.65:1.3);
   else if(o.doorStyle==='sliding'||o.doorStyle==='standard'){const g=o.doorStyle==='sliding'?.3:0;const D=al?[a[0]-.025,A[1]+s*g,a[0]+.025,C[1]]:[A[0]+s*g,a[1]-.025,C[0],a[1]+.025];bx(G,Math.min(D[0],D[2]),.03,Math.min(D[1],D[3]),Math.max(D[0],D[2]),y1-.02,Math.max(D[1],D[3]),wood)}}
  piece(e,end,0,stub?TOP-.6:TOP)}
 // ---- west side: four glass panels, closed, or hidden along the corridor wall
 {const a=Z0+.2,W=(ZK-.2-a)/4,pane=(g,z,x)=>glaze(g,x,z,x,z+W,.05,TOP-.06,3);for(let i=0;i<4;i++){pane(style.now.shut,a+i*W,X0-.02-.07*(i%2));pane(style.now.open,ZK+.25,X0-.2-.07*i)}
  bx(style.now.track,X0-.45,0,a,X0+.02,.05,ZK+.25+W,steel);bx(style.now.track,X0-.45,TOP-.06,a,X0+.02,TOP,ZK+.25+W,steel);
  // new styles: slim leaves, one per track, so all four can slide to the same end. x0: middle of the first track, dir: side the others go, zp: where they park
  const leaf=(g,z,x,h)=>{const e=z+W+.05,r=.025,m=(z+e)/2,b=(z0,y0,z1,y1)=>bx(g,x-r,y0,z0,x+r,y1,z1,steel);for(const t of[z,m-.025,e-.05])b(t,.05,t+.05,h);b(z,.05,e,.1);b(z,h-.05,e,h);bx(g,x-.006,.1,z+.05,x+.006,h-.05,e-.05,M.glass,{cast:false})};
  const four=(k,x0,dir,zp,h)=>{for(let i=0;i<4;i++){leaf(style[k].shut,a-.025+i*W,x0+dir*TRACK*i,h);leaf(style[k].open,zp,x0+dir*TRACK*i,h)}};
  // steel: the tracks run past the column and along the corridor wall. concrete: see the standard panels below
  four('bolt',X0-.2-PLATE-.035,-1,ZK+.25,TOP-.06);
  // concrete: five standard panels on the west side, each in its own 4 x 4 cm open channel, all stacked at the living room (north) column when open. The east side has the same five panels, shut
  const zz=i=>a+TUBE+i*(PW-TR),yt=CONC.y0+LIFT,side=(x0,s,shut,open)=>{for(let i=0;i<5;i++){const x=x0+s*(2-i)*TR;grid(shut,true,x,zz(i),PY,3,4);if(open)grid(open,true,x,zz(0),PY,3,4);
    bx(style.conc.track,x-.018,0,a,x+.018,PY,ZK-.2,steel);bx(style.conc.track,x-.018,yt-TR,a,x+.018,yt,ZK-.2,steel)}
   for(const z of[a,ZK-.2-TUBE])bx(style.conc.track,x0-.1,PY,z,x0+.1,yt-TR,z+TUBE,steel)};
  side(X0,-1,style.conc.shut,style.conc.open);side(X1,1,wallG.std);
  // north side: three standard panels between four 10 x 10 cm posts
  {const p=.1,x0=(X0+X1-3*PW-4*p)/2;for(let i=0;i<4;i++){const x=x0+i*(PW+p);bx(wallG.std,x,0,Z0-p/2,x+p,yt,Z0+p/2,steel);if(i<3)grid(i?wallG.std:pane1,false,Z0,x+p,PY,3,4)}
   buildFireplace({inn:fire[0],up:fire[1],add,bx,a:X0+.2,b:x0+p+PW,z:Z0,top:yt});
   bx(wallG.std,X0+.2,0,Z0-.05,X1-.2,PY,Z0+.05,steel);bx(wallG.std,X0+.2,PY+PH,Z0-.05,X1-.2,yt,Z0+.05,steel)}
  const zt=ZK+.3+W,xt=X0-.2-PLATE-4*TRACK-.01;bx(style.bolt.track,xt,0,a,X0+.02,.05,zt,steel);bx(style.bolt.track,xt,TOP-.06,a,X0+.02,TOP,zt,steel);}
 // ---- columns and the steel ring
 const cols=P.objects.filter(o=>o.kind==='fp-column').map(o=>xz(o.u,o.v));
 // current style: each beam is bolted to one side of the columns and rests on a small steel seat, so two beams never meet at a corner
 const ctop=TOP+BEAM+.03,bolts=[],zinc=new THREE.MeshStandardMaterial({color:0x9aa0a3,roughness:.4,metalness:.7});for(const[x,z]of cols){bx(upper,x-.2,0,z-.2,x+.2,ctop,z+.2,col);bx(roof,x-.12,ctop,z-.12,x+.12,YW+.0,z+.12,steel)}
 {const y0=TOP,y1=TOP+BEAM,near=(p,al)=>cols.filter(c=>al?Math.abs(c[0]-p)<.01:Math.abs(c[1]-p)<.01);
  const I=(al,line,side,from,to)=>{const c=line+side*SIDE,b=(a0,lo,a1,hi,r0,r1,m=steel)=>al?bx(style.now.beams,Math.min(r0,r1),lo,a0,Math.max(r0,r1),hi,a1,m):bx(style.now.beams,a0,lo,Math.min(r0,r1),a1,hi,Math.max(r0,r1),m),g=(a0,lo,a1,hi,r)=>b(a0,lo,a1,hi,c-r,c+r);
   g(from,y0,to,y0+.02,.1);g(from,y1-.02,to,y1,.1);g(from,y0,to,y1,.012);
   for(const p of near(line,al)){const t=al?p[1]:p[0],f=line+side*.2;b(t-.19,y0-.03,t+.19,y0,f,f+side*.2);b(t-.19,y0-.2,t+.19,y0,f,f+side*.025);b(t-.17,y0+.02,t+.17,y1-.02,f,f+side*.09);
    for(const e of[-.1,.1])for(const h of[.11,.29])bolts.push((al?new THREE.CylinderGeometry(.022,.022,.05,6).rotateZ(Math.PI/2).translate(c+side*.035,y0+h,t+e):new THREE.CylinderGeometry(.022,.022,.05,6).rotateX(Math.PI/2).translate(t+e,y0+h,c+side*.035)))}
   const L=to-from,k=Math.round(L/2.6);for(let i=1;i<k;i++){const t=from+L*i/k;g(t-.006,y0,t+.006,y1,.09)}};
  I(true,X0,-1,Z0-.2,Z1+.2);I(true,X1,1,Z0-.2,Z1+.2);I(false,Z0,-1,X0-.2,X1+.2);I(false,Z1,1,X0-.2,X1+.2);I(false,ZK,1,X0+.2,X1-.2);batch(style.now.beams,bolts,zinc)
  // bolted style: rods through the column hold a plate on its side, a tab stands on the plate, and the beam is bolted to the tab. Nothing hangs below the beam.
  // the two directions sit at different heights, so the rods do not meet inside the column
  const nuts=[],J=(al,line,side,from,to)=>{const c=line+side*(SIDE+PLATE),b=(a0,lo,a1,hi,r0,r1)=>al?bx(style.bolt.beams,Math.min(r0,r1),lo,a0,Math.max(r0,r1),hi,a1,steel):bx(style.bolt.beams,a0,lo,Math.min(r0,r1),a1,hi,Math.max(r0,r1),steel),g=(a0,lo,a1,hi,r)=>b(a0,lo,a1,hi,c-r,c+r);
   const nut=(along,t,y,r,L)=>{const q=new THREE.CylinderGeometry(.021,.021,L,6);if(along===al)q.rotateX(Math.PI/2);else q.rotateZ(Math.PI/2);nuts.push(al?q.translate(r,y,t):q.translate(t,y,r))};   // along: the bolt points along the beam
   g(from,y0,to,y0+.02,.1);g(from,y1-.02,to,y1,.1);g(from,y0,to,y1,.012);
   for(const p of near(line,al)){const t=al?p[1]:p[0],f=line+side*.2,h=line-side*.2;b(t-.19,y0,t+.19,y1+.02,f,f+side*PLATE);b(t-.19,y0,t+.19,y1+.02,h,h-side*.015);
    b(t-.008,y0+.05,t+.008,y1-.05,f+side*PLATE,c);b(t+.008,y0+.02,t+.02,y1-.02,f+side*(PLATE+.02),c);b(t-.006,y0+.02,t+.006,y1-.02,c,c+side*.09);
    for(const v of al?[.08,.18,.28]:[.125,.225,.325]){for(const e of[-.13,.13]){nut(false,t+e,y0+v,f+side*(PLATE+.015),.03);nut(false,t+e,y0+v,h-side*.03,.03)}for(const o of[.045,.075])nut(true,t+.006,y0+v,f+side*o,.06)}}
   const L=to-from,k=Math.round(L/2.6);for(let i=1;i<k;i++){const t=from+L*i/k;g(t-.006,y0,t+.006,y1,.09)}};
  J(true,X0,-1,Z0-.2,Z1+.2);J(true,X1,1,Z0-.2,Z1+.2);J(false,Z0,-1,X0-.2,X1+.2);J(false,Z1,1,X0-.2,X1+.2);J(false,ZK,1,X0-.19,X1+.19);batch(style.bolt.beams,nuts,zinc);
  // concrete style: one ring poured with the columns, and one beam across at the inner columns
  const{w,y0:c0,y1:c1}=CONC,cb=(a,b,c,d)=>bx(style.conc.beams,a,c0,b,c,c1,d,col);for(const x of[X0,X1])for(const[p,q]of[[Z0,ZK],[ZK,Z1]])cb(x-w,p+.2,x+w,q-.2);for(const z of[Z0,ZK,Z1])cb(X0+.2,z-w,X1-.2,z+w);
  for(const[x,z]of cols)bx(style.conc.beams,x-.2,ctop-LIFT,z-.2,x+.2,c1,z+.2,col)}
 // ---- roof: four slopes
 const XE=X0-OUT,XF=X1+OUT,ZE=Z0-OUT,ZF=Z1+OUT,H=(XF-XE)/2,XC=(XE+XF)/2,ZR=ZE+H,ZS=ZF-H,yb=d=>YW+(d-OUT)*TAN;      // d = distance in from the edge
 const raf=[],hip=[],ties=[],plate=[],cy=RAFT/2/Math.cos(Math.atan(TAN)),R=(a,b,da,db,w=.1,l=raf)=>l.push(stick([a[0],yb(da)+cy,a[1]],[b[0],yb(db)+cy,b[1]],w,RAFT));
 const n=5,step=(ZS-ZR)/n;
 for(let i=0;i<=n;i++){const z=ZR+step*i;for(const x of[XE,XF])R([x,z],[XC,z],.03,H);
  if(z<ZK-.3){ties.push(stick([X0+.05,YW+.02,z],[X1-.05,YW+.02,z],.03,.03),stick([XC,YW+.02,z],[XC,yb(H),z],.03,.03));for(const e of[-1,1])ties.push(stick([XC,YW+.02,z],[XC+e*1.75,yb(OUT+1.7),z],.025,.025))}
  plate.push(new THREE.BoxGeometry(.7,.34,.014).translate(XC,yb(H)+.02,z-.058),new THREE.BoxGeometry(.7,.34,.014).translate(XC,yb(H)+.02,z+.058))}
 for(const[z0,z1]of[[ZE,ZR],[ZF,ZS]]){R([XC,z0],[XC,z1],.03,H);const s=Math.sign(z1-z0);for(const d of[H/2]){for(const x of[XE+d,XF-d])R([x,z0],[x,z0+s*d],.03,d);for(const[x,e]of[[XE,1],[XF,-1]])R([x,z0+s*d],[x+e*d,z0+s*d],.03,d)}
  for(const[x,e]of[[XE,1],[XF,-1]])for(const o of[-.045,.045])hip.push(stick([x+o,yb(0)+cy-.02,z0],[XC+o,yb(H)+cy-.02,z1],.05,.26));
  for(const x of[XE,XF])plate.push(stick([x,yb(0)+cy-.02,z0],[XC,yb(H)+cy-.02,z1],.02,.28))}
 batch(roof,raf,beamW);batch(roof,hip,beamW);batch(roof,ties,steel);batch(roof,plate,steel);roof.add(new THREE.Group());
 add(roof,stick([XC,yb(H)+cy,ZR],[XC,yb(H)+cy,ZS],.05,.3),steel);
 const face=(dy,m,grow=0)=>{const q=[[XE,ZE],[XF,ZE],[XF,ZF],[XE,ZF]].map(p=>[p[0]+Math.sign(p[0]-XC)*grow,yb(-grow)+dy,p[1]+(p[1]<(Z0+Z1)/2?-grow:grow)]),a=[XC,yb(H)+dy,ZR],b=[XC,yb(H)+dy,ZS],T=[];const t=(...v)=>T.push(...v.flat());
  t(q[0],a,q[1]);t(q[1],a,b);t(q[1],b,q[2]);t(q[2],b,q[3]);t(q[3],b,a);t(q[3],a,q[0]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(T),3));const mm=m.clone();mm.side=2;return add(roof,g,mm)};
 const D0=RAFT/Math.cos(Math.atan(TAN))+.005,D1=D0+.17;face(D0,pine);face(D1,sheet,.06);
 const edge=(l,m)=>l.forEach(([a,b,c,d,y0,y1])=>bx(roof,a,y0,b,c,y1,d,m)),yE=yb(0)+D0;
 edge([[XE-.04,ZE-.04,XF+.04,ZE,yE-.1,yE+.16],[XE-.04,ZF,XF+.04,ZF+.04,yE-.1,yE+.16],[XE-.04,ZE,XE,ZF,yE-.1,yE+.16],[XF,ZE,XF+.04,ZF,yE-.1,yE+.16]],wood);
 edge([[XE-.18,ZE-.18,XF+.18,ZE-.05,yE+.02,yE+.14],[XE-.18,ZF+.05,XF+.18,ZF+.18,yE+.02,yE+.14],[XE-.18,ZE-.05,XE-.05,ZF+.05,yE+.02,yE+.14],[XF+.05,ZE-.05,XF+.18,ZF+.05,yE+.02,yE+.14]],steel);        // gutters
 {const s=[],y=d=>yb(d)+D1+.025;for(const[z0,z1]of[[ZE,ZR],[ZF,ZS]])for(const x of[XE,XF])s.push(stick([x,y(0),z0],[XC,y(H),z1],.22,.03));s.push(stick([XC,y(H),ZR-.05],[XC,y(H),ZS+.05],.26,.05));
  for(let z=ZE+.6;z<ZF-.2;z+=.6){const d=Math.min(z-ZE,ZF-z,H);for(const[x,e]of[[XE,1],[XF,-1]])s.push(stick([x,y(0),z],[x+e*d,y(d),z],.025,.035))}
  for(let x=XE+.6;x<XF-.2;x+=.6){const d=Math.min(x-XE,XF-x);for(const[z,e]of[[ZE,1],[ZF,-1]])s.push(stick([x,y(0),z],[x,y(d),z+e*d],.025,.035))}batch(roof,s,sheet)}
 for(const[x,z,gx,gz]of[[X0-.27,Z0-.05,XE-.1,ZE-.1],[X1+.27,Z0-.05,XF+.1,ZE-.1],[X0-.27,Z1+.05,XE-.1,ZF+.1],[X1+.27,Z1+.05,XF+.1,ZF+.1]]){add(roof,stick([gx,yE+.03,gz],[x,TOP-.35,z],.07,.07),steel);add(roof,new THREE.CylinderGeometry(.045,.045,TOP-.3+LIFT,10).translate(x,(TOP-.3-LIFT)/2,z),steel)}
 // above the wall line: glass around the living room, boards around the rest
 {const yt=YW+D0-.02;glaze(roof,X0,Z0+.2,X0,ZK-.2,TOP,yt,2.6);glaze(roof,X1,Z0+.2,X1,ZK-.2,TOP,yt,2.6);glaze(roof,X0+.2,Z0,X1-.2,Z0,TOP,yt,2.6);
 for(const[a,b,c,d]of[[X0-.03,ZK,X0+.03,Z1],[X1-.03,ZK,X1+.03,Z1],[X0,Z1-.03,X1,Z1+.03]])bx(roof,a,TOP,b,c,yt,d,wood)}
 // flat ceiling over bedroom, bathrooms, lift and corridor
 bx(ceil,X0+.1,TOP,-21.2+S,X1-.1,TOP+.04,Z1-.1,white);
 // ---- stairs: 15 steps down, turn under the pantry, 8 back
 {const ST=[],y0=-4,r=4/23,zt=[-21.15+S,-20.05+S],zb=[-19.95+S,-18.85+S];for(let i=0;i<14;i++)ST.push(new THREE.BoxGeometry(.3,.06,1.08).translate(hole[0]+.145+i*.289,-r*(i+1)-.03,(zt[0]+zt[1])/2));for(let i=0;i<8;i++)ST.push(new THREE.BoxGeometry(.3,.06,1.08).translate(hole[2]-.145-i*.289,-r*(16+i)-.03,(zb[0]+zb[1])/2));
  batch(upper,ST,wood);bx(upper,hole[2],-r*15-.12,hole[1],3.5,-r*15,hole[3],M.conc);
  bx(upper,hole[0]-.12,y0,hole[1]-.12,3.62,-.02,hole[1],white);bx(upper,hole[0]-.12,y0,hole[3],3.62,-.02,hole[3]+.12,white);bx(upper,3.5,y0,hole[1],3.62,-.02,hole[3],white);bx(upper,hole[0]-.12,y0,hole[1],hole[0],-r*2-.2,hole[3],white);bx(upper,hole[0],y0-.1,hole[1],3.5,y0,hole[3],M.path);
  bx(upper,hole[0],.9,-20.03+S,hole[2],.95,-19.97+S,steel);for(let i=0;i<=8;i++)bx(upper,hole[0]+i*.5,-.0,-20.015+S,hole[0]+i*.5+.02,.9,-19.985+S,steel);bx(upper,hole[0]-.0,0,-19.97+S,hole[0]+.03,1,hole[3],M.glass,{cast:false})}
 // ---- lift platform
 bx(upper,-1.6,.045,-18.55+S,-.35,.09,-17.1+S,steel);bx(upper,-.32,.045,-18.6+S,-.2,TOP-.1,-17.05+S,steel);bx(upper,-1.6,.09,-18.55+S,-.35,1.1,-18.52+S,M.glass,{cast:false});
 // ---- furniture
 const put=(o,parts,rot,grp=upper)=>{const[x,z]=xz(o.u,o.v),a=(rot??o.rotationDeg)*Math.PI/180;for(const[g,m]of parts)add(grp,(g.index?g.toNonIndexed():g).rotateY(a).translate(x,.045,z),m)},B=(x0,y0,z0,x1,y1,z1)=>new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),C=(r,h,y,x=0,z=0)=>new THREE.CylinderGeometry(r,r,h,18).translate(x,y+h/2,z);
 const isl=P.objects.find(o=>o.kind==='Island'),marble=new THREE.MeshStandardMaterial({color:0xe6e2d8,roughness:.35}),cloth=M.cloth,black=new THREE.MeshStandardMaterial({color:0x26282b,roughness:.4,metalness:.4});
 const oc=document.createElement('canvas');oc.width=oc.height=512;{const g=oc.getContext('2d');let r=11;const R=()=>(r=r*16807%2147483647)/2147483647;g.fillStyle='#b8966c';g.fillRect(0,0,512,512);
  for(let i=0;i<900;i++){const y=R()*512,l=R()>.5;g.fillStyle=l?`rgba(222,190,146,${.25*R()})`:`rgba(92,62,34,${.28*R()})`;g.fillRect(R()*512-256,y,200+R()*500,.6+R()*2.2)}}   // pale oak, long grain
 const ot=new THREE.CanvasTexture(oc);ot.wrapS=ot.wrapT=THREE.RepeatWrapping;ot.repeat.set(.6,1.6);ot.colorSpace=THREE.SRGBColorSpace;ot.anisotropy=8;
 const stone2=new THREE.MeshStandardMaterial({map:ft,color:0xc6c0b5,roughness:.6,envMapIntensity:.6}),oak=new THREE.MeshStandardMaterial({map:ot,roughness:.75}),glow=new THREE.MeshStandardMaterial({color:0xffd9a0,emissive:0xffb35c,emissiveIntensity:1.6});
 // ---- kitchen wall: a concrete recess, thick concrete counter, wood drawers, concrete hood box, three wood shelves
 const kitchen=()=>{const a=-1.755,b=2.255,zb=-17.245,zf=-17.93,f=.045,hx=-.62,st=P.objects.find(o=>o.kind==='Stove').u,si=P.objects.find(o=>o.kind==='SinkCounter').u,b3=(x0,y0,z0,x1,y1,z1,m,o)=>bx(upper,x0,y0+f,z0,x1,y1+f,z1,m,o);
  b3(a,0,zb,b,TOP-f,-17.225,stone2);b3(-1.93,0,-18.02,a,TOP-f,-17.225,stone2);b3(b,0,-18.02,2.43,TOP-f,-17.225,stone2);   // back and side faces
  b3(a,.8,zf,b,.9,zb,stone2);b3(a,0,zf+.09,b,.1,zb,black);b3(a,.1,zf+.03,b,.8,zb,black);                                  // counter, toe space, cabinet body
  const c=[st+.45,(st+.45+b)/2-.42,(st+.45+b)/2+.42,b];
  for(let i=0;i<3;i++)for(const[y0,y1]of[[.11,.44],[.45,.785]])b3(c[i]+.004,y0,zf+.01,c[i+1]-.004,y1,zf+.03,oak);
  b3(st-.42,.16,zf+.01,st+.42,.74,zf+.03,black);b3(st-.36,.66,zf-.025,st+.36,.68,zf-.005,steel);                          // oven
  b3(st-.4,.9,zf+.1,st+.4,.91,zf+.58,black);for(const x of[-.24,.24])for(const z of[.22,.46])add(upper,C(.085,.025,.91+f,st+x,zf+z),steel);
  b3(a,1.65,zb-.5,hx,TOP-f,zb,stone2);b3(st-.35,1.635,zb-.42,st+.35,1.65,zb-.08,black);                                  // hood hidden in a concrete box
  for(const y of[1.45,1.83,2.21])b3(hx+(y<1.6?.02:0),y,zb-.3,b,y+.06,zb,oak);
  b3(hx+.1,1.44,zb-.05,b-.05,1.45,zb-.02,glow,{cast:false});                                                             // light line under the lowest shelf
  b3(si-.27,.9,zf+.14,si+.27,.903,zf+.54,black);b3(si-.012,1.12,zb-.26,si+.012,1.144,zb,steel);b3(si-.012,1.06,zb-.26,si+.012,1.144,zb-.236,steel);   // sink and wall tap
  const pot=(x,y,r,h,m,r2=r)=>add(upper,new THREE.CylinderGeometry(r,r2,h,20).translate(x,y+f+h/2,zb-.15),m);
  pot(-.35,1.51,.1,.06,black,.05);pot(-.05,1.51,.12,.07,black,.06);pot(.4,1.51,.09,.09,black);pot(.68,1.51,.09,.05,stone2,.05);pot(1.35,1.51,.13,.06,black,.07);
  pot(-.2,1.89,.11,.07,stone2,.06);pot(.2,1.89,.09,.22,black,.07);pot(.6,1.89,.12,.06,black,.06);pot(1.55,1.89,.1,.12,oak,.07);pot(.1,2.27,.13,.08,black,.07);pot(1.2,2.27,.08,.2,stone2,.06);
  add(upper,new THREE.CylinderGeometry(.12,.12,.13,20).translate(st+.24,.935+f+.065,zf+.46),black)};
 for(const o of P.objects){const w=(o.widthCm||0)/200,d=(o.depthCm||0)/200;switch(o.kind){
  case'Sofa':put(o,[[B(-w,.12,-d,w,.42,d),cloth],[B(-w,.42,-d,w,.78,-d+.22),cloth],[B(-w,.42,-d,-w+.2,.6,d),cloth],[B(w-.2,.42,-d,w,.6,d),cloth],[B(-w+.05,0,-d+.05,w-.05,.12,d-.05),wood]],undefined,o.v>27?noFire[0]:upper);break;
  case'CoffeeTable':put(o,[[B(-w,.28,-d,w,.36,d),wood],[B(-w+.2,0,-d+.2,w-.2,.28,d-.2),black]]);break;
  // concrete island at dining height: 8 cm edge, knees and a wheelchair fit under it on all four sides
  case'Island':put(o,[[B(-w,.69,-d,w,.77,d),stone2],[B(-w+.45,0,-d+.45,w-.45,.69,d-.45),stone2]]);break;
  case'fp-stool':{const dx=o.u-isl.u,dz=-(o.v-isl.v),side=Math.abs(dx)>1.8,a=side?(dx>0?-90:90):(dz<0?0:180);put(o,[[B(-.2,.38,-.17,.2,.43,.17),oak],[B(-.2,0,-.17,-.13,.38,.17),oak],[B(.13,0,-.17,.2,.38,.17),oak],[new THREE.CylinderGeometry(.165,.165,.04,24).translate(0,.45,0),cloth]],a);break}
  case'fp-counter':kitchen();break;
  case'Stove':case'SinkCounter':break;                               // part of the kitchen wall
  case'SinkCounter':put(o,[[B(-w,0,-d,w,.86,d),wood],[B(-w,.86,-d,w,.9,d),marble],[B(-.25,.885,-.18,.25,.907,.2),black],[C(.015,.28,.9,0,-.26),black]]);break;
  case'Freezer':put(o,[[B(-.45,0,-.37,.45,1.95,.37),wood],[B(-.02,.6,.37,.02,1.4,.4),black]]);break;
  case'Toilet':put(o,[[B(-.19,.0,-.35,.19,.42,.25),white],[C(.19,.42,0,0,.17),white],[B(-.2,.42,-.35,.2,.8,-.2),white]]);break;
  case'Vanity':put(o,[[B(-w,.62,-d,w,.84,d),wood],[B(-w,.84,-d,w,.88,d),marble]]);break;
  case'Shower':{const[x,z]=xz(o.u,o.v);bx(upper,x-d,.045,z-w,x+d,.055,z+w,slab);bx(upper,x-d,.05,z-.1,x-d+.02,2.1,z+w,M.glass,{cast:false});break}
  case'Bed':put(o,[[B(-.95,.1,-1.05,.95,.5,1.05),cloth],[B(-1,0,-1.12,1,1.05,-1.05),wood],[B(-.8,.5,-.95,-.1,.62,-.55),white],[B(.1,.5,-.95,.8,.62,-.55),white]]);break;
  case'Wardrobe':put(o,[[B(-w,0,-d,w,2.4,d),wood]]);break;
  case'fp-stove':{put(o,[[B(-.4,.0,-.27,.4,1.15,.27),black],[B(-.3,.4,.262,.3,.95,.275),M.fire]],undefined,noFire[0]);const[x,z]=xz(o.u,o.v);add(noFire[0],new THREE.CylinderGeometry(.09,.09,2.2,16).translate(x,2.25,z),black);add(noFire[1],new THREE.CylinderGeometry(.13,.13,2.6,16).translate(x,4.35,z),steel);add(noFire[1],new THREE.CylinderGeometry(.22,.22,.06,16).translate(x,5.72,z),steel);bx(noFire[0],x-.6,.045,z-.65,x+.4,.06,z+.65,M.stone);break}
  case'FirePit':{const[x,z]=xz(o.u,o.v);add(upper,new THREE.CylinderGeometry(.62,.5,.42,28).translate(x,.21,z),M.steel);add(upper,new THREE.ConeGeometry(.3,.6,9).translate(x,.6,z),M.fire,{cast:false});break}
  case'fp-bench':put(o,[[B(-w,.36,-d,w,.44,d),wood],[B(-w,0,-d+.06,w,.36,d-.06),M.conc]]);break}}
 // lamp under the point where the north beams meet
 add(roof,new THREE.CylinderGeometry(.01,.01,1.7,6).translate(XC,3.7,ZR),steel);add(roof,new THREE.SphereGeometry(.17,20,14).translate(XC,2.75,ZR),new THREE.MeshStandardMaterial({color:0xfff1d8,emissive:0xffd59a,emissiveIntensity:.9}));
 let beam='now',closed=false,lit=false;
 const show=()=>{const up=beam==='conc',f=up&&lit;for(const g of fire)g.visible=f;for(const g of[...noFire,pane1])g.visible=!f;roof.position.y=up?LIFT:0;ceil.position.y=up?-LIFT:0;wallG.std.visible=up;wallG.old.visible=!up;for(const k in style){const q=style[k],on=k===beam;q.beams.visible=q.track.visible=on;q.shut.visible=on&&closed;q.open.visible=on&&!closed}};show();
 return{roof,feet:FEET,fire(on){lit=on;show()},doors(on){closed=on;show()},beams(k){beam=style[k]?k:'now';show()},hole:[hole[0]-.1,hole[1]-.1,3.6,hole[3]+.1]}}
