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
 const point=(i,c,upper=false,goal=false,broken=false)=>({t:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),i,c,upper,goal,broken})
 const seq=[point(0,100),point(1,110,true),point(2,120,true),point(3,115),point(4,120,true),point(6,108,false,true)]
 assert.equal(heatStats(seq.slice(0,2)).elapsed,0)
 assert.equal(heatStats(seq).elapsed,5)
 assert.equal(heatStats(seq).count,0)
 const r=heatStats([...seq,point(61,130)])
 assert.equal(r.count,1)
 assert.equal(r.duration,2)
 assert(Math.abs(r.fall+10)<1e-8)
 assert.equal(heatStats([...seq.slice(0,3),point(3,91,false,false,true),...seq.slice(5),point(66,130)]).count,0)
 assert.equal(heatStats([...seq.slice(0,3),point(62,90,false,true)]).count,0)
 assert.equal(heatStats([point(0,100)]).first,undefined)
 setDetailTab('trade')
 const tradeHtml=$('detail').innerHTML
 assert(tradeHtml.includes('매매 플랜 · 손익비')&&tradeHtml.includes('시그널 진단 & 과열 이력'))
 assert(tradeHtml.indexOf('id="posCompare"')<tradeHtml.indexOf('id="heatReadout"'))
 setDetailTab('analysis')
 const analysisHtml=$('detail').innerHTML
 assert(analysisHtml.includes('종합 스코어카드')&&analysisHtml.includes('성장 가속')&&analysisHtml.includes('수익성 개선')&&analysisHtml.includes('컨센서스 상향'))
 for(const t of Object.keys(db)){
  const points=heatSeries(t,market[t]),s=heatStats(points)
  if(['034020','326030','457190'].includes(t)){
   if(t!=='034020')assert.equal(s.first.t,'2026-11-27')
   assert(s.short&&s.count===0&&s.duration===null&&s.fall===null)
   assert(heatContent(t).includes('완료 사례 없음'))
   continue
  }
  assert(s.count>0&&s.duration>0&&s.fall<0&&s.change<=0)
  assert(!/NaN|undefined/.test(heatContent(t)))
  const b=market[t].at(-1)
  currentPositions.set(t,{bar:{...b,c:b.c*1.02,hi:0},entry:{label:'과열'},basis:'장중'})
  assert(heatContent(t).includes('장중 잠정'))
  currentPositions.delete(t)
  console.log(t,s.first.t,s.elapsed,s.count,s.duration.toFixed(1),s.fall.toFixed(2))
 }
}
