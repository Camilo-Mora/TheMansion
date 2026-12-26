// The wide garden around the two stone walls, with the walkway moved out around it (View menu, "Wide garden").
// Drawn for the plan without the bedroom: stone walls at x=-3.2 (west, doors park there) and z=-12.8 (south). The roof reaches about 2.3 m out,
// so only the outer part of the bed gets rain. Plants are a sketch, not chosen species.
import * as THREE from 'three';
export function buildGarden({upper,M}){
 const T=THREE,group=new T.Group();upper.add(group);let s=11;const r=()=>(s=s*16807%2147483647)/2147483647;
 const mat=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:1,...o}),soil=mat(0x3a2c20),leaf=new T.MeshStandardMaterial({color:0xffffff,roughness:.9,side:2}),rock=mat(0x9a9284,{flatShading:true});
 const g=group;
 const tuft=(n,spread,w)=>{const p=[];for(let i=0;i<n;i++){const a=r()*6.283,l=(.3+r()*.7)*spread,h=.65+r()*.35,x0=Math.cos(a)*.16*spread*r(),z0=Math.sin(a)*.16*spread*r(),px=-Math.sin(a)*w,pz=Math.cos(a)*w;let P=null;
 for(let k=0;k<=4;k++){const t=k/4,q=l*t*t,y=h*(t-.22*t*t*t)*1.05,ww=(1-t*.95),L=[x0+Math.cos(a)*q-px*ww,y,z0+Math.sin(a)*q-pz*ww],R=[x0+Math.cos(a)*q+px*ww,y,z0+Math.sin(a)*q+pz*ww];if(P)p.push(...P[0],...P[1],...R,...P[0],...R,...L);P=[L,R]}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(p),3));g.computeVertexNormals();const n2=g.attributes.normal;for(let i=0;i<n2.count;i++)n2.setXYZ(i,n2.getX(i)*.4,.85,n2.getZ(i)*.4);return g};
const G1=[0,1,2].map(()=>tuft(60,.62,.011)),lf=(()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([0,0,0,.5,.45,.12,0,1,0,0,0,0,0,1,0,-.5,.45,.12]),3));g.computeVertexNormals();return g})();
const inst=(g,geo,list)=>{if(!list.length)return;const m=new T.InstancedMesh(geo,leaf,list.length),o=new T.Object3D(),c=new T.Color();list.forEach((t,i)=>{o.position.set(t.x,t.y||0,t.z);o.rotation.set(t.rx||0,t.ry??r()*6.3,t.rz||0,'YXZ');o.scale.set(t.w,t.h,t.w);o.updateMatrix();m.setMatrixAt(i,o.matrix);c.setHSL(...t.c);m.setColorAt(i,c)});m.castShadow=m.receiveShadow=true;g.add(m)};
const spread=(geos,g,l)=>geos.forEach((q,k)=>inst(g,q,l.filter((_,i)=>i%geos.length===k)));
const green=()=>[.2+r()*.09,.38+r()*.2,.2+r()*.14],sage=()=>[.22+r()*.1,.14+r()*.12,.36+r()*.14];
const cat=(pts,n=14)=>new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])),false,'centripetal').getPoints(pts.length*n).map(v=>[v.x,v.z]);
 const flat=(q,y,h,m)=>{const sh=new T.Shape(q.map(p=>new T.Vector2(p[0],-p[1]))),e=new T.Mesh(new T.ExtrudeGeometry(sh,{depth:h,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,y,0),m);e.receiveShadow=true;g.add(e)};
 const conc=M.deck;
 // terrace pushed out so the walkway passes outside the garden
 const ext=cat([[-6.5,-23],[-7.2,-20.5],[-8,-18],[-8.3,-15.5],[-8.2,-13],[-8.2,-10.8],[-7.4,-8.8],[-6.2,-7.9]]);flat([...ext,[-3,-8],[-3,-12.8],[-5,-13],[-5,-23]],-.3,.304,conc);
 // garden: from outside the covered path at the doors, round the corner, along the south wall
 const outer=cat([[-4.75,-18],[-5.6,-18.1],[-6.55,-17],[-6.9,-15.4],[-6.6,-13.8],[-6.95,-12.2],[-6.4,-10.3],[-4.9,-9.5],[-3,-9.3],[-1.2,-9.9],[.6,-9.5],[2.4,-9.2],[3.8,-9.9],[3.95,-11.4],[3.6,-12.7]]);
 const poly=[...outer,[-3.02,-12.7],[-3.02,-12.58],[-3.42,-12.58],[-3.42,-13.02],[-3.32,-13.02],[-3.32,-16.08],[-4.6,-16.2],[-4.75,-17]];
 flat(poly,0,.035,soil);
 const nr=(i)=>{const a=outer[Math.max(i-1,0)],b=outer[Math.min(i+1,outer.length-1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[-(b[1]-a[1])/l,(b[0]-a[0])/l]};
 flat([...outer,...outer.map((p,i)=>{const n=nr(i);return[p[0]+n[0]*.12,p[1]+n[1]*.12]}).reverse()],0,.1,mat(0xb9b5ab));
 const inP=(x,z)=>{let k=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])k=!k}return k};
 const core=mat(0x22331a),trunk=mat(0x5a4a38);
 const crown=(l,a,y,c,p,q,s,hue)=>{const m=new T.Mesh(new T.IcosahedronGeometry(1,2),core);m.scale.set(p*.7,q*.72,s*.7);m.position.set(a,y,c);m.castShadow=true;g.add(m);
  for(let i=0,n=Math.round(620*(p+s));i<n;i++){const u=r()*2-1,t=r()*6.283,v=Math.sqrt(1-u*u),R=.75+r()*.34,nx=v*Math.cos(t),nz=v*Math.sin(t);l.push({x:a+nx*p*R,y:y+u*q*R,z:c+nz*s*R,ry:Math.atan2(nx,nz)+(r()-.5)*1.2,rx:.6+(r()-.5)*1.5-u*.5,rz:(r()-.5)*1.4,w:.055+r()*.035,h:.085+r()*.045,c:[hue+r()*.05,.3+r()*.2,.13+r()*.16]})}};
 const bush=(x,z,rad,h,hue)=>{const l=[],n=Math.max(2,Math.round(h*2.6));for(let i=0;i<n;i++){const f=i/Math.max(n-1,1),k=.65+.35*Math.sin(Math.PI*(.2+.65*f)),a=i*2.4;crown(l,x+Math.cos(a)*rad*.3,.3+f*(h-.65),z+Math.sin(a)*rad*.3,rad*k*.85,.38,rad*k*.85,hue)}inst(g,lf,l)};
 const tree=(x,z,h,hue)=>{const l=[];for(const[dx,dz]of[[-.12,0],[.1,.08],[.02,-.12]]){const A=new T.Vector3(x+dx*.4,0,z+dz*.4),B=new T.Vector3(x+dx*3,h*.72,z+dz*3),d=B.clone().sub(A),m=new T.Mesh(new T.CylinderGeometry(.025,.045,d.length(),7),trunk);m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());m.castShadow=true;g.add(m);crown(l,B.x,B.y+.15,B.z,.5,.38,.5,hue)}inst(g,lf,l)};
 for(const b of[[-5.15,-17.4,.45,2.1,.24],[-5.05,-16.55,.5,2.5,.27],[-5.0,-15.75,.4,1.8,.23],[-3.95,-13,.42,2.1,.26],[-4.7,-12.3,.5,1.5,.22],[-3.6,-11.9,.45,1.9,.24],[-1.9,-12.1,.55,2.2,.26],[1.5,-12.1,.5,1.7,.23],[2.7,-12,.55,2.4,.27],[-5.6,-14.7,.45,1.1,.21],[-.3,-10.9,.5,.9,.2],[-5.3,-11,.55,1,.25]])bush(...b);
 for(const t of[[-6.05,-16.1,3.1,.25],[-5.95,-11.3,3.4,.23],[3.1,-10.4,2.9,.26]])tree(...t);
 const lo=[],gl=[];for(let i=0;i<60000;i++){const x=-7.1+r()*11.2,z=-18.2+r()*9.2;if(!inP(x,z))continue;if(gl.length<20000)gl.push({x,z,y:.03+r()*.09,w:.055+r()*.035,h:.075+r()*.035,rx:.5+r()*.9,c:green()});if(i%45===0)lo.push({x,z,w:.3+r()*.2,h:.24+r()*.2,c:r()<.3?sage():green()})}inst(g,lf,gl);spread(G1,g,lo);
 for(let i=0,n=0;i<900&&n<55;i++){const x=-7.1+r()*11.2,z=-18.2+r()*9.2;if(!inP(x,z))continue;n++;const q=new T.Mesh(new T.IcosahedronGeometry(.08+r()*.11,1),rock);q.position.set(x,.06,z);q.scale.set(1.3,.7,1);q.rotation.y=r()*6;q.castShadow=q.receiveShadow=true;g.add(q)}
 // lights washing the stone, on at dusk
 const lamps=[],bulb=mat(0xffd9a0,{emissive:0xffb45e,emissiveIntensity:0});
 for(const[x,z,tx,tz]of[...[-2.1,.25,2.6].map(x=>[x,-12.4,x,-12.72]),...[-15.75,-14.5,-13.3].map(z=>[-3.6,z,-3.32,z])]){const l=new T.SpotLight(0xffb45e,0,4.5,.42,.7,1.6);l.position.set(x,.12,z);l.target.position.set(tx,2.3,tz);g.add(l,l.target);lamps.push(l);const c=new T.Mesh(new T.CylinderGeometry(.04,.04,.1,12),bulb);c.position.set(x,.09,z);g.add(c)}
 return{group,dusk(on){lamps.forEach(l=>l.intensity=on?38:0);bulb.emissiveIntensity=on?2:0}};
}
