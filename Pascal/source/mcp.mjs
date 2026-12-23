import {spawn} from 'child_process';
export async function client(){const p=spawn('npx',['pascal','mcp','connect'],{cwd:'/home/claude/cli',env:{...process.env,PASCAL_HOME:'/home/claude/ph'}});let b='',id=0;const w={};p.stderr.on('data',d=>process.env.DBG&&process.stderr.write(d));
p.stdout.on('data',d=>{b+=d;let i;while((i=b.indexOf('\n'))>=0){const l=b.slice(0,i);b=b.slice(i+1);try{const m=JSON.parse(l);if(w[m.id]){w[m.id](m);delete w[m.id]}}catch{}}});
const req=(method,params)=>new Promise(r=>{const k=++id;w[k]=r;p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:k,method,params})+'\n')});
await req('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'house',version:'1'}});p.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
return {req,call:async(name,args={})=>{const r=await req('tools/call',{name,arguments:args});return r.result||r},end:()=>p.kill()}}
