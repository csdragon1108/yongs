import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const els={}
const ctx={assert,URLSearchParams,location:{search:'?market=kr'},localStorage:{getItem(){},setItem(){}},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){}}}},setTimeout(){}}
const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
vm.runInNewContext(init+`;
const priorBars=Array.from({length:30},()=>({h:101,c:100,v:100,m20:96,m60:90,prev60:89,pb:.6,ts:75,hi:106}))
function classify(c,pb,prev60=89){
 return priceState([...priorBars,{...priorBars[0],c,pb,prev60}]).label
}
assert.equal(classify(93,.10),'눌림 주의')
assert.equal(classify(93.01,.10),'상승 중 눌림')
assert.equal(classify(93,.101),'상승 중 눌림')
assert.equal(classify(94,.2,91),'눌림 주의')
assert.equal(classify(90,-.02),'눌림 주의')
assert.notEqual(classify(89,-.02),'눌림 주의')
assert.equal(classify(96,.05),'상승 중 눌림')
const bar=priorBars[0],bounce={...bar,c:102,h:103,pb:.7},below={...bar,c:89}
for(const pull of [{...bar,c:93,pb:.1},{...bar,c:94,prev60:91},{...bar,c:95,pb:.4}]){
 const after=(days=[],end=bounce)=>priceState([...priorBars,pull,...days,end]).label
 assert.equal(after(),'눌림 후 반등')
 assert.equal(after(Array(4).fill(bar)),'눌림 후 반등')
 assert.notEqual(after(Array(5).fill(bar)),'눌림 후 반등')
 assert.notEqual(after([below]),'눌림 후 반등')
 for(const diff of [{c:101},{ts:59},{prev60:91},{v:99}])assert.notEqual(after([],{...bounce,...diff}),'눌림 후 반등')
 assert.equal(after([],{...bounce,c:106,h:107}),'과열')
}
const t='068270',saved=last(t).ts
assert.equal(Object.keys(positionRules).length,7)
openGuideModal()
for(const name of Object.keys(positionRules))assert($('content').innerHTML.includes('<b>'+name+'</b>'))
const quote={at:'2026-12-16T11:00:00+09:00',status:'OPEN',price:190000,high:218000,low:189500,volume:200000}
const live=quotePosition(t,quote)
assert.equal(live.ts,Math.round(live.bar.bb+live.bar.moving+live.bar.ichi))
assert(live.ts<60&&saved>=60)
currentPositions.set(t,live)
chosen=t;render()
const cmp=posCompareHTML(t,last(t))
assert(cmp.includes('11:00'))
assert(cmp.includes('>장중<'))
assert(cmp.includes(live.ts+'점'))
assert(cmp.includes('>종가<'))
assert(cmp.includes(saved+'점'))
assert($('list').innerHTML.includes('추세 '+live.ts))
filter=2;render()
assert(!shown.includes(t))
filter=0;sortMode=2;render()
assert(shown.every((x,i)=>!i||trendScore(shown[i-1])>=trendScore(x)))
currentPositions.clear();render()
assert.equal(trendScore(t),saved)
assert(!posCompareHTML(t,last(t)).includes('>장중<'))
assert(posCompareHTML(t,last(t)).includes('>종가<'))
`,ctx)
console.log('Trend scores, filters, sorting and pullback boundaries passed.')
