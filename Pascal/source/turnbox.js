// The turned stairs box (Road menu, "turned stairs box, house beside it"): two lines of stairs and the lift, 7.5 x 5.4 m outside, long side east-west.
// You walk in from the roundabout facing the lift; five steps to the right, then the stairs turn left and go up in two lines. Lift and stairs end in one resting
// area at the east end, with an open sidewalk along the south side to the pool terrace. Viewer x=u, z=-v. House floor 0, parking -10. Sketch sizes, not engineered.
import * as THREE from 'three';
export function buildTurned({g,F,add,bx,slab,M,floor,slat,ceil,quad}){
 const T=THREE,x0=5.8,x1=13.3,zn=-18.1,zs=-12.7,t=.3,TOPY=2.42,r=5/29,go=.28;
 const a=x0+t,b=x1-t,n=zn+t,s=zs-t,S0=11.5,zm=-16.3,zl=-14.8,zd=-14.65,xl=9.8;              // strip from S0 to b; lane lines zm, zl; lift from xl to S0, zd to s
 const post=(x,z,y0,y1)=>bx(g,x-.035,y0,z-.035,x+.035,y1,z+.035,M.steel);
 const glass=(p,q,y0=0,y1=TOPY,step=1.3)=>{quad([p[0],y0,p[1]],[q[0],y0,q[1]],[q[0],y1,q[1]],[p[0],y1,p[1]],M.glass);const k=Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[1]-p[1])/step));for(let i=0;i<=k;i++)post(p[0]+(q[0]-p[0])*i/k,p[1]+(q[1]-p[1])*i/k,y0,y1)};
 // floors: parking, bedroom level, house level
 bx(g,x0,F-.1,zn,x1,F+.04,zs,floor);
 // outside walls. The west one is shared with the house and stops just short of its inner face; the south one is in line with the south wall of the house
 bx(g,x0+.07,F,zn,a,TOPY,zs,M.conc);
 bx(g,x0,F,zn,x0+.08,-.05,zs,M.conc);
 bx(g,a,F,s,x1,0,zs,M.stone);bx(g,a,F,zn,x1,0,n,M.stone);
 bx(g,x0+.07,0,s,S0,TOPY,zs,M.stone);
 // east face: the door from the roundabout, wood slats above it
 const d0=-14.6,d1=-13.1;
 bx(g,b,F,n,x1,F+3,d0,M.stone);bx(g,b,F,d1,x1,F+3,s,M.stone);bx(g,b,F+2.6,d0,x1,F+3,d1,M.conc);
 for(let z=n+.1;z<s-.05;z+=.26)bx(g,x1-.16,F+3,z,x1-.02,-.2,z+.08,slat);
 for(const z of[n,s-.0])bx(g,b,F+3,z-.02,x1,-.2,z+.02,M.conc);
 for(const y of[-5.1,-.1])bx(g,b,y-.1,zn,x1,y+.1,zs,M.conc);
 // wall between the stairs and the lift, and behind the lift
 bx(g,a,F,zl,S0,TOPY,zd,M.white);bx(g,xl-.12,F,zd,xl,TOPY,s,M.white);
 for(const y of[-5,0])bx(g,a,y-.2,zd,xl-.12,y,s,M.conc);
 // lift: steel frame, glass front to the east at the three stops, the car standing at the house floor
 for(const z of[zd+.05,s-.05])bx(g,S0-.1,F,z-.05,S0,TOPY,z+.05,M.steel);
 for(const y of[F,-5,0]){bx(g,S0-.06,y+2.15,zd,S0,y+2.25,s,M.steel);bx(g,S0-.03,y+.05,zd+.1,S0-.01,y+2.15,s-.1,M.glass,{cast:false});bx(g,S0-.05,y+.05,(zd+s)/2-.02,S0,y+2.15,(zd+s)/2+.02,M.steel)}
 for(const y of[F+2.25,-5+2.25])bx(g,S0-.05,y,zd,S0,y+2.55,s,M.conc);
 bx(g,xl+.08,.0,zd+.08,S0-.08,.06,s-.08,M.wood);bx(g,xl+.08,2.1,zd+.08,S0-.08,2.16,s-.08,M.white);
 // stairs. step(k,x,z0,z1): a tread from x to x+go, top at the k-th riser of a climb that starts at y
 const xw=7.58,tread=(x,y,z0,z1)=>bx(g,x,y-r-.06,z0,x+go+.01,y,z1,M.conc),land=(xa,z0,xb,z1,y)=>bx(g,xa,y-.2,z0,xb,y,z1,M.conc);
 for(let i=0;i<4;i++)bx(g,S0,F,zm+go*(3-i),b,F+r*(i+1),zm+go*(4-i),M.conc);
 land(xw+11*go,n,b,zm,F+5*r);                                                             // corner landing
 for(let i=0;i<11;i++)tread(xw+go*(10-i),F+r*(6+i),n,zm-.03);
 land(a,n,xw,zl,F+17*r);
 for(let i=0;i<11;i++)tread(xw+go*i,F+r*(18+i),zm+.03,zl);
 land(xw+11*go,zm,S0,zl,-5);land(xw+13*go,n,S0,zm,-5);land(S0,n,b,s,-5);                   // bedroom level
 for(let i=0;i<13;i++)tread(xw+go*(12-i),-5+r*(1+i),n,zm-.03);
 land(a,n,xw,zl,-5+14*r);
 for(let i=0;i<14;i++)tread(xw+go*i,-5+r*(15+i),zm+.03,zl);
 land(S0,n,b,s,0);bx(g,S0,0,n,b,.04,s,floor);
 // glass between the two lines of stairs, following the slope, and the rail at the top
 const slope=(xa,ya,xb,yb)=>quad([xa,ya,zm],[xb,yb,zm],[xb,yb+.95,zm],[xa,ya+.95,zm],M.glass);
 slope(xw,F+17*r,xw+11*go,-5);slope(xw,-5+14*r,S0,0);slope(xw,F+17*r,xw+11*go,F+5*r);slope(xw,-5+14*r,xw+13*go,-5);
 quad([S0,0,n],[S0,0,zm],[S0,1,zm],[S0,1,n],M.glass);for(const z of[n+.05,(n+zm)/2,zm])post(S0,z,0,1.02);bx(g,S0-.03,1,n,S0+.03,1.05,zm,M.wood);
 // top storey: glass to the north and east, an opening in the south glass to the sidewalk
 const y1=TOPY,e0=11.65,e1=12.85;
 glass([a,zn+.08],[x1-.08,zn+.08],0,y1,1.55);glass([x1-.08,zn+.08],[x1-.08,zs-.08],0,y1,1.3);
 post(S0+.04,zs-.08,0,y1);post(e0,zs-.08,0,y1);post(e1,zs-.08,0,y1);bx(g,S0,2.2,zs-.11,x1,2.27,zs-.05,M.steel);quad([S0,2.27,zs-.08],[x1,2.27,zs-.08],[x1,y1,zs-.08],[S0,y1,zs-.08],M.glass);quad([e1,0,zs-.08],[x1-.08,0,zs-.08],[x1-.08,2.2,zs-.08],[e1,2.2,zs-.08],M.glass);
 // one flat roof over the box, running out over the sidewalk; it stays under the roof of the house
 const R=[[x0+.12,zn-.35],[x1+.35,zn-.35],[x1+.35,-10.95],[x0+.62,-10.95],[x0+.62,zs],[x0+.12,zs]];
 slab(g,R,TOPY+.2,.17,M.conc);slab(g,R.map(([x,z])=>[Math.max(x0+.13,Math.min(x1+.3,x)),Math.max(zn-.3,z)]),TOPY+.035,.035,ceil);
 // sidewalk: hung from the south wall over the slope, on the ground near the terrace
 const w0=-12.65,w1=-11.15,W=[[x1,w1],[x1,zs],[6.4,zs],[6.4,-9.6],[7.9,-9.6],[7.9,-10.3],[8.0,-10.72],[8.3,-11.03],[8.75,w1]];
 slab(g,W,.03,.2,M.deck);
 bx(g,e0,0,zs-t,e1,.04,zs,floor);
 for(const x of[8.9,10.35,11.8,13.15])add(g,new T.ExtrudeGeometry(new T.Shape([new T.Vector2(0,0),new T.Vector2(1.45,0),new T.Vector2(1.45,-.08),new T.Vector2(0,-.75)]),{depth:.12,bevelEnabled:false}).rotateY(-Math.PI/2).translate(x+.06,-.17,zs),M.steel);
 const rail=[[x1-.04,zs+.02],[x1-.04,w1-.04],[8.8,w1-.04],[8.32,-11.08],[8.04,-10.75]];
 for(let i=0;i<rail.length-1;i++){const p=rail[i],q=rail[i+1],l=Math.hypot(q[0]-p[0],q[1]-p[1]),k=Math.max(1,Math.round(l/1.2));quad([p[0],0,p[1]],[q[0],0,q[1]],[q[0],1,q[1]],[p[0],1,p[1]],M.glass);
  for(let j=i?1:0;j<=k;j++)post(p[0]+(q[0]-p[0])*j/k,p[1]+(q[1]-p[1])*j/k,0,1.02);add(g,new T.BoxGeometry(l+.05,.05,.06).rotateY(-Math.atan2(q[1]-p[1],q[0]-p[0])).translate((p[0]+q[0])/2,1.03,(p[1]+q[1])/2),M.wood)}
 for(const x of[8.9,11.0,x1-.04])bx(g,x-.04,1,w1-.08,x+.04,TOPY+.03,w1,M.steel);
 for(const[x,y,z,i]of[[12.2,2,-15.4,8],[12.2,F+2.4,-14.2,8],[12.2,-2.9,-15.4,6],[8.6,-1.4,-16.3,5]]){const L=new T.PointLight(0xffc27a,i,8,1.5);L.position.set(x,y,z);g.add(L)}
}
