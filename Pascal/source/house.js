// Main house, built from one of two floor plans (see PLANS): "Upper 6m - aligned" (plan.json) or "Current upper floor - no bedroom" (plan-noroom.json), with concrete columns,
// a ring of beams (three styles, see BEAM STYLES) and a four-slope wood roof. Plan u = x (east), v = -z (north).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import PF from './plan.json';
import PN from './plan-noroom.json';
import PM from './plan-moved.json';
import {buildFireplace} from './fireplace.js';
import {buildHearthWall} from './hearthwall.js';
const S=4.1;                                                         // the house stands 4.1 m south of its first place, on the flat hilltop
export const X0=-3.2,X1=3.7,Z0=-32.5+S,Z1=-13.15+S,ZK=-22.1+S;      // wall lines, and the line of the inner columns
// PLANS. The living room and kitchen are the same in both; the part south of the kitchen differs.
// 'full': with the bedroom. 'noroom': no bedroom and no shower bathroom, lift beside the kitchen, stairs at the south end, smaller island.
// Z1: south wall line. stair, lift: how far they stand south of their place in 'full'. back: roof bays between the kitchen columns and the south wall. east: id of the long east wall. cut: last saw cut in the floor. curtain: ends of the rod over the toilet window, on the east wall
export const PLANS={full:{P:PF,Z1,stair:0,lift:0,back:8,east:'pw-my0x0inx8',cut:-13.2},noroom:{P:PN,Z1:-12.8,stair:1.85,lift:-2.5,back:5,east:'pw-my2o66f63',cut:-15.3,curtain:[-14.56,-13.55]},
 // 'moved': the same house without its own lift and stairs, for the place against the stairs box (scene.js moves it MOVE metres east); toilet window to the south
 moved:{P:PM,Z1:-12.8,stair:1.85,lift:-2.5,back:5,east:'pw-my2o66f63',cut:-15.3,closed:true}};
export const MOVE=2.25;
const OUT=1.75,TAN=Math.tan(20*Math.PI/180),TOP=2.8,BEAM=.4,SIDE=.3,SHOE=.06,RAFT=.2;   // SIDE: beam centre to column centre
const YW=TOP+BEAM+SHOE+SIDE*TAN;                                     // underside of the wood beams above the wall line
// BEAM STYLES. 'now': steel beam on a seat. 'bolt': the same beam bolted to a plate on the side of the column, no seat.
// 'conc': concrete beams in line with the columns. In the two new styles the doors slide right under the beam, each on its own track: four with steel, five standard panels with concrete.
const GRID={rib:.06,deep:.40,out:1.15,up:.16,nx:6,bays:[9,8],over:{grid:[1,1,1,1],wide:[2,1,1,2]}};              // concrete grid roof: half rib width, rib depth, overhang, edge above the boards, squares across and per bay, squares of overhang per roof: west (sliding doors), east, north, south (pool)
const TRACK=.07,PLATE=.02,CONC={w:.15,y0:2.65,y1:3.25};                // concrete: half width, underside and top (30 x 60 cm), before LIFT
// STANDARD PANEL (concrete style): 3 x 4 square panes of 64 cm glass in 1 inch square tube, 2.02 x 2.69 m. Everything glazed on the main floor uses it, or the same square pane.
// LIFT: the beams and roof sit this much higher in the concrete style, so the standard panel fits under the beam
const PANE=.64,TUBE=.0254,TR=.04,LIFT=.13,span=n=>n*PANE+(n+1)*TUBE,PW=span(3),PH=span(4),PY=.05;
// FLAT ROOF (concrete style only): wood trusses made from 7 x 15 cm timbers of 7 m. The upper timber rests on the concrete beams and the truss hangs between them,
// with the lower timber level with the underside of the beams. The west and east beams run on past the north columns, over the doors parked outside, and carry two more trusses there. The south end does the same, so the house stays symmetric. All in metres, not engineered.
const FLAT={t:.07,h:.15,top:7,low:6.5,n:8,web:.068,ply:.015,over:2.12,edgeN:2.3,edgeS:2.3,edge:4.6,fall:.03,ceil:.06,bays:[9,8],
 slope:.10};   // slope: the two-slope version, where the upper timber is split at the ridge and each half runs to the eave in one piece. fall: the one-slope version, made with wedge strips
// FOUR SLOPES ON WOOD TRUSSES (concrete style only, chosen by Camilo): 7 x 15 cm timbers, 25 % slope, everything exposed. Trusses 1.5 m apart, the two end ones doubled.
// Each foot has a level pair of timbers outside the column. Corner beams are two timbers wide and two high, bolted. side, end: how far the roof runs past the columns at the eaves.
// The outlines are of one truss: x from the west column, y from the middle of the flat timber. Not engineered.
const TIMBER={side:1.9,end:2.05,slope:.25,at:.128,gap:1.5,n:7};
const TRUSS={"tie":[[-0.05,-0.075],[6.95,-0.075],[6.95,0.075],[-0.05,0.075]],"side":[[[-0.98,-0.075],[1.12,-0.075],[1.0,0.075],[-0.83,0.075],[-1.0,0.033]],[[7.9,0.033],[7.73,0.075],[5.9,0.075],[5.78,-0.075],[7.88,-0.075]]],"mid":[[[3.375,-0.075],[3.525,-0.075],[3.525,1.126],[3.45,1.145],[3.375,1.126]],[[3.28,-0.075],[1.275,0.486],[1.275,0.559],[1.524,0.572],[3.375,0.054],[3.375,-0.075]],[[3.525,-0.075],[3.525,0.054],[5.376,0.572],[5.625,0.559],[5.625,0.486],[3.62,-0.075]],[[1.125,-0.075],[1.275,-0.075],[1.275,0.601],[1.125,0.564]],[[5.775,0.564],[5.625,0.601],[5.625,-0.075],[5.775,-0.075]]],"bolt":[[-0.83,-0.001],[-0.75,0.009],[-0.67,0.019],[-0.05,0.0],[0.3,0.0],[0.4,0.0],[0.83,0.0],[0.91,0.0],[1.2,-0.035],[1.2,0.035],[1.2,0.46],[1.2,0.54],[1.42,0.54],[1.5,0.545],[7.73,-0.001],[7.65,0.009],[7.57,0.019],[6.95,0.0],[6.6,0.0],[6.5,0.0],[6.07,0.0],[5.99,0.0],[5.7,-0.035],[5.7,0.035],[5.7,0.46],[5.7,0.54],[5.48,0.54],[5.4,0.545],[3.26,-0.005],[3.45,-0.005],[3.64,-0.005],[3.45,1.028]]};
// the same two-slope truss in welded steel: 10 x 10 cm square tube above and below, 5 x 5 cm for the zigzag. bays: trusses between the cross beams, plus one (9 and 8 match the wood; 5 and 4 would be enough for steel, with purlins)
const STEEL={...FLAT,steel:true,t:.10,h:.10,web:.05,bays:[9,8]};
export const FEET=[X0-OUT,Z0-OUT,X1+OUT,Z1+OUT];
export function buildHouse({upper,add,bx,glaze,M,hAt},plan='full'){
 const{P,Z1,back}=PLANS[plan],SS=S+PLANS[plan].stair,SL_=S+PLANS[plan].lift;
 const steel=new THREE.MeshStandardMaterial({color:0x2f3336,roughness:.45,metalness:.55}),sheet=new THREE.MeshStandardMaterial({color:0x4b4f50,roughness:.55,metalness:.35}),
  col=new THREE.MeshStandardMaterial({map:M.deck.map,color:0xd8d4ca,roughness:.85}),white=M.white,wood=M.wood;
 const pine=new THREE.MeshStandardMaterial({map:M.wood.map,color:0xffffff,roughness:.8,emissive:0xc99a5e,emissiveIntensity:.32}),beamW=new THREE.MeshStandardMaterial({map:M.wood.map,color:0xb98a66,roughness:.7});
 const roof=new THREE.Group(),slope=new THREE.Group(),hung={flat:new THREE.Group(),gable:new THREE.Group(),steel:new THREE.Group(),grid:new THREE.Group(),wide:new THREE.Group(),timber:new THREE.Group()};upper.add(roof);roof.add(slope,...Object.values(hung));           // six roofs over the same beams, only one shows
 const style={};for(const k of['now','bolt','conc']){const q=style[k]={beams:new THREE.Group(),shut:new THREE.Group(),open:new THREE.Group(),track:new THREE.Group()};roof.add(q.beams);upper.add(q.shut,q.open,q.track)}
 const xz=(u,v)=>[u,-v];
 // exterior walls exist twice: 'old' windows for the two steel styles, 'std' panels for the concrete style. The flat ceiling stays at its height when the roof goes up
 const wallG={old:new THREE.Group(),std:new THREE.Group()},ceil=new THREE.Group();upper.add(wallG.old,wallG.std);roof.add(ceil);
 // fireplace: fire holds the new wall and its chimney, noFire what it replaces (one north panel, the iron stove, the sofa in front of it). The chimney top lifts off with the roof
 const fire=[new THREE.Group(),new THREE.Group()],noFire=[new THREE.Group(),new THREE.Group()],pane1=new THREE.Group();upper.add(fire[0],noFire[0]);roof.add(fire[1],noFire[1]);wallG.std.add(pane1);fire[1].position.y=-LIFT;
 // hearth: the grey concrete fireplace wall, 'solid' with closed shelves; add 'view' to the list for glass behind the shelves. It also replaces the second north panel and the post between the two
 const hearth={},pane2=new THREE.Group();wallG.std.add(pane2);for(const k of['solid']){const g=hearth[k]=[new THREE.Group(),new THREE.Group()];upper.add(g[0]);roof.add(g[1]);g[1].position.y=-LIFT}
 // DOUBLE COLUMN (concrete style, check box): the north-west column is two legs of 30 x 40 cm with a 32 cm gap. The five west doors slide through the gap and park on the terrace, in a steel frame.
 // Every part that differs is made twice: [0] single column, [1] double column. NZ: outer end of the parked doors, NE: outer end of the frame
 // DOORS OUTSIDE (concrete style): the five west doors run just outside the columns, slide past the kitchen column and stack in front of the stone wall. Third group, [2], of the parts that differ.
 // SD: gap from column to first door, start of the closed doors, start of the stack, end of the tracks. The first door is on the outer track, so the last one, by the kitchen, closes against the column
 const SD={gap:.05,post:.12,z0:Z0+.29,park:ZK-.2,end:ZK-.2+PW+.03};
 const twin=(p,n=2)=>{const r=Array.from({length:n},()=>new THREE.Group());p.add(...r);return r},T2={beams:twin(style.conc.beams),shut:twin(style.conc.shut,3),open:twin(style.conc.open,3),track:twin(style.conc.track,3),wall:twin(wallG.std)},LEG=.31,frame=new THREE.Group(),ext=new THREE.Group(),pipes=new THREE.Group(),T3=twin(pipes),NZ=Z0+.13-PW,NE=NZ-.12;T2.track[1].add(frame);style.conc.beams.add(ext,pipes);   // frame: steel frame around the parked doors, not needed under the longer beams (ext)
 // a panel of nx by ny square panes; al: it runs along z, line: middle of the tube, t0,y0: its lowest corner
 const grid=(g,al,line,t0,y0,nx,ny)=>{const b=(a0,h0,a1,h1,r,m,o)=>al?bx(g,line-r,h0,a0,line+r,h1,a1,m,o):bx(g,a0,h0,line-r,a1,h1,line+r,m,o),w=span(nx),h=span(ny),s=PANE+TUBE,r=TUBE/2;
  for(let i=0;i<=nx;i++)b(t0+i*s,y0,t0+i*s+TUBE,y0+h,r,steel);for(let i=0;i<=ny;i++)b(t0,y0+i*s,t0+w,y0+i*s+TUBE,r,steel);b(t0+TUBE,y0+TUBE,t0+w-TUBE,y0+h-TUBE,.003,M.glass,{cast:false})};
 // a straight piece from a to b, w wide and h high; its top edge stays level across
 const stick=(a,b,w,h)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),L=d.length();d.normalize();const s=new THREE.Vector3(0,1,0).cross(d);if(s.lengthSq()<1e-6)s.set(1,0,0);s.normalize();const t=d.clone().cross(s);
  return new THREE.BoxGeometry(w,h,L).applyMatrix4(new THREE.Matrix4().makeBasis(s,t,d)).translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2)};
 const batch=(grp,l,m,o)=>l.length&&add(grp,mergeGeometries(l.map(g=>g.index?g.toNonIndexed():g)),m,o);
 // ---- floor, and what carries it beyond the terrace
 const hole=[-1.775,-21.175+SS,2.275,-18.825+SS];
// polished concrete everywhere inside, with soft clouds like a trowelled slab and thin saw cuts to control cracks
 const cv=document.createElement('canvas');cv.width=cv.height=256;{const g=cv.getContext('2d'),d=g.createImageData(256,256),W=[];let r=7;const R=()=>(r=r*16807%2147483647)/2147483647;
  for(let i=0;i<46;i++){const f=1+Math.floor(R()*R()*13);W.push([Math.round((R()*2-1)*f),Math.round((R()*2-1)*f),R()*6.28,1/(1+f*.45)])}
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){let n=0;for(const[a,b,p,k]of W)n+=k*Math.cos((a*x+b*y)*Math.PI/128+p);const v=n*3.4+(R()-.5)*7,i=(y*256+x)*4;d.data[i]=186+v;d.data[i+1]=181+v;d.data[i+2]=172+v;d.data[i+3]=255}g.putImageData(d,0,0)}
 const ft=new THREE.CanvasTexture(cv);ft.wrapS=ft.wrapT=THREE.RepeatWrapping;ft.repeat.set(.19,.19);ft.colorSpace=THREE.SRGBColorSpace;ft.anisotropy=8;
 // plain cement grey for the concrete under the grid roof, without the paving joints
 const cem=(()=>{const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');let r=23;const R=()=>(r=r*16807%2147483647)/2147483647;g.fillStyle='#a19f9a';g.fillRect(0,0,512,512);
  const spot=(x,y,q,f)=>{for(const a of[-512,0,512])for(const b of[-512,0,512]){const l=g.createRadialGradient(x+a,y+b,0,x+a,y+b,q);l.addColorStop(0,f);l.addColorStop(1,'rgba(150,150,148,0)');g.fillStyle=l;g.fillRect(x+a-q,y+b-q,2*q,2*q)}};
  for(let i=0;i<46;i++)spot(R()*512,R()*512,40+R()*90,R()<.5?'rgba(122,122,120,.20)':'rgba(190,190,186,.20)');
  for(let i=0;i<5000;i++){g.fillStyle=R()<.5?'rgba(90,90,88,.10)':'rgba(215,215,210,.10)';g.fillRect(R()*512,R()*512,1.5,1.5)}for(let i=0;i<70;i++){g.fillStyle='rgba(70,70,68,.35)';g.beginPath();g.arc(R()*512,R()*512,.7+R()*1.1,0,7);g.fill()}
  const q=new THREE.CanvasTexture(c),o=M.deck.map;q.wrapS=q.wrapT=THREE.RepeatWrapping;q.repeat.copy(o.repeat);q.colorSpace=o.colorSpace;q.anisotropy=o.anisotropy;return q})(),colMap=col.map;
 const board=[0xffffff,0xeed9bf,0xdcc09c].map(c=>new THREE.MeshStandardMaterial({map:M.wood.map,color:c,roughness:.8,emissive:0xa8855c,emissiveIntensity:.24})),joint=new THREE.MeshStandardMaterial({color:0x3a2a1c,roughness:1});
 const slab=new THREE.MeshStandardMaterial({map:ft,color:0xd9d4ca,roughness:.42,envMapIntensity:.7}),cut=new THREE.MeshStandardMaterial({color:0x6d6a64,roughness:1});
 bx(upper,X0-.1,0,Z0-.1,X1+.1,.045,hole[1],slab);bx(upper,X0-.1,0,hole[3],X1+.1,.045,Z1+.1,slab);bx(upper,X0-.1,0,hole[1],hole[0],.045,hole[3],slab);bx(upper,hole[2],0,hole[1],X1+.1,.045,hole[3],slab);
 {const c=(a,b,x,d)=>bx(upper,a,.044,b,x,.0465,d,cut,{cast:false}),m=(X0+X1)/2;for(const z of[Z0+(ZK-Z0)/3,Z0+(ZK-Z0)*2/3,ZK,PLANS[plan].cut])c(X0,z-.004,X1,z+.004);c(m-.004,Z0,m+.004,hole[1]);c(m-.004,hole[3],m+.004,Z1)}
 if(PLANS[plan].closed)bx(upper,hole[0],0,hole[1],hole[2],.045,hole[3],slab);
 bx(upper,X0-.2,-.45,Z0-.2,X1+.2,0,Z0+2,M.conc);                      // the terrace is rounded here: a low base closes the corner
 // ---- walls with their openings
 const outer=w=>[w.a,w.b].every(p=>p.u===X0)||[w.a,w.b].every(p=>p.u===X1)||[w.a,w.b].every(p=>-p.v===Z0)||[w.a,w.b].every(p=>-p.v===Z1);
 // standard sizes for the concrete style: the living room glass becomes whole bays between columns, large windows become one standard panel lying on its side (4 wide, 3 high) over a low wall, small ones a row of square panes in line with the top row of the panels. A window with 'panes' [across, up] in the plan gets exactly those, with its top in line with the panels
 const row=PY+3*(PANE+TUBE),std=(w,ops,L)=>{const n=[w.a,w.b].every(p=>-p.v===Z0),e=w.id===PLANS[plan].east,full=o=>({...o,widthCm:PH*100,sillCm:(PY+PANE+TUBE)*100,heightCm:PW*100,nx:4,ny:3}),strip=o=>({...o,widthCm:span(o.panes[0])*100,sillCm:(PY+(4-o.panes[1])*(PANE+TUBE))*100,heightCm:span(o.panes[1])*100,nx:o.panes[0],ny:o.panes[1]}),small=o=>{const nx=o.widthCm>90?2:1;return{...o,widthCm:span(nx)*100,sillCm:row*100,heightCm:span(1)*100,nx,ny:1}};
  if(n)return[{bay:true,c:L/2,widthCm:L*100}];
  const l=ops.filter(o=>!(e&&o.sillCm<10&&!o.panes)).map(o=>o.kind!=='window'?o:o.panes?strip(o):o.widthCm>=200?full(o):small(o));return e?[{bay:true,c:5.1,widthCm:1020},...l]:l};
 for(const w of P.walls)for(const v of outer(w)?['old','std']:['all']){const G=wallG[v]||upper,[a,b]=[xz(w.a.u,w.a.v),xz(w.b.u,w.b.v)],al=a[0]===b[0],k=al?1:0,L=Math.abs(b[k]-a[k]),s=Math.sign(b[k]-a[k]),ex=outer(w),t=ex?.1:.075,stub=L<1;
  const all=P.openings.filter(o=>P.walls.find(q=>q.id===o.wallId)===w).map(o=>({...o,c:o.offsetT*L})).sort((p,q)=>p.c-q.c),ops=v==='std'?std(w,all,L):all;
  const piece=(p,q,y0,y1)=>{if(q-p<.012||y1-y0<.012)return;if(v==='std'&&al&&a[0]===X0){if(q<.25||q<10.3&&y0>2.7)return;if(Math.abs(p-10.2)<.02)p+=.1}const G=wallG[v]||upper;const m=a[k]+s*p,n=a[k]+s*q,thin=v!=='std'&&ex&&q-p<.32,mt=thin?steel:ex?M.stone:white,r=thin?.05:t;const B=al?[a[0]-r,m,a[0]+r,n]:[m,a[1]-r,n,a[1]+r];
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
  // concrete: five standard panels on the west side, each in its own 4 x 4 cm open channel, all stacked at the living room (north) column when open, or outside with the double column. The east side has the same five panels, shut
  const zz=i=>a+TUBE+i*(PW-TR),yt=CONC.y0+LIFT,side=(x0,s,shut,open,track,dbl)=>{const e=dbl?NE:a;for(let i=0;i<5;i++){const x=x0+s*(2-i)*TR;grid(shut,true,x,zz(i),PY,3,4);if(open)grid(open,true,x,dbl?NZ:zz(0),PY,3,4);
    bx(track,x-.018,0,e,x+.018,PY,ZK-.2,steel);bx(track,x-.018,yt-TR,e,x+.018,yt,ZK-.2,steel)}
   for(const z of dbl?[ZK-.2-TUBE]:[a,ZK-.2-TUBE])bx(track,x0-.1,PY,z,x0+.1,yt-TR,z+TUBE,steel);
   if(dbl){bx(shut,x0-.15,PY,a,x0+.15,yt-TR,a+.02,steel);bx(open,x0-.15,PY,NZ-.02,x0+.15,yt-TR,NZ,steel);                 // strip on the first door, closes the gap between the legs
    for(const s of[-1,1])bx(frame,x0+s*.15-.03,0,NE-.06,x0+s*.15+.03,yt+.06,NE,steel);for(const z of[NE-.06,NE+.75])bx(frame,x0-.18,yt,z,x0+.18,yt+.06,z+.06,steel)}};
  for(const k of[0,1])side(X0,-1,T2.shut[k],T2.open[k],T2.track[k],k===1);side(X1,1,wallG.std,null,style.conc.track);
  {const[sh,op,tr]=[T2.shut[2],T2.open[2],T2.track[2]],f=X0-.2,xi=i=>f-SD.gap-(4-i)*TR,xo=xi(0)-.03,z0=Z0+.2;
   for(let i=0;i<5;i++){const x=xi(i);grid(sh,true,x,SD.z0+i*(PW-TR),PY,3,4);grid(op,true,x,SD.park,PY,3,4);bx(tr,x-.018,0,z0,x+.018,PY,SD.end,steel);bx(tr,x-.018,yt-TR,z0,x+.018,yt,SD.end,steel)}
   bx(tr,xo,yt,z0,X0-CONC.w,yt+.012,SD.end,steel);bx(tr,X0-CONC.w-.012,yt,z0,X0-CONC.w,yt+.12,SD.end,steel);                     // steel shelf bolted to the side of the beam: holds the upper tracks and closes the gap above the doors
   for(let i=0,n=10,d=(SD.end-z0-.1)/n;i<=n;i++){const z=z0+.05+d*i;add(tr,new THREE.BufferGeometry().setFromPoints([[X0-CONC.w,.012],[xo+.02,.012],[X0-CONC.w,.12]].map(p=>new THREE.Vector3(p[0],yt+p[1],z))),(tr.userData.m??=Object.assign(steel.clone(),{side:2})))}
   bx(tr,xi(0)+.02,0,z0,X0-.1,yt,z0+SD.post,steel);                       // fixed post at the living room column, the first door closes over it
   bx(sh,f-SD.gap+.013,PY,ZK-.2,f,yt-TR,ZK-.17,steel);                  // brush strip at the kitchen column
   bx(tr,xo,PY,SD.end-.02,f-SD.gap+.02,PY+.12,SD.end,steel)}             // end stop
  // north side: three standard panels between four 10 x 10 cm posts
  {const p=.1,x0=(X0+X1-3*PW-4*p)/2;for(let i=0;i<4;i++){const x=x0+i*(PW+p);bx(i<2?pane2:wallG.std,x,0,Z0-p/2,x+p,yt,Z0+p/2,steel);if(i<3)grid([pane1,pane2,wallG.std][i],false,Z0,x+p,PY,3,4)}
   buildFireplace({inn:fire[0],up:fire[1],add,bx,a:X0+.2,b:x0+p+PW,z:Z0,top:yt});
   for(const k in hearth)buildHearthWall({inn:hearth[k][0],up:hearth[k][1],add,bx,grid,cem,a:X0+.2,b:x0+2*(p+PW),z:Z0,top:yt,view:k==='view'});
   bx(wallG.std,X0+.2,0,Z0-.05,X1-.2,PY,Z0+.05,steel);bx(wallG.std,X0+.2,PY+PH,Z0-.05,X1-.2,yt,Z0+.05,steel)}
  const zt=ZK+.3+W,xt=X0-.2-PLATE-4*TRACK-.01;bx(style.bolt.track,xt,0,a,X0+.02,.05,zt,steel);bx(style.bolt.track,xt,TOP-.06,a,X0+.02,TOP,zt,steel);}
 // ---- columns and the steel ring
 const cols=P.objects.filter(o=>o.kind==='fp-column').map(o=>xz(o.u,o.v));
 // current style: each beam is bolted to one side of the columns and rests on a small steel seat, so two beams never meet at a corner
 const ctop=TOP+BEAM+.03,bolts=[],zinc=new THREE.MeshStandardMaterial({color:0x9aa0a3,roughness:.4,metalness:.7});const nw=(x,z)=>x===X0&&Math.abs(z-Z0)<.01;for(const[x,z]of cols){if(nw(x,z)){for(const g of[wallG.old,T2.wall[0]])bx(g,x-.2,0,z-.2,x+.2,ctop,z+.2,col);for(const s of[-1,1])bx(T2.wall[1],x+s*LEG-.15,0,z-.203,x+s*LEG+.15,CONC.y0+LIFT,z+.203,col)}else bx(upper,x-.2,0,z-.2,x+.2,ctop,z+.2,col);bx(slope,x-.12,ctop,z-.12,x+.12,YW+.0,z+.12,steel)}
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
  for(const[x,z]of cols){const n=nw(x,z);bx(n?T2.beams[0]:style.conc.beams,x-.2,ctop-LIFT,z-.2,x+.2,c1,z+.2,col);if(n)bx(T2.beams[1],x-LEG-.15,c0,z-.203,x+LEG+.15,c1,z+.203,col)}}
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
 batch(slope,raf,beamW);batch(slope,hip,beamW);batch(slope,ties,steel);batch(slope,plate,steel);slope.add(new THREE.Group());
 add(slope,stick([XC,yb(H)+cy,ZR],[XC,yb(H)+cy,ZS],.05,.3),steel);
 const face=(dy,m,grow=0)=>{const q=[[XE,ZE],[XF,ZE],[XF,ZF],[XE,ZF]].map(p=>[p[0]+Math.sign(p[0]-XC)*grow,yb(-grow)+dy,p[1]+(p[1]<(Z0+Z1)/2?-grow:grow)]),a=[XC,yb(H)+dy,ZR],b=[XC,yb(H)+dy,ZS],T=[];const t=(...v)=>T.push(...v.flat());
  t(q[0],a,q[1]);t(q[1],a,b);t(q[1],b,q[2]);t(q[2],b,q[3]);t(q[3],b,a);t(q[3],a,q[0]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(T),3));const mm=m.clone();mm.side=2;return add(slope,g,mm)};
 const D0=RAFT/Math.cos(Math.atan(TAN))+.005,D1=D0+.17;face(D0,pine);face(D1,sheet,.06);
 const edge=(l,m)=>l.forEach(([a,b,c,d,y0,y1])=>bx(slope,a,y0,b,c,y1,d,m)),yE=yb(0)+D0;
 edge([[XE-.04,ZE-.04,XF+.04,ZE,yE-.1,yE+.16],[XE-.04,ZF,XF+.04,ZF+.04,yE-.1,yE+.16],[XE-.04,ZE,XE,ZF,yE-.1,yE+.16],[XF,ZE,XF+.04,ZF,yE-.1,yE+.16]],wood);
 edge([[XE-.18,ZE-.18,XF+.18,ZE-.05,yE+.02,yE+.14],[XE-.18,ZF+.05,XF+.18,ZF+.18,yE+.02,yE+.14],[XE-.18,ZE-.05,XE-.05,ZF+.05,yE+.02,yE+.14],[XF+.05,ZE-.05,XF+.18,ZF+.05,yE+.02,yE+.14]],steel);        // gutters
 {const s=[],y=d=>yb(d)+D1+.025;for(const[z0,z1]of[[ZE,ZR],[ZF,ZS]])for(const x of[XE,XF])s.push(stick([x,y(0),z0],[XC,y(H),z1],.22,.03));s.push(stick([XC,y(H),ZR-.05],[XC,y(H),ZS+.05],.26,.05));
  for(let z=ZE+.6;z<ZF-.2;z+=.6){const d=Math.min(z-ZE,ZF-z,H);for(const[x,e]of[[XE,1],[XF,-1]])s.push(stick([x,y(0),z],[x+e*d,y(d),z],.025,.035))}
  for(let x=XE+.6;x<XF-.2;x+=.6){const d=Math.min(x-XE,XF-x);for(const[z,e]of[[ZE,1],[ZF,-1]])s.push(stick([x,y(0),z],[x,y(d),z+e*d],.025,.035))}batch(slope,s,sheet)}
 for(const[x,z,gx,gz,G=slope]of[...[style.now.beams,style.bolt.beams,T3[0]].map(g=>[X0-.27,Z0-.05,XE-.1,ZE-.1,g]),[X0-.53,Z0-.05,XE-.1,ZE-.1,T3[1]],[X1+.27,Z0-.05,XF+.1,ZE-.1],[X0-.27,Z1+.05,XE-.1,ZF+.1],[X1+.27,Z1+.05,XF+.1,ZF+.1]]){add(G,stick([gx,yE+.03,gz],[x,TOP-.35,z],.07,.07),steel);add(G,new THREE.CylinderGeometry(.045,.045,TOP-.3+LIFT,10).translate(x,(TOP-.3-LIFT)/2,z),steel)}
 // above the wall line: glass around the living room, boards around the rest
 {const yt=YW+D0-.02;glaze(slope,X0,Z0+.2,X0,ZK-.2,TOP,yt,2.6);glaze(slope,X1,Z0+.2,X1,ZK-.2,TOP,yt,2.6);glaze(slope,X0+.2,Z0,X1-.2,Z0,TOP,yt,2.6);
 for(const[a,b,c,d]of[[X0-.03,ZK,X0+.03,Z1],[X1-.03,ZK,X1+.03,Z1],[X0,Z1-.03,X1,Z1+.03]])bx(slope,a,TOP,b,c,yt,d,wood)}
 // ---- the two roofs on hanging trusses: SL is the slope of the upper timbers, 0 for the flat one. Heights are before LIFT, like the beams
 const T4=[[],[]];                                     // the north-west rain pipe stands beside the single [0] or the double [1] column
 for(const x of[X0,X1]){bx(ext,x-CONC.w,CONC.y0,Z0-FLAT.over,x+CONC.w,CONC.y1,Z0-.2,col);bx(ext,x-CONC.w,CONC.y0,Z1+.2,x+CONC.w,CONC.y1,Z1+FLAT.over,col)}
 for(const[flat,SL,F]of[[hung.flat,0,FLAT],[hung.gable,FLAT.slope,FLAT],[hung.steel,STEEL.slope,STEEL]]){const pw=twin(flat),v=F.web/2+.001;T4[0].push(pw[0]);T4[1].push(pw[1]);const {y0:c0,y1:c1}=CONC,und=x=>SL*((X1-X0)/2-Math.abs(x-XC)),yd=c1+F.h,ZN=Z0-F.edgeN,ZX=Z1+F.edgeS,XW=XC-F.edge,XR=XC+F.edge,yTop=x=>yd+.07+(XR-x)*F.fall,wd=[],eave=[],ply=[],strap=[],brace=[];
  const box=(l,a,b,c,d,e,f)=>l.push(new THREE.BoxGeometry(d-a,e-b,f-c).translate((a+d)/2,(b+e)/2,(c+f)/2)),r=F.t/2,hi=c1+F.h/2,lo=c0+F.h/2,L=6.6,p=L/F.n;
  const top=z=>{if(SL)for(const s of[-1,1])wd.push(stick([XC,hi+und(XC),z],[XC+s*(F.edge-.03),hi+und(XC+F.edge-.03),z],F.t,F.h));else box(wd,XC-F.top/2,c1,z-r,XC+F.top/2,yd,z+r);for(const s of[-1,1]){const a=XC+s*2.1,b=XC+s*(F.edge-.03);if(!SL)box(eave,Math.min(a,b),c1,z+.052,Math.max(a,b),yd-.002,z+.122);if(F.steel)box(strap,XC+s*3.4-.1,c1,z-.12,XC+s*3.4+.1,c1+.014,z+.12);else for(const e of[-1,1])box(strap,XC+s*3.4-.025,c1-.02,z+e*(r+.004)-.004,XC+s*3.4+.025,c1+.12,z+e*(r+.004)+.004)}};
  const truss=z=>{top(z);box(wd,XC-F.low/2,c0,z-r,XC+F.low/2,c0+F.h,z+r);const P=(x,y)=>[XC+x,y,z],plate=(x,y0,y1,q)=>{if(!F.steel)for(const e of[-1,1])box(ply,XC+x-q,y0,z+e*(r+F.ply/2)-F.ply/2,XC+x+q,y1,z+e*(r+F.ply/2)+F.ply/2)};
   for(let i=0;i<F.n;i++){const x=-L/2+i*p,m=x+p/2,h=x=>hi+und(XC+x);wd.push(stick(P(x+(i?0:.06),h(x)),P(m,lo),F.web,F.web),stick(P(m,lo),P(x+p-(i<F.n-1?0:.06),h(x+p)),F.web,F.web));plate(m,c0+.03,c0+.24,.13);if(i)plate(x,yd-.24+und(XC+x),yd-.03+und(XC+x),i===F.n/2&&SL?.2:.13)}
   for(const s of[-1,1]){box(wd,XC+s*(F.low/2-v)-v+.002,c0+F.h,z-v+.002,XC+s*(F.low/2-v)+v-.002,c1+und(XC+F.low/2-v),z+v-.002);plate(s*(F.low/2-.14),yd-.32,yd-.02,.14);plate(s*(F.low/2-.1),c0+.02,c0+.25,.1)}};
  // whole bays between the cross beams, so no truss meets a beam. On the cross beams the roof rests on a single timber
  const rows=[[Z0-2,Z0-.95]];for(const[a,b,n]of[[Z0,ZK,F.bays[0]],[ZK,Z1,back]])rows.push(Array.from({length:n-1},(_,i)=>a+(b-a)*(i+1)/n));
  rows.push([Z1+.95,Z1+2]);
  for(const q of rows){q.forEach(truss);for(let i=1;i<q.length;i++)for(const x of[XC-1.1,XC+1.1])for(const[a,b]of[[c0+.08,yd-.08+und(x)],[yd-.08+und(x),c0+.08]])brace.push(stick([x,a,q[i-1]+r],[x,b,q[i]-r],F.steel?.025:.045,F.steel?.025:.045))}
  top(Z0);top(ZK);top(Z1);
  const tw=new THREE.MeshStandardMaterial({map:M.wood.map,color:0xf0d2ac,roughness:.75,emissive:0x9a6a3a,emissiveIntensity:.16});const fm=F.steel?steel:tw;batch(flat,wd,fm);batch(flat,eave,fm);batch(flat,brace,fm);batch(flat,strap,zinc);batch(flat,ply,new THREE.MeshStandardMaterial({color:0xc39a66,roughness:.8}));
  // deck: pine boards, wedge strips that let the rain run east, metal sheet with standing seams, a gutter on the east edge
  const wedge=(x0,x1,z0,z1,a,b,m)=>{const g=new THREE.BoxGeometry(x1-x0,1,z1-z0).translate((x0+x1)/2,0,(z0+z1)/2),q=g.attributes.position;for(let i=0;i<q.count;i++)q.setY(i,(q.getY(i)>0?b:a)(q.getX(i)));g.computeVertexNormals();return add(flat,g,m)};
  if(SL){for(const[p,q]of[[XW,XC],[XC,XR]]){wedge(p,q,ZN,ZX,x=>yd+und(x),x=>yd+und(x)+.03,pine);const p1=p===XW?p-.05:p,q1=q===XR?q+.05:q;wedge(p1,q1,ZN-.05,ZX+.05,x=>yd+und(x)+.03,x=>yd+und(x)+.09,sheet);
    for(const z of[ZN,ZX])wedge(p,q,z-.02,z+.02,x=>yd+und(x)-.13,x=>yd+und(x)+.03,wood);
    for(const z of[ZK,Z1])wedge(Math.max(p,X0),Math.min(q,X1),z-.03,z+.03,()=>c1,x=>yd+und(x),z===ZK?white:wood);
    wedge(Math.max(p,X0),Math.min(q,X1),Z0-.05,Z0-.042,()=>c1,x=>yd+und(x),M.glass).castShadow=false}
   const s=[],y=x=>yd+und(x)+.105;for(let z=ZN+.4;z<ZX;z+=.45)for(const x of[XW-.05,XR+.05])s.push(stick([x,y(x),z],[XC,y(XC),z],.025,.035));for(const p of[XC-.16,XC])wedge(p,p+.16,ZN-.05,ZX+.05,x=>yd+und(x)+.09,x=>yd+und(x)+.135,sheet);batch(flat,s,sheet);
   for(const[e,xe]of[[-1,XW],[1,XR]]){const ye=yd+und(xe);bx(flat,Math.min(xe,xe+e*.04),ye-.15,ZN,Math.max(xe,xe+e*.04),ye+.03,ZX,wood);bx(flat,Math.min(xe+e*.05,xe+e*.18),ye-.05,ZN-.05,Math.max(xe+e*.05,xe+e*.18),ye+.07,ZX+.05,steel);
    const pipe=(g,x,z)=>{add(g,stick([xe+e*.1,ye-.04,z],[x,TOP-.1,z],.07,.07),steel);add(g,new THREE.CylinderGeometry(.045,.045,TOP-.05+LIFT,10).translate(x,(TOP-.05-LIFT)/2,z),steel)};
    if(e>0)for(const z of[Z0-.05,Z1+.05])pipe(flat,X1+.27,z);else{pipe(flat,X0-.27,Z1+.05);pipe(pw[0],X0-.27,Z0-.05);pipe(pw[1],X0-.53,Z0-.05)}}
  }else{
  bx(flat,XW,yd,ZN,XR,yd+.03,ZX,pine);
  wedge(XW,XR,ZN,ZX,()=>yd+.03,yTop,wood);wedge(XW-.05,XR+.05,ZN-.05,ZX+.05,yTop,x=>yTop(x)+.05,sheet);
  {const s=[];for(let z=ZN+.4;z<ZX;z+=.45)s.push(stick([XW-.05,yTop(XW-.05)+.065,z],[XR+.05,yTop(XR+.05)+.065,z],.025,.035));batch(flat,s,sheet)}
  bx(flat,XR+.05,yd-.02,ZN-.05,XR+.18,yd+.1,ZX+.05,steel);
  for(const z of[Z0-.05,Z1+.05]){const x=X1+.27;add(flat,stick([XR+.1,yd-.02,z],[x,TOP-.1,z],.07,.07),steel);add(flat,new THREE.CylinderGeometry(.045,.045,TOP-.05+LIFT,10).translate(x,(TOP-.05-LIFT)/2,z),steel)}
  }
  // the 15 cm between the beams and the deck: glass around the living room, boards around the rest
  for(const x of[X0,X1]){bx(flat,x-.004,c1,Z0,x+.004,yd,ZK,M.glass,{cast:false});bx(flat,x-.03,c1,ZK,x+.03,yd,Z1,wood)}if(!SL){bx(flat,X0,c1,Z0-.05,X1,yd,Z0-.042,M.glass,{cast:false});bx(flat,X0,c1,Z1-.03,X1,yd,Z1+.03,wood)}
  const zl=(rows[1][2]+rows[1][3])/2;add(flat,new THREE.CylinderGeometry(.01,.01,yd+und(XC)-2.5,6).translate(XC,(yd+und(XC)+2.5)/2,zl),steel);add(flat,new THREE.SphereGeometry(.17,20,14).translate(XC,2.35,zl),new THREE.MeshStandardMaterial({color:0xfff1d8,emissive:0xffd59a,emissiveIntensity:.9}))}
 // concrete grid roof: equal squares inside and outside, boards on top seen from below. A rib lands on every column
 for(const k in GRID.over){const g=hung[k],[oW,oE,oN,oS]=GRID.over[k],{rib:t,deep:D,out,up,nx,bays}=GRID,c1=CONC.y1,y=c1+.02,dx=(X1-X0)/nx,xs=[],zs=[];for(let i=oW;i>0;i--)xs.push(X0-out*i);for(let i=oN;i>0;i--)zs.push(Z0-out*i);
  for(let i=0;i<=nx;i++)xs.push(X0+dx*i);for(let i=1;i<=oE;i++)xs.push(X1+out*i);
  [[Z0,ZK],[ZK,Z1]].forEach(([a,b],k)=>{for(let i=0;i<[bays[0],back][k];i++)zs.push(a+(b-a)*i/[bays[0],back][k])});zs.push(Z1);for(let i=1;i<=oS;i++)zs.push(Z1+out*i);
  const xa=xs[0],xb=xs[xs.length-1],za=zs[0],zb=zs[zs.length-1],wall=x=>x===X0||x===X1;
  // boards, laid along the house, 14 cm wide with a dark joint
  bx(g,xa,y+.012,za,xb,y+.04,zb,joint);{const w=[[],[],[]];let i=0;for(let x=xa+.002;x<xb;x+=.14,i++)w[(i*7+(i>>2))%3].push(new THREE.BoxGeometry(Math.min(.134,xb-x),.03,zb-za).translate(x+.067,y+.015,(za+zb)/2));w.forEach((l,k)=>batch(g,l,board[k]))}
  bx(g,xa+t,y+.04,za+t,xb-t,y+.13,zb-t,sheet);
  for(const x of xs.slice(1,-1)){if(wall(x)){bx(g,x-CONC.w,c1-.01,Z0,x+CONC.w,y,Z1,col);for(const[a,b]of[[za,Z0],[Z1,zb]])bx(g,x-t,y-D,a,x+t,y,b,col)}else bx(g,x-t,y-D,za,x+t,y,zb,col)}
  for(const z of zs.slice(1,-1)){bx(g,xa,y-D+.001,z-t,xb,y-.001,z+t,col);if(z===Z0||z===ZK||z===Z1)bx(g,X0,c1-.01,z-CONC.w,X1,y-.001,z+CONC.w,col)}
  for(const x of[xa,xb])bx(g,x-t,y-D-.004,za-t,x+t,y+up,zb+t,col);for(const z of[za,zb])bx(g,xa+t,y-D-.004,z-t,xb-t,y+up,z+t,col);
  const li=[];for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++)if((i+j)%2===0)li.push(new THREE.CylinderGeometry(.04,.04,.014,14).translate((xs[i]+xs[i+1])/2,y-.006,(zs[j]+zs[j+1])/2));
  batch(g,li,new THREE.MeshStandardMaterial({color:0xfff0d0,emissive:0xffd090,emissiveIntensity:2.4}),{cast:false});
  for(const x of[X0-.27,X1+.27])for(const z of[Z0-.05,Z1+.05])add(g,new THREE.CylinderGeometry(.045,.045,y+LIFT,10).translate(x,(y-LIFT)/2,z),col)}
 // (see TIMBER) four slopes on exposed wood trusses
 {const g=hung.timber,{side:sd,end:en,slope:SL,at,gap,n}=TIMBER,c1=CONC.y1,Y=c1+.075,W=X1-X0+2*sd,H=W/2,xa=X0-sd,xb=X1+sd,za=Z0-en,zb=Z1+en,XM=(xa+xb)/2,h2=.15*Math.hypot(1,SL),
   und=d=>Y+at+SL*(d-sd),mid=d=>und(d)+h2/2,top=d=>und(d)+h2;   // d: distance in from the eave
  const wm=c=>new THREE.MeshStandardMaterial({map:M.wood.map,color:c,roughness:.75,emissive:0xa57848,emissiveIntensity:.34}),tm=wm(0xf6d2a8),tm2=wm(0xffe4c2),tm3=wm(0xe0b080),iron=new THREE.MeshStandardMaterial({color:0x222222,roughness:.6,metalness:.4});
  const A=[],Bm=[],C=[],bolts=[],post=(x,z,y1,w=.14,d=.07)=>C.push(new THREE.BoxGeometry(w,y1-c1,d).translate(x,(c1+y1)/2,z));
  const prism=(l,q,z,t)=>{const s=new THREE.Shape(q.map(p=>new THREE.Vector2(X0+p[0],Y+p[1])));l.push(new THREE.ExtrudeGeometry(s,{depth:t,bevelEnabled:false}).translate(0,0,z-t/2))};
  // Under the corner beams and the short beams of the two end slopes: a second timber layer resting on the concrete, and between the two a continuous filler strip,
  // 7 cm wide, flush with the faces. drop: its height, so that the seat cut in the lower timber stays about 2.5 cm (3.5 cm on the long sides, 7 cm at the ends and corners).
  // under: the filler and the lower timber from point a to point b (both on the axis of the upper timber); cut: give the two of them one slanted inner end
  const under=(a,b,drop,cut)=>{const V=p=>new THREE.Vector3(...p),u=V(b).sub(V(a)),L=u.length(),v=new THREE.Vector3();u.normalize();
   for(const[c,ht]of[[drop/2+h2/2,drop*.97],[h2+drop,.148]]){const down=p=>[p[0],p[1]-c,p[2]],s=stick(down(a),down(b),.069,ht);
    if(cut){const at_=s.attributes.position,a0=V(down(a));for(let i=0;i<at_.count;i++){v.fromBufferAttribute(at_,i);const q=v.clone().sub(a0),t=q.dot(u);if(t>L-.01){const depth=V(b).y+u.y*(t-L)-h2/2-v.y;v.addScaledVector(u,-.35*Math.max(0,depth)/(h2+drop));at_.setXYZ(i,v.x,v.y,v.z)}}s.computeVertexNormals()}
    A.push(s)}};
  // a short beam of the two end slopes: two timbers side by side on their fillers and lower timbers, bolted. at: plan point p m in from the eave; side: across the beam
  const short=(at,side,len,edge)=>{const end=Math.min(len,edge+1.5),drop=edge===sd?.036:.072;for(const o of[-.036,.036]){const q=(p,y)=>{const[x,z]=at(p);return[x+side[0]*o,y,z+side[1]*o]};C.push(stick(q(0,mid(0)),q(len,mid(len)),.069,.148));under(q(0,mid(0)),q(end,mid(end)),drop,end<len);
     for(let p=.25;p<end-(end<len?.45:.15);p+=.3){if(Math.abs(p-edge)<.2)continue;const[x,,z]=q(p,0);bolts.push(new THREE.BoxGeometry(.035,.012,.035).translate(x,und(p)-h2-drop-.004,z))}}};
  // one truss: flat timber and sloping timbers in the middle layer, a pair of level timbers at each foot and the pairs of struts and posts outside them
  const truss=z=>{prism(A,TRUSS.tie,z,.07);const m=H-sd;
   prism(Bm,[[-sd,at-SL*sd],[m,at+SL*m],[m,at+SL*m+h2],[-sd,at-SL*sd+h2]],z,.07);prism(Bm,[[m,at+SL*m],[W-sd,at-SL*sd],[W-sd,at-SL*sd+h2],[m,at+SL*m+h2]],z,.07);
   for(const o of[-.07,.07]){for(const q of TRUSS.side)prism(C,q,z+o,.069);for(const q of TRUSS.mid)prism(Bm,q,z+o,.069)}
   for(const[x,y]of TRUSS.bolt)for(const s of[-1,1])bolts.push(new THREE.BoxGeometry(.05,.05,.012).translate(X0+x,Y+y,z+s*.111))};
  const z0=za+H,z1=zb-H;for(let i=0;i<n;i++)truss(z0+(z1-z0)*i/(n-1));truss(z0+.215);truss(z1-.215);
  // at each end: the corner beams (two wide, two high), the short beams on the two slopes, and short blocks that carry them on the concrete beams
  for(const[ze,s]of[[za,1],[zb,-1]]){for(const[xe,e]of[[xa,1],[xb,-1]]){const P=(d,y,o)=>[xe+e*d+o*e*.707,y,ze+s*d-o*s*.707];
     for(const o of[-.0355,.0355]){Bm.push(stick(P(0,mid(0),o),P(H,mid(H),o),.069,.148));under(P(0,mid(0),o),P(4.8,mid(4.8),o),.072,false)}
     for(let d=.2;d<4.75;d+=.141)if(d<1.7||d>2.1)bolts.push(new THREE.BoxGeometry(.05,.012,.05).translate(xe+e*d,und(d)-.233,ze+s*d));
     for(const d of[.85,2.35,3.85])short(p=>[xe+e*p,ze+s*d],[0,1],d,sd)}
   for(const x of[.85,2.35,3.85,5.35,6.85,8.35,9.85]){const k=Math.min(x,W-x);short(p=>[xa+x,ze+s*p],[1,0],k,en)}}
  batch(g,A,tm3);batch(g,Bm,tm);batch(g,C,tm2);batch(g,bolts,iron);
  // boards on top, seen from below (along the house on the long slopes, across it on the two ends), a dark layer in their joints, and a metal sheet against the rain
  const quad=(l,p,t)=>{const v=[...p,...p.map(q=>[q[0],q[1]+t,q[2]])],F=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]],P=[],U=[];
   for(const f of F)for(const i of[0,1,2,0,2,3]){const q=v[f[i]];P.push(...q);U.push((q[0]+q[2])*.5,(q[0]-q[2])*.5+q[1])}
   const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(P,3));b.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));b.computeVertexNormals();l.push(b)};
  const bl=[[],[],[]],J=[],S=[],BW=.12;
  for(let d=0,i=0;d<H-.001;d+=BW,i++){const a=d+.004,b=Math.min(d+BW,H),l=bl[(i*7+(i>>2))%3];
   for(const[xe,e]of[[xa,1],[xb,-1]])quad(l,[[xe+e*a,top(a),za+a],[xe+e*b,top(b),za+b],[xe+e*b,top(b),zb-b],[xe+e*a,top(a),zb-a]],.022);
   for(const[ze,s]of[[za,1],[zb,-1]])quad(l,[[xa+a,top(a),ze+s*a],[xa+b,top(b),ze+s*b],[xb-b,top(b),ze+s*b],[xb-a,top(a),ze+s*a]],.022)}
  const faces=(l,dy,t)=>{for(const[xe,e]of[[xa,1],[xb,-1]])quad(l,[[xe,top(0)+dy,za],[XM,top(H)+dy,za+H],[XM,top(H)+dy,zb-H],[xe,top(0)+dy,zb]],t);
   for(const[ze,s]of[[za,1],[zb,-1]])quad(l,[[xa,top(0)+dy,ze],[XM,top(H)+dy,ze+s*H],[XM,top(H)+dy,ze+s*H],[xb,top(0)+dy,ze]],t)};
  faces(J,.024,.004);faces(S,.05,.025);
  for(const[ze,s]of[[za,1],[zb,-1]])for(const xe of[xa,xb])S.push(stick([xe,top(0)+.085,ze],[XM,top(H)+.085,ze+s*H],.2,.03));
  S.push(stick([XM,top(H)+.085,za+H-.05],[XM,top(H)+.085,zb-H+.05],.24,.04));
  bl.forEach((l,k)=>batch(g,l,board[k]));batch(g,J,joint);const sh=sheet.clone();sh.side=2;batch(g,S,sh);
  {const y=top(0),E=(a,b,c,d,y0,y1,m)=>bx(g,a,y0,b,c,y1,d,m);for(const[a,b,c,d]of[[xa-.03,za-.03,xb+.03,za],[xa-.03,zb,xb+.03,zb+.03],[xa-.03,za,xa,zb],[xb,za,xb+.03,zb]])E(a,b,c,d,y-.02,y+.075,tm3);
   for(const[a,b,c,d]of[[xa-.14,za-.14,xb+.14,za-.04],[xa-.14,zb+.04,xb+.14,zb+.14],[xa-.14,za-.04,xa-.04,zb+.04],[xb+.04,za-.04,xb+.14,zb+.04]])E(a,b,c,d,y-.02,y+.07,steel);
   for(const x of[X0-.27,X1+.27])for(const z of[Z0-.05,Z1+.05]){const xe=x<XM?xa-.09:xb+.09;add(g,stick([xe,y,z],[x,TOP-.1,z],.07,.07),steel);add(g,new THREE.CylinderGeometry(.045,.045,TOP-.1+LIFT,10).translate(x,(TOP-.1-LIFT)/2,z),steel)}}
  // above the concrete beams: glass around the living room, boards around the rest
  {const ys=und(sd)+h2,ye=und(en)+h2;for(const x of[X0,X1]){bx(g,x-.004,c1,Z0,x+.004,ys,ZK,M.glass,{cast:false});bx(g,x-.03,c1,ZK,x+.03,ys,Z1,wood)}bx(g,X0,c1,Z0-.008,X1,ye,Z0,M.glass,{cast:false});bx(g,X0,c1,Z1-.03,X1,ye,Z1+.03,wood)}
  const zl=z0+gap*1.5,yl=und(H)-.02;add(g,new THREE.CylinderGeometry(.01,.01,yl-2.5,6).translate(XM,(yl+2.5)/2,zl),steel);add(g,new THREE.SphereGeometry(.17,20,14).translate(XM,2.35,zl),new THREE.MeshStandardMaterial({color:0xfff1d8,emissive:0xffd59a,emissiveIntensity:.9}))}
 // flat ceiling over bedroom, bathrooms, lift and corridor
 bx(ceil,X0+.1,TOP,-21.2+S,X1-.1,TOP+.04,Z1-.1,white);
 // ---- stairs down, one set per lower floor. 'old': 4 m, 15 steps, turn under the pantry, 8 back. 'new': 5 m, 17 steps, turn, 17 back; the lower half stands between the walls of the lower plan
 const steps={old:new THREE.Group(),new:new THREE.Group()};if(!PLANS[plan].closed)upper.add(steps.old,steps.new);
 {const ST=[],y0=-4,r=4/23,zt=[-21.15+SS,-20.05+SS],zb=[-19.95+SS,-18.85+SS];for(let i=0;i<14;i++)ST.push(new THREE.BoxGeometry(.3,.06,1.08).translate(hole[0]+.145+i*.289,-r*(i+1)-.03,(zt[0]+zt[1])/2));for(let i=0;i<8;i++)ST.push(new THREE.BoxGeometry(.3,.06,1.08).translate(hole[2]-.145-i*.289,-r*(16+i)-.03,(zb[0]+zb[1])/2));
  batch(steps.old,ST,wood);bx(steps.old,hole[2],-r*15-.12,hole[1],3.5,-r*15,hole[3],M.conc);
  bx(steps.old,hole[0]-.12,y0,hole[1]-.12,3.62,-.02,hole[1],white);bx(steps.old,hole[0]-.12,y0,hole[3],3.62,-.02,hole[3]+.12,white);bx(steps.old,3.5,y0,hole[1],3.62,-.02,hole[3],white);bx(steps.old,hole[0]-.12,y0,hole[1],hole[0],-r*2-.2,hole[3],white);bx(steps.old,hole[0],y0-.1,hole[1],3.5,y0,hole[3],M.path);
 {const ST=[],Y=-5,n=17,r=-Y/34,t=4.05/16,z=[-21.15+SS,-20.05+SS,-19.95+SS,-18.85+SS],c0=Y+2.75;for(let i=0;i<n-1;i++){ST.push(new THREE.BoxGeometry(t+.01,.05,1.08).translate(hole[0]+t*(i+.5),-r*(i+1)-.025,(z[0]+z[1])/2),new THREE.BoxGeometry(t+.01,.05,1.08).translate(hole[2]-t*(i+.5),-r*(n+i+1)-.025,(z[2]+z[3])/2))}
  batch(steps.new,ST,wood);bx(steps.new,hole[2],-r*n-.12,hole[1],3.5,-r*n,hole[3],M.conc);
  bx(steps.new,hole[0]-.12,c0,hole[1]-.12,3.62,-.02,hole[1],white);bx(steps.new,hole[0]-.12,c0,hole[3],3.62,-.02,hole[3]+.12,white);bx(steps.new,3.5,c0,hole[1],3.62,-.02,hole[3],white);bx(steps.new,hole[0]-.12,c0,hole[1],hole[0],-r*2-.2,hole[3],white);
  bx(steps.new,hole[0],-r*n-.02,-20.02+SS,hole[2],-r*n+.02,-19.98+SS,steel)}
  if(!PLANS[plan].closed){bx(upper,hole[0],.9,-20.03+SS,hole[2],.95,-19.97+SS,steel);for(let i=0;i<=8;i++)bx(upper,hole[0]+i*.5,-.0,-20.015+SS,hole[0]+i*.5+.02,.9,-19.985+SS,steel);bx(upper,hole[0]-.0,0,-19.97+SS,hole[0]+.03,1,hole[3],M.glass,{cast:false})}}
 // ---- lift platform
 if(!PLANS[plan].closed){bx(upper,-1.6,.045,-18.55+SL_,-.35,.09,-17.1+SL_,steel);bx(upper,-.32,.045,-18.6+SL_,-.2,TOP-.1,-17.05+SL_,steel);bx(upper,-1.6,.09,-18.55+SL_,-.35,1.1,-18.52+SL_,M.glass,{cast:false});}
 // ---- curtain at the toilet window, drawn to the north side so the view to the forest stays open
 if(PLANS[plan].curtain){const[a,b]=PLANS[plan].curtain,x=X1-.18,l=[];for(let i=0;i<7;i++)l.push(new THREE.CylinderGeometry(.026,.032,2.56,10).translate(x+(i%2?.018:-.018),1.35,a+.045+i*.042));batch(upper,l,M.cloth);
  add(upper,new THREE.CylinderGeometry(.012,.012,b-a,10).rotateX(Math.PI/2).translate(x,2.65,(a+b)/2),steel);for(const z of[a+.02,b-.02])bx(upper,x,2.638,z-.008,X1-.1,2.662,z+.008,steel)}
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
 add(slope,new THREE.CylinderGeometry(.01,.01,1.7,6).translate(XC,3.7,ZR),steel);add(slope,new THREE.SphereGeometry(.17,20,14).translate(XC,2.75,ZR),new THREE.MeshStandardMaterial({color:0xfff1d8,emissive:0xffd59a,emissiveIntensity:.9}));
 let beam='now',closed=false,lit=false,door='dbl',level='slope';
 const show=()=>{const dbl=door==='dbl',up=beam==='conc',f=up&&lit,fl=up&&level!=='slope';const tb=fl&&level==='timber';slope.visible=pipes.visible=!fl;frame.visible=!fl||tb;{const gr=fl&&level in GRID.over;ext.visible=fl&&!gr&&!tb;col.map=gr?cem:colMap;col.color.set(gr?0xffffff:0xd8d4ca)}for(const k in hung)hung[k].visible=fl&&k===level;for(const i of[0,1])T3[i].visible=i===(dbl?1:0),T4[i].forEach(g=>g.visible=i===(dbl?1:0));for(const k in T2){const t=T2[k],n=dbl?1:door==='side'&&t.length>2?2:0;t.forEach((g,i)=>g.visible=i===n)}for(const g of fire)g.visible=f&&lit==='brick';for(const k in hearth)for(const g of hearth[k])g.visible=f&&lit===k;pane2.visible=!(f&&hearth[lit]);for(const g of[...noFire,pane1])g.visible=!f;roof.position.y=up?LIFT:0;ceil.position.y=up?-LIFT-(fl?FLAT.ceil:0):0;wallG.std.visible=up;wallG.old.visible=!up;for(const k in style){const q=style[k],on=k===beam;q.beams.visible=q.track.visible=on;q.shut.visible=on&&closed;q.open.visible=on&&!closed}};show();
 return{roof,feet:FEET,level(k){for(const q in steps)steps[q].visible=q===k},fire(k){lit=k===true?'brick':k==='off'?false:k;show()},doorway(k){door=k;show()},roofs(k){level=hung[k]?k:'slope';show()},doors(on){closed=on;show()},beams(k){beam=style[k]?k:'now';show()},hole:PLANS[plan].closed?[0,0,0,0]:[hole[0]-.1,hole[1]-.1,3.6,hole[3]+.1]}}
