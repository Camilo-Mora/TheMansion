// The entrance (Road menu): round yard, one stone wall to the stairs, floating path and a square stair core with a viewing
// deck on top. Lines, ground and planting come from entrance.py (geom.json, opt.walk), which reads the floor plan
// "Entrance - round yard". Plan u east, v north; viewer x=u, z=-v. House floor 0, parking -10. Sketch sizes, not engineered.
import * as THREE from 'three';
export function buildEntrance({g,o,add,bx,slab,M,gcol}){
 const T=THREE,F=o.floor,e=o.e;let s=23;const rnd=()=>(s=s*16807%2147483647)/2147483647;
 const mat=(c,x={})=>new T.MeshStandardMaterial({color:c,roughness:.9,...x});
 const soil=mat(0x3a2c20),floor=mat(0x9c9890,{roughness:.6}),slat=mat(0x7a4a26,{roughness:.65}),ceil=mat(0x6e4020,{roughness:.6,emissive:0x3a1c08,emissiveIntensity:.35}),glow=mat(0xffd9a0,{emissive:0xffa648,emissiveIntensity:1.3});
 const greens=[mat(0x4d6b2c,{flatShading:true}),mat(0x6f8a3a,{flatShading:true}),mat(0x35532a,{flatShading:true})];
 const tri=(pts,m)=>{const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(new Float32Array(pts.flat()),3));G.computeVertexNormals();const mm=m.clone();mm.side=2;return add(g,G,mm)};
 const quad=(a,b,c,d,m)=>tri([a,b,c,a,c,d],m);
 slab(g,o.pads[0],F+.03,.1,floor);
 // the natural slope behind the wall, coloured like the hill
 {const pos=[],col=[];for(const q of e.cop){const v=q.map(p=>[p[0],p[2],p[1]]),run=Math.hypot(v[3][0]-v[0][0],v[3][2]-v[0][2])||1,sl=Math.abs(v[3][1]-v[0][1])/run;
   for(const i of[0,1,2,0,2,3]){pos.push(...v[i]);const k=gcol(v[i][0],v[i][2],sl);col.push(k.r,k.g,k.b)}}
  const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));G.setAttribute('color',new T.BufferAttribute(new Float32Array(col),3));G.computeVertexNormals();add(g,G,new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:2}))}
 // the garden at the foot of the wall
 for(const q of e.soil)quad(...q.map(p=>[p[0],F+.07,p[1]]),soil);
 const bush=new T.IcosahedronGeometry(1,0);
 for(const[x,z,y,r,c]of e.plants){const m=add(g,bush.clone().scale(r,r*.8,r).rotateY(rnd()*6).translate(x,y+r*.55,z),greens[c]);
  if(r>.42&&rnd()<.5){add(g,new T.CylinderGeometry(.05,.08,1.5,6).translate(x,y+.75,z),slat);add(g,bush.clone().scale(r*1.5,r*1.2,r*1.5).translate(x,y+1.8,z),greens[(c+1)%3])}}
 // short posts under the open side of the path
 for(const[x,z,y]of e.posts)if(F-.3-y>.1)add(g,new T.CylinderGeometry(.08,.08,F-.3-y,10).translate(x,(F-.3+y)/2,z),M.steel);
 // a warm line of light at the wall foot along the path, with a few lamps
 const w=e.wall;let run=0,next=6;
 for(let i=1;i<w.length-1;i++){const a=w[i],b=w[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);run+=l;if(a[0]<11.6&&a[1]>-19)continue;
  const m=add(g,new T.BoxGeometry(l+.03,.05,.5).rotateY(-Math.atan2(b[1]-a[1],b[0]-a[0])).translate((a[0]+b[0])/2,F+.11,(a[1]+b[1])/2),glow);m.scale.set(1,1,1);
  if(run>next){next+=8;const L=new T.PointLight(0xffb45e,5,6,1.6);L.position.set(a[0],F+1.2,a[1]);g.add(L)}}
 // ---- the square that rises to the house: stairs and lift only. u 5.9..11.1, v 13.2..18.4
 const x0=5.9,x1=11.1,zn=-18.4,zs=-13.2;
 slab(g,[[x0,zs],[x1,zs],[x1,zn],[x0,zn]],F+.04,.1,floor);
 bx(g,x0,F,zn,x0+.3,2.75,zs,M.conc);                                  // hill side, concrete
 bx(g,x0+.3,F,zs-.2,x1,0,zs,M.stone);bx(g,x0+.3,F,zn,x1,0,zn+.2,M.stone);
 // east face: doorway at the path, timber slats above, open to the light
 const d0=-16.0,d1=-14.6;
 bx(g,x1-.18,F,zn+.2,x1,F+3,d0,M.stone);bx(g,x1-.18,F,d1,x1,F+3,zs-.2,M.stone);bx(g,x1-.18,F+2.4,d0,x1,F+3,d1,M.conc);
 for(let z=zn+.27;z<zs-.2;z+=.26)bx(g,x1-.14,F+3,z,x1-.02,0,z+.08,slat);
 bx(g,x1,F+2.75,d0-.4,x1+.9,F+2.87,d1+.4,M.conc);{const L=new T.PointLight(0xffc27a,8,7,1.5);L.position.set(x1+.5,F+2.4,(d0+d1)/2);g.add(L)}
 // lift: glass shaft in the south-west corner, door east
 const lx0=6.2,lx1=8.15,lz0=-15.55,lz1=-13.45;
 for(const x of[lx0,lx1])for(const z of[lz0,lz1])bx(g,x-.05,F,z-.05,x+.05,2.7,z+.05,M.steel);
 for(const y of[F+2.5,-5,-2.5,0,2.6])for(const z of[lz0,lz1])bx(g,lx0,y,z-.04,lx1,y+.08,z+.04,M.steel);
 bx(g,lx1-.02,F,lz0,lx1,2.7,lz1,M.glass,{cast:false});bx(g,lx0,F,lz0-.02,lx1,2.7,lz0,M.glass,{cast:false});
 bx(g,lx0+.1,0,lz0+.1,lx1-.1,.06,lz1-.1,M.wood);
 // stairs along the north side: two flights to each 5 m, four of 2.5 m
 for(let k=0;k<4;k++){const east=k%2===0,a=east?-16.95:-18.15,b=a+1.15,y=F+2.5*k;for(let i=0;i<14;i++){const x=east?10.15-.28*(i+1):6.23+.28*i;bx(g,x,y+2.5*i/14,a,x+.3,y+2.5*(i+1)/14,b,M.conc)}
  if(east)bx(g,x0+.3,y+2.35,-18.2,6.25,y+2.5,-15.8,M.conc);else bx(g,10.15,y+2.35,-18.2,x1-.18,y+2.5,-15.8,M.conc)}
 for(const y of[-5,0])slab(g,[[8.15,zs-.2],[x1-.18,zs-.2],[x1-.18,-15.8],[8.15,-15.8]],y,.2,M.conc);
 // top storey: glass on three sides, the door to the deck in the east face
 const glass=(a,b)=>{quad([a[0],0,a[1]],[b[0],0,b[1]],[b[0],2.7,b[1]],[a[0],2.7,a[1]],M.glass);const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/1.3));
  for(let i=0;i<=n;i++){const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n;bx(g,x-.035,0,z-.035,x+.035,2.7,z+.035,M.steel)}};
 glass([x0+.3,zs],[x1,zs]);glass([x0+.3,zn],[x1,zn]);glass([x1,zn],[x1,d0]);glass([x1,d1],[x1,zs]);
 slab(g,[[x0-.2,zs+.45],[x1+.8,zs+.45],[x1+.8,zn-.45],[x0-.2,zn-.45]],3.02,.3,M.conc);slab(g,[[x0,zs],[x1,zs],[x1,zn],[x0,zn]],2.73,.05,ceil);
 {const L=new T.PointLight(0xffc27a,8,8,1.5);L.position.set(9.5,2.3,-15);g.add(L)}
 // ---- floating half-round deck to see the mountain, and the walk back to the house
 const arc=Array.from({length:33},(_,i)=>{const a=-Math.PI/2+Math.PI*i/32;return[x1+3.2*Math.cos(a),-15.8+2.6*Math.sin(a)]});
 slab(g,[[x1,zn],...arc,[x1,zs]],.02,.18,M.deck);
 const r=[[x1,zn+.04],...arc.map(p=>[x1+(p[0]-x1)*.98,-15.8+(p[1]+15.8)*.98]),[x1,zs-.04]];
 for(let i=0;i<r.length-1;i++){const p=r[i],q=r[i+1];quad([p[0],0,p[1]],[q[0],0,q[1]],[q[0],1,q[1]],[p[0],1,p[1]],M.glass);if(i%3===0)add(g,new T.BoxGeometry(.05,1.02,.05).translate(p[0],.5,p[1]),M.steel)}
 slab(g,[[3.7,-13.2],[x0,-13.2],[x0,-15],[3.7,-15]],.02,.18,M.deck);
}
