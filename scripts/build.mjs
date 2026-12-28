import fs from 'node:fs';
import vm from 'node:vm';
const assets=Object.fromEntries(fs.readdirSync('web').map(f=>['/'+f,fs.readFileSync('web/'+f,f.endsWith('.png')?'base64':'utf8')]));
const base={};
for(const m of ['kr','us']){
 const {db,market}=vm.runInNewContext(assets['/data.js']+';({db,market})',{location:{search:'?market='+m},URLSearchParams});
 const list=m==='us'?Object.keys(db):JSON.parse(assets['/research.js'].match(/const listKR=(\[[^\]]+\])/)[1].replaceAll("'",'"'));
 base[m]={list,known:Object.fromEntries(Object.entries(db).map(([t,b])=>[t,{t:market[t].at(-1).t,q:b.rows.at(-1).date,keys:Object.keys(b.rows.at(-1))}]))};
}
fs.rmSync('dist',{recursive:true,force:true});
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
fs.cpSync('drizzle','dist/drizzle',{recursive:true});
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
fs.writeFileSync('dist/server/index.js','const BASE='+JSON.stringify(base)+';\nconst ASSETS='+JSON.stringify(assets)+';\n'+fs.readFileSync('worker/index.js','utf8'));
