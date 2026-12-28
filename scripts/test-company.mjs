import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
const mod=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('dist/server/index.js')).toString('base64'))
const req=(m,t,owner=true)=>mod.default.fetch(new Request('https://example.test/api/company?market='+m+'&ticker='+t,{headers:owner?{'oai-authenticated-user-id':'owner'}:{}}),{})
assert.equal((await req('kr','005930',false)).status,401)
assert.equal((await req('kr','!')).status,400)
for(const [m,t] of [['kr','005930'],['us','MSFT']]){
 const els={}
 const r=await req(m,t)
 assert.equal(r.status,200)
 const sample=await r.json()
 assert.equal(sample.t,t)
 assert(sample.quarters.length&&sample.quarters.length<=5&&sample.bars.length>102)
 assert(sample.quarters.every(x=>x.r>0))
 const ctx={console,t,assert,URLSearchParams,AbortSignal,location:{search:'?market='+m},localStorage:{getItem(){},setItem(){}},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){}}}},setTimeout(){},fetch:async()=>({ok:true,json:async()=>sample})}
 await vm.runInNewContext(init+`;
 (async()=>{
  state.extra.push(t);chosen=t
  await autoLoad(t)
  assert(last(t).entry.label)
  assert($('list').innerHTML.includes(t))
  setDetailTab('trade')
  for(const s of ['기술적 차트','매매 플랜 · 손익비'])assert($('detail').innerHTML.includes(s),s)
  assert(!/NaN|undefined/.test($('detail').innerHTML))
  setDetailTab('financial')
  assert($('detail').innerHTML.includes('분기 실적'))
  assert(!/NaN|undefined/.test($('detail').innerHTML))
  assert(!last(t).score)
  filter=3;render();assert(!shown.includes(t))
  filter=0;render()
  console.log(t,autoHeading(t),last(t).ts)
 })()`,ctx)
}
