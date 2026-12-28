import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const mod=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('dist/server/index.js')).toString('base64'));
const raw=new DatabaseSync(':memory:');
for(const f of fs.readdirSync('drizzle').sort())raw.exec(fs.readFileSync('drizzle/'+f,'utf8'));
const DB={prepare:s=>make(s,[]),async batch(ps){raw.exec('BEGIN');try{const a=await Promise.all(ps.map(p=>p.run()));raw.exec('COMMIT');return a;}catch(e){raw.exec('ROLLBACK');throw e;}}};
function make(s,a){return {bind:(...v)=>make(s,v),async run(){return {meta:raw.prepare(s).run(...a)}},async all(){return {results:raw.prepare(s).all(...a)}}};}
const host='https://example.test', session={'oai-authenticated-user-id':'site-owner','Origin':host};
async function req(path, data, headers={}){
 const r=await mod.default.fetch(new Request(host+path,{...(data!==undefined?{method:'POST',body:JSON.stringify(data)}:{}),headers:{...(data!==undefined?{'Content-Type':'application/json'}:{}),...headers}}),{DB});
 return {status:r.status,data:(r.headers.get('content-type')?.includes('json')?await r.json():await r.text())};
}
assert.equal((await req('/')).status,200);
assert.equal((await req('/styles.css')).status,200);
assert.equal((await req('/research.js')).status,200);
assert.equal((await req('/backtest-us.html')).status,200);
assert.equal((await req('/api/snapshot?market=us')).status,401);
assert.equal((await req('/api/watch',{mode:'import',lists:{}},{...session,Origin:'https://elsewhere.test'})).status,403);
let a=await req('/api/watch',{mode:'import',lists:{us:{extra:['MSFT'],out:['ANET'],notes:{ANET:'never upload'}}}},session);
assert.equal(a.status,200);assert.equal(a.data.lists.us.rev,1);assert(!('notes' in a.data.lists.us));
a=await req('/api/watch',{mode:'import',lists:{us:{extra:[],out:[]}}},session);assert.equal(a.data.lists.us.out[0],'ANET');
a=await req('/api/snapshot?market=us',undefined,session);assert.equal(a.data.lists.us.extra[0],'MSFT');
a=await req('/api/watch',{mode:'save',market:'us',rev:1,list:{extra:[],out:[]}},session);assert.equal(a.data.lists.us.rev,2);
assert.equal((await req('/api/watch',{mode:'save',market:'us',rev:1,list:{extra:[],out:['ANET']}},session)).status,409);
assert.equal((await req('/api/automation',undefined,session)).status,403);
a=await req('/api/automation');assert.equal(a.data.markets.us.listSynced,true);
assert.deepEqual(a.data.markets.kr.tickers.filter(x=>x.ticker==='034020'),
 [{ticker:'034020',hasAnalysis:true,lastBar:'2026-12-22',lastQuarter:'2026-09-30'}])
assert.deepEqual(a.data.markets.kr.tickers.filter(x=>x.ticker==='003490'),
 [{ticker:'003490',hasAnalysis:true,lastBar:'2026-12-22',lastQuarter:'2026-09-30'}])
for(const ticker of ['457190','326030'])assert.deepEqual(a.data.markets.kr.tickers.filter(x=>x.ticker===ticker),
 [{ticker,hasAnalysis:true,lastBar:'2026-12-22',lastQuarter:'2026-09-30'}])
const bar={market:'us',ticker:'ANET',date:'2026-12-16',kind:'bar',l:150,c:170,h:180,v:1800,source:'https://example.test/market'};
a=await req('/api/automation',{records:[bar],dryRun:true});assert.equal(a.data.validated,1);assert.equal(a.data.written,0);
a=await req('/api/automation',{records:[bar]});assert.equal(a.data.accepted,1);
a=await req('/api/snapshot?market=us',undefined,session);assert.equal(a.data.snapshots.at(-1).date,'2026-12-16');
await req('/api/automation',{records:[bar]});
a=await req('/api/snapshot?market=us',undefined,session);assert.equal(a.data.snapshots.length,1);
console.log('Asset routes, private lists, import, memo isolation, conflicts, updates and readback passed.');
