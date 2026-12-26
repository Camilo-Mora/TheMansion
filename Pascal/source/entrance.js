// The forest walk and tower (Road menu). The hill, walls and planting positions come from entrance.py (geom.json, opt.walk).
// Plan coordinates: u east, v north; viewer x=u, z=-v. House floor 0, parking -10. Sketch sizes, not engineered.
import * as THREE from 'three';
export function buildEntrance({g,o,add,bx,slab,M,gcol}){
 const T=THREE,F=o.floor,e=o.e,[cx,cz]=e.c,R=e.r;let s=23;const rnd=()=>(s=s*16807%2147483647)/2147483647;
 const mat=(c,x={})=>new T.MeshStandardMaterial({color:c,roughness:.9,...x});
 const soil=mat(0x3a2c20),floor=mat(0x9c9890,{roughness:.6}),slat=mat(0x7a4a26,{roughness:.65}),ceil=mat(0x6e4020,{roughness:.6,emissive:0x3a1c08,emissiveIntensity:.35}),glow=mat(0xffd9a0,{emissive:0xffa648,emissiveIntensity:1.3}),rock=mat(0x8d877b,{flatShading:true});
 const tri=(pts,m)=>{const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(new Float32Array(pts.flat()),3));const mm=m.clone();mm.side=2;return add(g,G,mm)};
 const quad=(a,b,c,d,m)=>tri([a,b,c,a,c,d],m);
 // plan point on a circle about the tower's curved face; angle 0 = east, +90 = north
 const P=(r,a)=>[cx+r*Math.cos(a),cz-r*Math.sin(a)],arc=(r,a0,a1,n=36)=>Array.from({length:n+1},(_,i)=>P(r,a0+(a1-a0)*i/n)),ring=(r0,r1,a0,a1)=>[...arc(r1,a0,a1),...arc(r0,a1,a0)];
 const H=Math.PI/2;
 // ---- floors and planted terraces
 slab(g,o.pads[0],F+.03,.1,floor);
 for(const[a,b,c,d,y]of e.shelf)quad([a[0],y,a[1]],[b[0],y,b[1]],[c[0],y,c[1]],[d[0],y,d[1]],soil);
 // the natural slope behind the wall, coloured like the hill
 {const pos=[],col=[];for(const q of e.cop){const v=q.map(p=>[p[0],p[2],p[1]]),run=Math.hypot(v[3][0]-v[0][0],v[3][2]-v[0][2])||1,sl=Math.abs(v[3][1]-v[0][1])/run;
   for(const i of[0,1,2,0,2,3]){pos.push(...v[i]);const k=gcol(v[i][0],v[i][2],sl);col.push(k.r,k.g,k.b)}}
  const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));G.setAttribute('color',new T.BufferAttribute(new Float32Array(col),3));add(g,G,new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:2}))}
 for(const[a,b,c,d]of e.soil)quad(...[a,b,c,d].map(p=>[p[0],F+.07,p[1]]),soil);
 for(const r of e.ring)slab(g,r,F+.16,.14,soil);
 // ---- planting: bushes, grasses, ferns, a few rocks and small trees
 const leaves=[0x3f6a2c,0x587f33,0x2f5530].map(c=>mat(c,{flatShading:true,roughness:1}));
 const clump=(x,y,z,r,k)=>{for(let i=0;i<4;i++){const q=new T.IcosahedronGeometry(r*(.55+rnd()*.35),1);q.scale(1,.75,1);add(g,q.translate(x+(rnd()-.5)*r*1.3,y+r*(.35+rnd()*.35),z+(rnd()-.5)*r*1.3),leaves[(k+(i>2))%3])}};
 const frond=mat(0x6f9440,{side:2});
 const fern=(x,y,z,l)=>{const p=[];for(let i=0;i<11;i++){const a=i/11*6.283+rnd(),c=Math.cos(a),S=Math.sin(a),h=l*(.5+rnd()*.5),m=[x+c*l*.5,y+h,z+S*l*.5],end=[x+c*l,y+h*.45,z+S*l],w=.09;p.push([x,y,z],[m[0]-S*w,m[1],m[2]+c*w],[m[0]+S*w,m[1],m[2]-c*w],[m[0]-S*w,m[1],m[2]+c*w],end,[m[0]+S*w,m[1],m[2]-c*w])}tri(p,frond)};
 e.plants.forEach(([x,z,y,r,k],i)=>{i%4===3?fern(x,y,z,.45+r*.6):clump(x,y,z,r,k);if(i%9===4){const q=new T.IcosahedronGeometry(.12+r*.3,0);q.scale(1.4,.7,1);add(g,q.translate(x+.25,y+.1,z+.2),rock)}});
 const trunk=mat(0x5a4a38);
 const tree=(x,z,h)=>{for(const[dx,dz]of[[-.25,0],[.2,.15],[0,-.2]]){const A=new T.Vector3(x,F,z),B=new T.Vector3(x+dx*2,F+h,z+dz*2),d=B.clone().sub(A),q=new T.CylinderGeometry(.025,.05,d.length(),6);q.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()));add(g,q.translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2),trunk);clump(B.x,B.y-.45,B.z,.55,1)}};
 for(const a of[-1.2,-.75,-.25,.2])tree(...P(5.55,a),2+rnd()*.7);
 // ---- the winding wooden bench along the hill side of the walk, and a warm line of light at the wall foot
 const path=e.path,n=path.length,len=[0];for(let i=1;i<n;i++)len.push(len[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
 const side=i=>{const a=path[Math.max(i-1,0)],b=path[Math.min(i+1,n-1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;let p=[-(b[1]-a[1])/l,(b[0]-a[0])/l];if(p[0]+p[1]>0)p=[-p[0],-p[1]];return p};
 const off=(i,d)=>{const p=side(i);return[path[i][0]+p[0]*d,path[i][1]+p[1]*d]};
 const ribbon=(i0,i1,d0,d1,y0,y1,m)=>{for(let i=i0;i<i1;i++){const a=off(i,d0(i)),b=off(i+1,d0(i+1)),c=off(i+1,d1(i+1)),d=off(i,d1(i));quad([a[0],y1,a[1]],[b[0],y1,b[1]],[c[0],y1,c[1]],[d[0],y1,d[1]],m);quad([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],m);quad([d[0],y0,d[1]],[c[0],y0,c[1]],[c[0],y1,c[1]],[d[0],y1,d[1]],m)}};
 const at=m=>Math.max(0,len.findIndex(l=>l>=m)),wave=i=>Math.sin(len[i]*.55)*.22;
 ribbon(at(8),at(len[n-1]-6),i=>.95+wave(i),i=>1.45+wave(i),F+.3,F+.47,M.wood);
 ribbon(at(8),at(len[n-1]-6),i=>1.05+wave(i),i=>1.25+wave(i),F,F+.3,slat);
 ribbon(at(6),at(len[n-1]-3),()=>1.98,()=>2.04,F+.05,F+.11,glow);
 for(let m=9;m<len[n-1]-4;m+=7){const p=off(at(m),1.4),L=new T.PointLight(0xffb45e,5,6,1.6);L.position.set(p[0],F+1.1,p[1]);g.add(L)}
 // ---- the half round reception: covered, wood below, garden on top, slim columns
 const c0=F+3.05;slab(g,ring(R-.05,5,-H,H),c0+.32,.3,M.conc);slab(g,ring(R,4.96,-H,H),c0+.02,.04,ceil);
 slab(g,ring(R+.2,4.6,-H+.08,H-.08),c0+.42,.1,soil);
 for(let i=0;i<34;i++){const[x,z]=P(3+rnd()*1.4,-1.35+rnd()*2.7);clump(x,c0+.38,z,.16+rnd()*.2,i%3)}
 for(const a of[-1.25,-.45,.4]){const[x,z]=P(4.8,a);add(g,new T.CylinderGeometry(.07,.07,c0-F,12).translate(x,(F+c0)/2,z),M.steel)}
 {const l=arc(4.55,-H,H,48);for(let i=0;i<48;i++)quad([l[i][0],c0-.02,l[i][1]],[l[i+1][0],c0-.02,l[i+1][1]],[l[i+1][0]*.98+cx*.02,c0-.02,l[i+1][1]*.98+cz*.02],[l[i][0]*.98+cx*.02,c0-.02,l[i][1]*.98+cz*.02],glow)}
 for(const a of[-.9,.1,1]){const[x,z]=P(3.9,a),L=new T.PointLight(0xffc27a,9,8,1.5);L.position.set(x,c0-.4,z);g.add(L)}
 {const[x,z]=P(4.2,-.85);slab(g,[[x-.9,z-.3],[x+.5,z-.5],[x+.9,z+.3],[x-.6,z+.5]],F+.5,.1,M.wood);bx(g,x-.3,F,z-.2,x+.3,F+.4,z+.2,M.steel)}
 // ---- the tower: flat on the hill side, round toward the view
 const W=5.9,S=cz+R,N=cz-R,D=[[W,S],...arc(R,-H,H),[W,N]];
 bx(g,W,F,N,W+.3,2.75,S,M.conc);bx(g,W,F,S-.3,cx,0,S,M.stone);bx(g,W,F,N,cx,0,N+.3,M.stone);
 // lift: a glass shaft and cabin on the hill side, door facing east
 const lx0=6.2,lx1=8.2,lz0=-15.6,lz1=-13.45;for(const x of[lx0,lx1])for(const z of[lz0,lz1])bx(g,x-.05,F,z-.05,x+.05,2.7,z+.05,M.steel);
 for(const y of[F+2.5,-5,-2.5,0,2.6])for(const z of[lz0,lz1])bx(g,lx0,y,z-.04,lx1,y+.08,z+.04,M.steel);
 bx(g,lx1-.02,F,lz0,lx1,2.7,lz1,M.glass,{cast:false});bx(g,lx0,F,lz1-.02,lx1,2.7,lz1,M.glass,{cast:false});
 bx(g,lx0+.1,0,lz0+.1,lx1-.1,.06,lz1-.1,M.wood);bx(g,lx0+.1,2.25,lz0+.1,lx1-.1,2.35,lz1-.1,M.wood);bx(g,lx1,0,-15.05,lx1+.04,2.1,-14,M.steel);
 // stairs along the north side: four flights of 2.5 m
 for(let k=0;k<4;k++){const east=k%2===0,z0=east?-17:-18.15,z1=z0+1.05,y=F+2.5*k;for(let i=0;i<14;i++){const x=east?10.3-.28*(i+1):6.4+.28*i;bx(g,x,y+2.5*i/14,z0,x+.3,y+2.5*(i+1)/14,z1,M.conc)}
  if(east)bx(g,W+.3,y+2.35,-18.15,6.45,y+2.5,-15.95,M.conc);else bx(g,10.3,y+2.35,-18.15,11,y+2.5,-15.95,M.conc)}
 // floors: bedroom level and house level
 for(const y of[-5,0]){slab(g,[[8.2,S],...arc(R,-H,0),[cx+R,-15.9],[8.2,-15.9]],y,.2,M.conc);slab(g,[[10.3,-15.9],[cx+R,-15.9],...arc(R,.05,.85,8),[10.3,-17.9]],y,.2,M.conc)}
 // curved face: open at the garden, wood slats up to the house floor, glass at the top with a door toward the south
 for(let a=-H+.04;a<H;a+=.085){const[x,z]=P(R,a);add(g,new T.BoxGeometry(.07,-.15-(F+3.4),.12).rotateY(a).translate(x,(F+3.4-.15)/2,z),slat)}
 for(let a=-H+.04;a<H;a+=.17){const[x,z]=P(R,a);add(g,new T.BoxGeometry(.05,c0-F,.1).rotateY(a).translate(x,(F+c0)/2,z),Math.abs(a)>.5&&a>0?slat:M.glass)}
 const door=[-1.25,-.7];for(let i=0;i<9;i++){const a=-H+Math.PI*i/9,b=a+Math.PI/9,p=P(R,a),q=P(R,b),m=(a+b)/2;add(g,new T.BoxGeometry(.05,2.65,.05).translate(p[0],1.35,p[1]),M.steel);
  if(m<door[0]||m>door[1])quad([p[0],.02,p[1]],[q[0],.02,q[1]],[q[0],2.65,q[1]],[p[0],2.65,p[1]],M.glass)}
 quad([W,0,S],[8.4,0,S],[8.4,2.7,S],[W,2.7,S],M.glass);quad([8.4,.0,S],[cx,0,S],[cx,2.7,S],[8.4,2.7,S],M.glass);quad([W,0,N],[cx,0,N],[cx,2.7,N],[W,2.7,N],M.glass);
 for(const x of[W+.3,8.4,cx]){bx(g,x-.04,0,S-.04,x+.04,2.7,S+.04,M.steel);bx(g,x-.04,0,N-.04,x+.04,2.7,N+.04,M.steel)}
 const roof=[[W-.2,S+.35],...arc(R+.55,-H,H),[W-.2,N-.35]];slab(g,roof,3.02,.3,M.conc);slab(g,D,2.73,.05,ceil);
 {const L=new T.PointLight(0xffc27a,8,8,1.5);L.position.set(10,2.3,-14.3);g.add(L)}
 // ---- out at the top: a walk that follows the tower's curve round to the house terrace
 const out=4.3,deck=[[4,cz+R],[cx,cz+R],...arc(R+.02,-H,0),...arc(out,0,-H),[4,cz+out]];
 slab(g,deck,.02,.18,M.deck);
 const rail=[...arc(out-.06,0,-H,24),[5.9,cz+out-.06]];for(let i=0;i<rail.length-1;i++){const p=rail[i],q=rail[i+1];quad([p[0],0,p[1]],[q[0],0,q[1]],[q[0],1,q[1]],[p[0],1,p[1]],M.glass);add(g,new T.BoxGeometry(.05,1.02,.05).translate(p[0],.5,p[1]),M.steel)}
}
