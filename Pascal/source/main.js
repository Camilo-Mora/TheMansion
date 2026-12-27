import {build,THREE} from './scene.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
export const VIEWS={
 east:{p:[72,25,18],t:[0,1,-5],n:'From the east'},
 west:{p:[-60,24,26],t:[0,0,-4],n:'From the west'},
 south:{p:[26,22,62],t:[1,1,-6],n:'From the south'},
 top:{p:[1,116,-4],t:[1,0,-4.1],n:'Straight down'},
 pool:{p:[-13,5.5,17],t:[3,0,-6],n:'Pool terrace'},
 road:{p:[38,15,-124],t:[11,-14,-56],n:'The road'},
 inside:{p:[-15,19,-9],t:[.3,0,-19.4],n:'The house'},
 living:{p:[-14,2.6,-29],t:[1,1.2,-21.8],n:'Living room'},
 beams:{p:[-10.5,2.1,-24.5],t:[-3.2,2.2,-18.2],n:'Beams and doors'},
 fire:{p:[2.7,1.65,-20.9],t:[-1.75,1.05,-29.2],n:'Fireplace',f:52},
 truss:{p:[2.9,1.6,-19.2],t:[-1.6,2.75,-26.6],n:'Roof from inside',f:62},
 bbq:{p:[-1.5,2.1,-5],t:[6.6,1.5,7.2],n:'BBQ area'},
 garden:{p:[-12.5,4.2,-3],t:[-2.4,.6,-14],n:'Garden'},
 suite:{p:[-30.75,.7,-45.25],t:[-17.85,-3.73,-29.45],n:'Main bedroom, outside'},
 bed:{p:[-14.6,-3.63,-25.25],t:[-26.45,-4.18,-33.55],n:'Main bedroom, from the bed',f:64},
 walk:{p:[46,13,-66],t:[4,-8,-36],n:'Entrance'},
 reception:{p:[26,-4,-30],t:[11,-7,-16],n:'Stairs entrance',f:52},
 arrive:{p:[11.6,1.65,-14.3],t:[30,-1.5,-12],n:'Arriving at the top',f:62},
 // the same three views with the road to the stairs
 walkS:{p:[58,20,-52],t:[14,-10,-34],n:'Entrance'},
 receptionS:{p:[33,-1.5,-4],t:[13,-7.5,-14],n:'Stairs entrance',f:52},
 roadS:{p:[62,14,-98],t:[22,-14,-50],n:'The road'},
 // and with the turned box
 walkT:{p:[58,20,-52],t:[14,-8,-30],n:'Entrance'},
 receptionT:{p:[32,-3.5,-9],t:[13,-7,-14.5],n:'Stairs entrance',f:46},
 arriveT:{p:[12.3,1.65,-13.3],t:[5.6,.1,-6.6],n:'Arriving at the top',f:72},
 roadT:{p:[62,14,-98],t:[22,-14,-50],n:'The road'},
 hill:{p:[-64,18,-66],t:[-7,-5,-24],n:'Whole hillside'},
 rooms:{p:[42,4.5,31],t:[12,-1,10],n:'Bedrooms'}};
const cv=document.getElementById('v'),R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.setPixelRatio(Math.min(devicePixelRatio,2));
// the floor plan picked last. The name of this memory changed when the plan without the bedroom became the main one, so every browser starts with it once
let plan0='noroom';try{plan0=localStorage.getItem('plan-main')==='full'?'full':'noroom'}catch{}
// lower floor picked last: 'new' halfway to the garage with the main bedroom, or 'old'. The new one goes with the plan without the bedroom
let low0='new';try{if(localStorage.getItem('low')==='old')low0='old'}catch{}if(plan0==='full')low0='old';
const A=build(plan0,low0),cam=new THREE.PerspectiveCamera(38,1,.5,14000),C=new OrbitControls(cam,cv);C.maxPolarAngle=1.62;C.minDistance=8;C.maxDistance=260;C.enableDamping=false;
let dirty=true,fov=38;const need=()=>dirty=true;C.addEventListener('change',need);
const size=()=>{const w=cv.clientWidth,h=cv.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?56:fov;cam.updateProjectionMatrix();need()};
let roadNow='';const go=k=>{const v=roadNow==='turned'&&VIEWS[k+'T']||roadNow==='stairs'&&VIEWS[k+'S']||VIEWS[k];fov=v.f||38;size();cam.position.set(...v.p);C.target.set(...v.t);C.update();need();document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===k))};
A.time('day',R);size();new ResizeObserver(size).observe(cv);go('east');
(function f(){requestAnimationFrame(f);if(dirty){dirty=false;R.render(A.scene,cam)}})();
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>go(b.dataset.v));
const tb=document.getElementById('dusk'),lb=document.getElementById('cut');
// what stands far away: 'drawn', the invented hills, or 'real', the photos from the hilltop. The photos are from the afternoon, so dusk shows the drawn hills and daylight brings the chosen view back.
// The real view opens first; a visitor's own choice is remembered ('landscape'; the older key 'far' dates from when the drawn hills opened first)
const fv=document.querySelectorAll('[name=far]'),setFar=(k,save=true)=>{const e=[...fv].find(r=>r.value===k)||fv[0];if(!e)return;e.checked=true;A.real(e.value==='real',R,need);need();if(save)try{localStorage.setItem('landscape',e.value)}catch{}};
fv.forEach(r=>r.onchange=()=>{if(!r.checked)return;if(tb)tb.checked=false;setFar(r.value)});
const farChoice=()=>{try{return localStorage.getItem('landscape')||'real'}catch{return'real'}};
setFar(farChoice(),false);
if(tb)tb.onchange=()=>{if(tb.checked)setFar('drawn',false);A.time(tb.checked?'dusk':'day',R);if(!tb.checked)setFar(farChoice(),false);need()};
const ro=document.getElementById('roof'),dr=document.getElementById('doors');if(ro)ro.onchange=()=>{A.roofOff(ro.checked);need();if(ro.checked&&!lb.checked)go('inside')};if(dr)dr.onchange=()=>{A.doors(dr.checked);need()};
if(lb)lb.onchange=()=>{A.cut(lb.checked);need();if(lb.checked)go('top')};
const rd=document.querySelectorAll('[name=road]');const setRoad=k=>{roadNow=k;A.road(k);need();try{localStorage.setItem('road-box',k)}catch{}};rd.forEach(r=>r.onchange=()=>{if(r.checked){setRoad(r.value);if(!lb.checked)go(r.value==='west'?'west':r.value==='walk'||r.value==='stairs'||r.value==='turned'?'walk':'road')}});
// road picked last. The name of this memory changed when the turned stairs box became the main one, so every browser starts with it once
let st='turned';try{st=localStorage.getItem('road-box')||st}catch{}{const e=[...rd].find(r=>r.value===st)||rd[0];if(e){e.checked=true;roadNow=e.value;A.road(e.value)}}
// floor plan of the main house: 'noroom' without the bedroom (the main one), 'full' with it
const pl=document.querySelectorAll('[name=plan]'),setPl=k=>{const e=[...pl].find(r=>r.value===k)||pl[0];if(!e)return;e.checked=true;A.plan(e.value);need();try{localStorage.setItem('plan-main',e.value)}catch{}};
pl.forEach(r=>r.onchange=()=>{if(!r.checked)return;setPl(r.value);if(!lb.checked)go('inside')});
// lower floor. The new one follows the stairs and the lift of the plan without the bedroom, and it stands where the west parking would be, so those choices change each other
const lw=document.querySelectorAll('[name=low]'),setLow=(k,save=true)=>{const e=[...lw].find(r=>r.value===k)||lw[0];if(!e)return;e.checked=true;A.low(e.value);need();if(save)try{localStorage.setItem('low',e.value)}catch{}},low=()=>[...lw].find(r=>r.checked)?.value;
{const e=[...lw].find(r=>r.value===low0);if(e)e.checked=true}
const pickRoad=k=>{const e=[...rd].find(r=>r.value===k);if(e){e.checked=true;setRoad(k)}},newLow=()=>{if([...pl].find(r=>r.checked)?.value==='full')setPl('noroom');if([...rd].find(r=>r.checked)?.value==='west')pickRoad('soft');if(low()!=='new'||lev0!=='new')setLow('new');lev0='new'};let lev0=low0;
lw.forEach(r=>r.onchange=()=>{if(!r.checked)return;if(r.value==='new'){lev0='';newLow()}else{lev0='old';setLow('old')}if(!lb.checked)go(r.value==='new'?'suite':'hill')});
pl.forEach(r=>r.addEventListener('change',()=>{if(r.checked&&r.value==='full'&&low()==='new'){setLow('old');lev0='old'}}));
rd.forEach(r=>r.addEventListener('change',()=>{if(r.checked&&r.value==='west'&&low()==='new'){setLow('old');lev0='old'}}));
const roadIs=()=>[...rd].find(r=>r.checked)?.value,noBed=()=>{if(roadIs()==='turned'&&[...pl].find(r=>r.checked)?.value==='full')setPl('noroom')};
rd.forEach(r=>r.addEventListener('change',()=>{if(r.checked)noBed()}));pl.forEach(r=>r.addEventListener('change',()=>{if(r.checked&&r.value==='full'&&roadIs()==='turned')pickRoad('stairs')}));if(st==='turned'&&plan0==='full')pickRoad('stairs');
for(const k of['suite','bed'])document.querySelector(`[data-v=${k}]`)?.addEventListener('click',()=>{if(low()!=='new')newLow()});
if(st==='west'&&low0==='new'&&[...rd].some(r=>r.value==='west')){setLow('old',false);lev0='old'}
const bm=document.querySelectorAll('[name=beam]');bm.forEach(r=>r.onchange=()=>{if(r.checked){A.beams(r.value);need();try{localStorage.setItem('beam',r.value)}catch{}if(!lb.checked)go('beams')}});
{let k='now';try{k=localStorage.getItem('beam')||k}catch{}const e=[...bm].find(r=>r.value===k)||bm[0];if(e){e.checked=true;A.beams(e.value)}}
// the fireplace belongs to the concrete style, so asking for it also picks that style
const toConc=()=>{const e=[...bm].find(r=>r.value==='conc');if(e&&!e.checked){e.checked=true;A.beams('conc');try{localStorage.setItem('beam','conc')}catch{}}};
toConc();
// where the west doors run: 'in' between single columns, 'dbl' through the double column, 'side' outside the columns. The last two belong to the concrete style
const dw=document.querySelectorAll('[name=door]'),oneCol=k=>k==='grid'||k==='wide',door=()=>[...dw].find(r=>r.checked)?.value;
const setDw=k=>{const e=[...dw].find(r=>r.value===k)||dw[0];if(!e)return;e.checked=true;A.doorway(e.value);need();try{localStorage.setItem('door',e.value)}catch{}},single=()=>{if(door()==='dbl')setDw('in')};
{let k='dbl';try{k=localStorage.getItem('door')||(localStorage.getItem('dbl')==='0'?'in':'dbl')}catch{}setDw(k)}
dw.forEach(r=>r.onchange=()=>{if(!r.checked)return;setDw(r.value);toConc();if(!lb.checked)go('living')});
// fireplaces: 'off', 'brick', or the grey concrete wall with closed shelves ('solid'). The concrete wall needs a single column at that corner
const fr=document.querySelectorAll('[name=fire]'),wide2=k=>k==='solid',fire=()=>[...fr].find(r=>r.checked)?.value;
const setFr=k=>{const e=[...fr].find(r=>r.value===k)||fr[0];if(!e)return;e.checked=true;A.fire(e.value);need();try{localStorage.setItem('fire',e.value)}catch{}};
if(fr.length){let k='solid';try{k=localStorage.getItem('fire')||k}catch{}k={0:'off',1:'solid',view:'solid'}[k]||k;setFr(wide2(k)&&door()==='dbl'?'brick':k);
 const pick=k=>{setFr(k);if(k!=='off')toConc();if(wide2(k))single()};fr.forEach(r=>r.onchange=()=>{if(!r.checked)return;pick(r.value);if(!lb.checked)go('fire')});
 dw.forEach(r=>r.addEventListener('change',()=>{if(door()==='dbl'&&wide2(fire()))setFr('brick')}));
 document.querySelector('[data-v=fire]')?.addEventListener('click',()=>pick(fire()==='off'?'solid':fire()))}
// the roofs on hanging trusses need the concrete beams too. Choosing a steel style brings back the four slopes
const rf=document.querySelectorAll('[name=roofs]'),setRf=k=>{const e=[...rf].find(r=>r.value===k)||rf[0];if(!e)return;e.checked=true;if(oneCol(e.value))single();A.roofs(e.value);need();try{localStorage.setItem('roofs',e.value)}catch{}};
if(rf.length){let k='slope';try{k=localStorage.getItem('roofs')||k}catch{}setRf([...bm].find(r=>r.checked)?.value==='conc'?k:'slope');
 rf.forEach(r=>r.addEventListener('change',()=>{if(!r.checked)return;setRf(r.value);if(r.value!=='slope')toConc();need();if(!lb.checked)go('living')}));
 bm.forEach(r=>r.addEventListener('change',()=>{if(r.checked&&r.value!=='conc')setRf('slope')}));
 // the grid roofs go with single columns: the overhang at that end is too short for doors parked outside
 dw.forEach(r=>r.addEventListener('change',()=>{if(door()==='dbl'&&oneCol([...rf].find(r=>r.checked)?.value))setRf('slope')}));
 document.querySelector('[data-v=truss]')?.addEventListener('click',()=>{if([...rf].find(r=>r.checked)?.value==='slope')setRf('timber');toConc();need()})}
{const e=[...pl].find(r=>r.value===plan0);if(e)e.checked=true}
// the wide garden with the walkway around it, on by default. It is drawn for the plan without the bedroom, so ticking it picks that plan
const gd=document.getElementById('garden');if(gd){let on=true;try{on=localStorage.getItem('garden')!=='0'}catch{}gd.checked=on;A.garden(on);
 gd.onchange=()=>{const k=gd.checked;if(k&&[...pl].find(r=>r.checked)?.value==='full')setPl('noroom');A.garden(k);need();try{localStorage.setItem('garden',k?'1':'0')}catch{}if(k&&!lb.checked)go('garden')}}
for(const k of['walk','reception','arrive'])document.querySelector(`[data-v=${k}]`)?.addEventListener('click',()=>{if(!['walk','stairs','turned'].includes([...rd].find(r=>r.checked)?.value)){pickRoad('turned');go(k)}});
const ld=document.getElementById('load');if(ld)ld.hidden=true;
window.__={A,R,cam,C,go,THREE,need,VIEWS};
