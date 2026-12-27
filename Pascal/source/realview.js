// The real view from the hilltop, joined from the photos in Pascal/PanoramicPhotos (see real-view/ for how the picture is made).
// It stands behind the model, so far away that it moves with the camera. Beyond FADE metres the drawn ground turns into the photo.
import * as THREE from 'three';
import IMG from './real-view.jpg';
const AZ0=60,TOP=50,BOTTOM=-35,FADE=[150,290]; // the picture starts at compass 60 degrees and runs a whole turn; its top and bottom, in degrees above the horizon
const SUN=[241,28]; // where the sun stands in the photos: compass, height
// the detail level is picked by hand, because the jump from 360 to 0 degrees would otherwise show as a line
const glsl=`uniform sampler2D uReal;
vec3 realView(vec3 d){float a=degrees(atan(d.x,-d.z))-${AZ0.toFixed(1)},h=degrees(asin(clamp(d.y,-1.,1.)));vec2 q=vec2(a/360.,clamp((h-(${BOTTOM.toFixed(1)}))/${(TOP-BOTTOM).toFixed(1)},.002,.998));float l=log2(max(max(length(dFdx(d)),length(dFdy(d)))*57.3*float(textureSize(uReal,0).x)/360.,1.));return textureLod(uReal,q,min(l,5.)).rgb;}`;
export function realView(scene,ground,veg){
 const u={uReal:{value:null},uOn:{value:0}};let sky=null,on=false;
 const load=done=>{const t=new THREE.TextureLoader().load(IMG,done);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;u.uReal.value=t;
  const m=new THREE.ShaderMaterial({uniforms:u,side:THREE.BackSide,depthTest:false,depthWrite:false,toneMapped:false,fog:false,
   vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
   fragmentShader:glsl+'\nvarying vec3 d;void main(){gl_FragColor=vec4(realView(normalize(d)),1.);\n#include <colorspace_fragment>\n}'});
  sky=new THREE.Mesh(new THREE.SphereGeometry(100,48,24),m);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky)};
 // the same photo, laid over a material little by little with the distance from the house
 const mats=new Set([ground.material]);veg.traverse(o=>o.material&&mats.add(o.material));
 for(const m of mats){m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
   s.vertexShader='varying vec3 vReal;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvReal=(modelMatrix*q).xyz;}');
   s.fragmentShader='uniform float uOn;varying vec3 vReal;\n'+glsl+'\n'+s.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
if(uOn>.5){float f=smoothstep(${FADE[0].toFixed(1)},${FADE[1].toFixed(1)},length(vReal.xz));if(f>0.)gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(realView(normalize(vReal-cameraPosition)),1.)).rgb,f);}`)};
  m.customProgramCacheKey=()=>'real';m.needsUpdate=true}
 const a=SUN[0]*Math.PI/180,h=SUN[1]*Math.PI/180;
 return{sun:new THREE.Vector3(Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h)),get on(){return on},
  show(v,redraw){on=v;if(v&&!sky)load(redraw);if(sky)sky.visible=v;u.uOn.value=v?1:0}}}
