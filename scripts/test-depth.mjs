import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const els={}
let csv
const ctx={console,assert,URLSearchParams,Blob,URL:{createObjectURL(x){csv=x}},location:{search:'?market=kr&ticker=034020'},localStorage:{getItem(){},setItem(){}},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},createElement(){return {click(){}}},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){}}}},setTimeout(){}}
const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
vm.runInNewContext(init+`;
function allTabsHTML(){
 let out='';
 for(const tab of ['trade','analysis','financial']){setDetailTab(tab);out+=$('detail').innerHTML;}
 setDetailTab('trade');
 return out;
}
assert.equal(chosen,'034020')
const doosan=allTabsHTML()
assert.equal(last(chosen).score,59)
assert.equal(last(chosen).focus.rev.name,'미확인')
assert.equal(market[chosen].at(-1).t,'2026-12-22')
assert.equal(market[chosen].at(-1).c,51900)
assert.equal(rrPeak(chosen,market[chosen],true).h,139200)
assert.equal(db[chosen].rows.length,5)
for(const r of db[chosen].rows)assert(Math.abs(r.c-r.capex-r.fcf)<1e-5)
for(const label of ['에너빌리티 영업이익률','유안타증권 집계','매매 플랜 · 손익비','53.42배','두산에너빌리티'])assert(doosan.includes(label),label)
assert(!/NaN|undefined|하이닉스|높은 마진 유지/.test(doosan))
$('search').value='두에빌';render()
assert.equal(shown.join(','),'034020')
$('search').value='';render()
for(const [t,score,name,metric] of [['352820',63,'하향','공연 매출'],['000660',85,'혼조','DRAM 매출']]){
 chosen=t;render()
 const d=allTabsHTML(),b=last(t),r=db[t].rows
 assert.equal(b.score,score)
 assert.equal(b.focus.count,2)
 assert.equal(b.focus.rev.name,name)
 assert.equal(estimates[t].ttm,r.slice(1).reduce((p,q)=>p+q.eps,0))
 for(const q of r)assert(Math.abs(q.c-q.capex-q.fcf)<.0001)
 for(const text of ['연간 실적 전망',metric,'2027 EPS','공시 희석 EPS','2026.12.22'])assert(d.includes(text),text)
 assert(!/undefined|NaN|90일 전|Yahoo Finance EPS/.test(d))
 assert.equal(business[t].metrics.length,9)
 assert.equal(exportMetrics(t,b).length,19)
 console.log(t,b.focus, business[t].metrics.slice(0,4).map(x=>x[2].at(-1)))
}
$('search').value='대한항공';render()
assert.equal(shown.join(','),'003490')
const air=last(chosen),daily=market[chosen],panel=allTabsHTML()
assert.equal(air.score,68)
assert.equal(air.focus.count,2)
assert.equal(air.focus.rev.name,'미확인')
assert.equal(air.o,3491.71)
assert.equal(air.epsYoY,'흑자전환')
assert.equal(air.fcf,-164.5)
assert.equal(air.ts,44)
assert.equal(air.entry.label,'횡보')
assert.equal(isBuyWatch(chosen),false)
assert.equal(daily.at(-1).c,29800)
assert.equal(rrPeak(chosen,daily,true).h,33900)
assert(daily.every((b,i)=>b.l<=b.c&&b.c<=b.h&&b.v>0&&(!i||daily[i-1].t<b.t)))
assert.equal(db[chosen].rows.slice(1).reduce((s,q)=>s+q.eps,0),estimates[chosen].ttm)
for(const q of db[chosen].rows)assert(Math.abs(q.c-q.capex-q.fcf)<.011)
for(const word of ['대한항공','여객 매출 · 별도','리스 상환 후 FCF','3,481','8.77배','매매 플랜 · 손익비','하나증권 수록 시장 평균'])assert(panel.includes(word),word)
assert(!/undefined|NaN|두산에너빌리티|아시아나.*가스터빈/.test(panel))
$('search').value='';render()
for(const [ticker,name,score,trend,position,kpi,close] of [
 ['457190','이수스페셜티케미컬',37,93,'추세상승','정밀화학 제품 매출',89500],
 ['326030','SK바이오팜',78,58,'상승 중 눌림','엑스코프리 미국 매출',87600]
]){
 $('search').value=name;render()
 assert.equal(shown.join(','),ticker)
 const detailHTML=allTabsHTML(),b=last(ticker),r=db[ticker].rows
 assert.equal(b.score,score)
 assert.equal(b.ts,trend)
 assert.equal(b.entry.label,position)
 assert.equal(isBuyWatch(ticker),false)
 assert.equal(b.focus.rev.name,'미확인')
 assert.equal(market[ticker].at(-1).c,close)
 assert.equal(r.length,5)
 assert.equal(estimates[ticker].ttm,r.slice(1).reduce((p,q)=>p+q.eps,0))
 for(const q of r)assert(Math.abs(q.c-q.capex-q.fcf)<.001)
 for(const label of [name,kpi,'매매 플랜 · 손익비',ticker==='457190'?'선행 PER 미확인':'18.00배'])assert(detailHTML.includes(label),label)
 assert(!/NaN|undefined|—배|대한항공|두산에너빌리티/.test(detailHTML))
}
$('search').value='';render()
downloadCSV()
`,ctx)
const lines=(await csv.text()).trim().split('\r\n')
assert.equal(lines.length,46)
assert(lines.every(line=>line.split('","').length===lines[0].split('","').length))
console.log('CSV',lines.length,lines[0].split('","').length)
