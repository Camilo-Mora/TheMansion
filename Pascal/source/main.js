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
 rooms:{p:[42,4.5,31],t:[12,-1,10],n:'Bedrooms'}};
const cv=document.getElementById('v'),R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.setPixelRatio(Math.min(devicePixelRatio,2));
const A=build(),cam=new THREE.PerspectiveCamera(38,1,.5,14000),C=new OrbitControls(cam,cv);C.maxPolarAngle=1.62;C.minDistance=8;C.maxDistance=260;C.enableDamping=false;
let dirty=true,fov=38;const need=()=>dirty=true;C.addEventListener('change',need);
const size=()=>{const w=cv.clientWidth,h=cv.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?56:fov;cam.updateProjectionMatrix();need()};
const go=k=>{const v=VIEWS[k];fov=v.f||38;size();cam.position.set(...v.p);C.target.set(...v.t);C.update();need();document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===k))};
A.time('day',R);size();new ResizeObserver(size).observe(cv);go('east');
(function f(){requestAnimationFrame(f);if(dirty){dirty=false;R.render(A.scene,cam)}})();
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>go(b.dataset.v));
const tb=document.getElementById('dusk'),lb=document.getElementById('cut');
if(tb)tb.onchange=()=>{A.time(tb.checked?'dusk':'day',R);need()};
const ro=document.getElementById('roof'),dr=document.getElementById('doors');if(ro)ro.onchange=()=>{A.roofOff(ro.checked);need();if(ro.checked&&!lb.checked)go('inside')};if(dr)dr.onchange=()=>{A.doors(dr.checked);need()};
if(lb)lb.onchange=()=>{A.cut(lb.checked);need();if(lb.checked)go('top')};
const rd=document.querySelectorAll('[name=road]');const setRoad=k=>{A.road(k);need();try{localStorage.setItem('road',k)}catch{}};rd.forEach(r=>r.onchange=()=>{if(r.checked){setRoad(r.value);if(!lb.checked)go(r.value==='west'?'west':'road')}});
let st='soft';try{st=localStorage.getItem('road')||st}catch{}{const e=[...rd].find(r=>r.value===st)||rd[0];if(e){e.checked=true;A.road(e.value)}}
const bm=document.querySelectorAll('[name=beam]');bm.forEach(r=>r.onchange=()=>{if(r.checked){A.beams(r.value);need();try{localStorage.setItem('beam',r.value)}catch{}if(!lb.checked)go('beams')}});
{let k='now';try{k=localStorage.getItem('beam')||k}catch{}const e=[...bm].find(r=>r.value===k)||bm[0];if(e){e.checked=true;A.beams(e.value)}}
// the fireplace belongs to the concrete style, so asking for it also picks that style
const fr=document.getElementById('fire'),toConc=()=>{const e=[...bm].find(r=>r.value==='conc');if(e&&!e.checked){e.checked=true;A.beams('conc');try{localStorage.setItem('beam','conc')}catch{}}};
if(fr){try{fr.checked=localStorage.getItem('fire')!=='0'}catch{}A.fire(fr.checked);const set=()=>{A.fire(fr.checked);if(fr.checked)toConc();need();try{localStorage.setItem('fire',fr.checked?'1':'0')}catch{}};fr.onchange=()=>{set();if(!lb.checked)go('fire')};
 document.querySelector('[data-v=fire]')?.addEventListener('click',()=>{if(!fr.checked){fr.checked=true;set()}else{toConc();need()}})}
// the double column also belongs to the concrete style. On at the first visit
const dc=document.getElementById('dbl');
const oneCol=k=>k==='grid'||k==='wide';
const single=()=>{if(dc&&dc.checked){dc.checked=false;A.column(false);try{localStorage.setItem('dbl','0')}catch{}}};
if(dc){try{dc.checked=localStorage.getItem('dbl')!=='0'}catch{}A.column(dc.checked);dc.onchange=()=>{A.column(dc.checked);if(dc.checked)toConc();need();try{localStorage.setItem('dbl',dc.checked?'1':'0')}catch{}if(!lb.checked)go('living')}}
// the roofs on hanging trusses need the concrete beams too. Choosing a steel style brings back the four slopes
const rf=document.querySelectorAll('[name=roofs]'),setRf=k=>{const e=[...rf].find(r=>r.value===k)||rf[0];if(!e)return;e.checked=true;if(oneCol(e.value))single();A.roofs(e.value);need();try{localStorage.setItem('roofs',e.value)}catch{}};
if(rf.length){let k='slope';try{k=localStorage.getItem('roofs')||k}catch{}setRf([...bm].find(r=>r.checked)?.value==='conc'?k:'slope');
 rf.forEach(r=>r.addEventListener('change',()=>{if(!r.checked)return;setRf(r.value);if(r.value!=='slope')toConc();need();if(!lb.checked)go('living')}));
 bm.forEach(r=>r.addEventListener('change',()=>{if(r.checked&&r.value!=='conc')setRf('slope')}));
 // the grid roofs go with single columns: the overhang at that end is too short for doors parked outside
 dc?.addEventListener('change',()=>{if(dc.checked&&oneCol([...rf].find(r=>r.checked)?.value))setRf('slope')});
 document.querySelector('[data-v=truss]')?.addEventListener('click',()=>{if([...rf].find(r=>r.checked)?.value==='slope')setRf('gable');toConc();need()})}
const ld=document.getElementById('load');if(ld)ld.hidden=true;
window.__={A,R,cam,C,go,THREE,need,VIEWS};
