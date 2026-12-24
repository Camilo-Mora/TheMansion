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
 bbq:{p:[-1.5,2.1,-5],t:[6.6,1.5,7.2],n:'BBQ area'},
 rooms:{p:[42,4.5,31],t:[12,-1,10],n:'Bedrooms'}};
const cv=document.getElementById('v'),R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.setPixelRatio(Math.min(devicePixelRatio,2));
const A=build(),cam=new THREE.PerspectiveCamera(38,1,.5,14000),C=new OrbitControls(cam,cv);C.maxPolarAngle=1.62;C.minDistance=8;C.maxDistance=260;C.enableDamping=false;
let dirty=true;const need=()=>dirty=true;C.addEventListener('change',need);
const size=()=>{const w=cv.clientWidth,h=cv.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?56:38;cam.updateProjectionMatrix();need()};
const go=k=>{const v=VIEWS[k];cam.position.set(...v.p);C.target.set(...v.t);C.update();need();document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===k))};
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
const ld=document.getElementById('load');if(ld)ld.hidden=true;
window.__={A,R,cam,C,go,THREE,need,VIEWS};
