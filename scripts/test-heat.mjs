import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const init=[read('data'),read('business'),read('heat-data'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
for(const m of ['kr','us']){
 const els={}
 const ctx={assert,console,m,URLSearchParams,location:{search:'?market='+m},localStorage:{getItem(){},setItem(){}},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){}}}},setTimeout(){}}
 vm.runInNewContext(init+';\n'+test.toString()+'\ntest()',ctx)
}
function test(){
 const bar=(t,c)=>({t,c,h:c+1,l:c-1,v:10})
 const days=[bar('2025-12-29',15),bar('2025-12-31',10),bar('2026-01-02',12),bar('2026-01-05',500)]
 const w=completedWeeks(days,weekNumber('2026-01-09'))
 assert.equal(completedWeeks(days.slice(0,2),weekNumber('2026-01-12')).length,0)
 assert.equal(completedWeeks(days.slice(0,3),weekNumber('2026-01-12')).length,1)
 assert.equal(completedWeeks([days[1],days[3]],weekNumber('2026-01-05'))[0].t,'2025-12-31')
 assert.equal(w.length,1)
 assert.equal(w[0].t,'2026-01-02')
 assert.equal(w[0].c,12)
 assert.equal(w[0].h,16)
 assert.equal(w[0].l,9)
 assert.equal(w[0].v,30)
 const weeks=Array.from({length:78},(_,i)=>bar(new Date(Date.UTC(2024,0,1+i*7)).toISOString().slice(0,10),100+i))
 assert.equal(weeklySignal(weeks.slice(0,25)),null)
 const early=weeklySignal(weeks.slice(0,26))
 assert.equal(early.m26,112.5)
 assert.equal(early.slope,'')
 assert.equal(early.ts,null)
 assert.equal(weeklySignal(weeks.slice(0,77)).ts,null)
 const up=weeklySignal(weeks),down=weeklySignal(weeks.map(b=>bar(b.t,300-b.c)))
 assert.equal(up.m26,164.5)
 assert.equal(up.slope,'상승')
 assert.equal(up.side,'위')
 assert.equal(down.slope,'하락')
 assert.equal(down.side,'아래')
 assert(up.ts>down.ts&&up.ts<=100&&down.ts>=0)
 assert(combinedSignal('상승 중 눌림',up).includes('주봉은 상승'))
 assert(combinedSignal('눌림 후 반등',down).includes('26주선 아래'))
 const hot=weeklySignal([...weeks.slice(0,-1),bar(weeks.at(-1).t,300)])
 assert(hot.hot&&combinedSignal('과열',hot).includes('모두 과열'))
 setDetailTab('trade')
 const tradeHtml=$('detail').innerHTML
 assert(tradeHtml.includes('매매 플랜 · 손익비')&&tradeHtml.includes('시그널 진단'))
 assert(tradeHtml.indexOf('확정 주봉')<tradeHtml.indexOf('종합 진단'))
 assert(!/과열 후 경과|고점 대비<|평균 조정|평균 낙폭/.test(tradeHtml))
 setDetailTab('analysis')
 const analysisHtml=$('detail').innerHTML
 assert(analysisHtml.includes('종합 스코어카드')&&analysisHtml.includes('성장 가속')&&analysisHtml.includes('수익성 개선')&&analysisHtml.includes('컨센서스 상향'))
 for(const t of Object.keys(db)){
  const signal=weeklyFor(t)
  assert(signal&&Number.isFinite(signal.m26),t)
  assert(weekNumber(signal.t)<weekNumber(marketDay.format(new Date())))
  const html=signalHTML(t)
  assert(!/NaN|undefined|null/.test(html))
  assert.equal(html.match(/scope="row"/g).length,5)
  const b=technical[t].at(-1)
  currentPositions.set(t,{bar:{...b,c:b.c*1.02},entry:{label:'과열'},basis:'장중'})
  assert(signalHTML(t).includes('장중'))
  assert.equal(weeklyFor(t),signal)
  currentPositions.delete(t)
  console.log(t,signal.t,signal.m26.toFixed(2),signal.ts)
 }
}
