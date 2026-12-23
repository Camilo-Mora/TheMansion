import {client} from './mcp.mjs';import fs from 'fs';
const c=await client();const T=r=>JSON.stringify(r.structuredContent||r.content?.map(x=>x.text||x.type)||r).slice(0,1500);
const g=JSON.parse(fs.readFileSync('scene.json'));let id=fs.existsSync('pid.txt')?fs.readFileSync('pid.txt','utf8'):null;
if(!id){const r=await c.call('create_project',{name:'Mountain house'});console.log(T(r));id=(r.structuredContent||JSON.parse(r.content[0].text)).id||(r.structuredContent||{}).projectId;fs.writeFileSync('pid.txt',id)}
const ver=async()=>{const r=await c.call('get_project_status',{id});return (r.structuredContent||JSON.parse(r.content[0].text)).version??1};
console.log(T(await c.call('save_scene',{id,name:'Mountain house',includeCurrentScene:false,graph:g,replace:true,expectedVersion:await ver()})));
console.log(T(await c.call('load_scene',{id})));
if(process.argv[2]!=='nodoor'){const d=JSON.parse(fs.readFileSync('doors.json'));for(const [w,t,wd] of d){const r=await c.call('add_door',{wallId:w,t,width:wd,height:2.1});if(r.isError)console.log(w,T(r).slice(0,200))}}
console.log(T(await c.call('save_scene',{id,name:'Mountain house',includeCurrentScene:true,replace:true,expectedVersion:await ver()})));
const ex=await c.call('export_json',{});const et=ex.structuredContent?.json||ex.content[0].text;let o=JSON.parse(et);if(o.json)o=JSON.parse(o.json);console.log(Object.keys(o),Object.keys(o.materials||{}).length);fs.writeFileSync('export.json',JSON.stringify(o));c.end();process.exit(0)
