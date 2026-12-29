import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
for(const m of ['kr','us']){
 const els={},storage=new Map()
 const ctx={assert,URLSearchParams,location:{search:'?market='+m},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){},select(){},focus(){}}}},setTimeout(){}}
 vm.runInNewContext(init+`;
 assert.equal(rrATR([]),null)
 const sample=Array.from({length:22},()=>({h:101,l:99,c:100}))
 assert.equal(rrATR(sample.slice(0,13),14),null)
 assert(Math.abs(rrATR(sample.slice(0,14),14)-2)<1e-9)
 const steps=scaleGridHTML({entry:'100000',scaleATR:4000})
 assert(steps.includes(rrPrice(104000))&&steps.includes(rrPrice(108000)))
 assert(!scaleGridHTML({entry:'',scaleATR:4000}).includes('Infinity'))
 assert(Math.abs(rrATR(sample)-2)<1e-9)
 assert(Math.abs(rrATR([...sample,{h:112,l:110,c:111}])-54/22)<1e-9)
 for(const [target,grade] of [[130,'상승 여력 충분'],[120,'매수 검토'],[115,'추가 눌림 대기'],[114,'손익비 부족']]){
  assert.equal(rrCalc({entry:100,manual:90,mode:'manual',target}).grade,grade)
 }
 for(const t of shown){
  chosen=t;detailTab='trade';detail()
  const p=rrPlans.get(t),a=market[t]
  assert($('detail').innerHTML.includes('매매 플랜 · 손익비'))
  assert.equal(p.entry,rrInput(a.at(-1).c))
  assert.equal(p.target,'')
  assert.equal(p.manual,'')
  assert(rrCalc(p).pending)
  assert.equal(p.sixty.h,Math.max(...a.slice(-60).map(q=>q.h)))
  assert.equal(p.low,rrInput(Math.min(...a.slice(-10).map(q=>q.l))))
  assert.equal(p.ma,rrInput(technical[t].at(-1).m60))
  assert(p.atr>0&&p.scaleATR>0)
  assert(rrLevels(p).includes(rrPrice(p.sixty.h)))
  if(p.year){
   const latest=technical[t].at(-1),old=latest.c
   latest.c=p.year.h+1000
   const breakout=rrDefaults(t)
   latest.c=old
   assert(breakout.breakout)
   assert.equal(breakout.target,'')
   assert(rrLevels(p).includes(rrPrice(p.year.h)))
  }
  rrEdit('entry','100');rrEdit('target','120');rrEdit('manual','90')
  assert($('rrScale').innerHTML.includes(rrPrice(100+2*p.scaleATR)))
  assert.equal(rrCalc(p).ratio,2);assert.equal(rrCalc(p).ceiling,100)
  const saved=localStorage.getItem(rrStoreKey)
  for(const side of ['up','down'])for(const k of rrMultiples[side]){
   rrPreview(side,k)
   assert.equal(p[side],k)
   assert.equal($('rrPrice-'+side).textContent,rrReference(p,side))
   assert.equal(p.target,'120');assert.equal(p.manual,'90')
   assert.equal(rrCalc(p).ratio,2)
   assert.equal(localStorage.getItem(rrStoreKey),saved)
  }
  assert.equal(rrReference({entry:100,up:5,atr:2},'up'),rrPrice(110)+' (+10.0%)')
  assert.equal(rrReference({entry:100,down:1.5,atr:2},'down'),rrPrice(97)+' (-3.0%)')
  assert.equal(rrReference({entry:'',up:3,atr:2},'up'),'—')
  assert.equal(rrReference({entry:100,down:2,atr:60},'down'),'—')
  rrPlans.delete(t)
  const restored=getPlan(t)
  assert.equal(restored.target,'120');assert.equal(restored.manual,'90')
  assert.equal(restored.entry,'100')
  rrEdit('entry',kr?'101':'100.33')
  assert.equal(restored.manual,'90')
  rrPlans.set(t,p)
  rrEdit('entry','100');rrEdit('manual','95')
  assert.equal(rrCalc(p).ratio,4)
  rrEdit('manual','100');assert(rrCalc(p).error)
  rrEdit('manual','');assert(rrCalc(p).error)
  rrEdit('manual','90');rrEdit('target','99');assert(rrCalc(p).error)
  rrEdit('target','120');rrEdit('entry','-10');assert(rrCalc(p).error)
  rrReset();assert.deepEqual(rrPlans.get(t),rrDefaults(t))
 }
 if(!kr){
  const next=d=>rrPeak('APP',market.APP.concat({t:d,h:100}),true)
  assert.equal(next('2026-12-18').h,738.01)
  assert.equal(next('2026-12-21').h,737)
  assert.equal(next('2027-01-20').h,622)
  assert.equal(rrPeak('SNPS',market.SNPS,true).h,539.48)
  assert.equal(rrPeak('NEW',market.SNPS,true),null)
 }else{
  assert.equal(Math.round(rrPeak('068270',market['068270'],true).h),239048)
  assert.equal(rrPeak('006400',market['006400'],true).h,723000)
 }
 chosen=shown[0];detail();rrEdit('target','123456')
 chosen=shown[1];detail();assert.notEqual(rrPlans.get(chosen).target,'123456')
 chosen=shown[0];detail();assert.equal(rrPlans.get(chosen).target,'123456')

 const symbol=chosen
 const active=rrPlans.get(symbol)
 const tick=price=>{
  const q={at:'2026-12-16T11:42:00+09:00',status:'OPEN',price}
  rrUpdateQuotes([symbol],new Map([[symbol,q]]))
  render(true)
 }
 const layout=tradeTabHTML(symbol,last(symbol))
 assert(layout.indexOf('id="rr-entry"')<layout.indexOf('ATR 참고가'))
 assert(layout.includes('목표 참고가')&&layout.includes('손절 참고가'))
 rrEdit('target','130');rrEdit('manual','90')
 tick(100)
 assert.equal(active.entry,rrInput(100))
 assert.equal($('rr-entry').value,rrInput(100))
 assert.equal(rrCalc(active).ratio,3)
 assert($('rrVisual').innerHTML.includes('3.00 : 1'))
 tick(110)
 assert.equal(rrCalc(active).ratio,1)
 assert.equal(active.manual,'90');assert.equal(active.target,'130')
 rrEdit('entry','105')
 tick(112)
 assert.equal(active.entry,'105')
 assert(!$('rrFollow').hidden)
 assert.equal($('rrEntryMode').textContent,'고정')
 rrFollow()
 assert.equal(active.entry,rrInput(112))
 assert.equal($('rrEntryMode').textContent,'자동')
 assert.equal(active.manual,'90');assert.equal(active.target,'130')
 rrPreview('down',2.5)
 tick(120)
 assert.equal(active.manual,'90')
 rrUpdateQuotes([symbol],new Map());render(true)
 assert.equal(active.entry,rrInput(120))
 assert(rrQuotes.get(symbol).stale)
 tick(kr?121:121.75)
 rrReset()
 assert.equal(rrPlans.get(symbol).entry,rrInput(kr?121:121.75))
 rrUpdateQuotes([symbol],new Map([[symbol,{status:'PREOPEN'}]]))
 assert.equal(rrPlans.get(symbol).entry,rrInput(market[symbol].at(-1).c))

 const stopPlan=rrPlans.get(symbol), savedBars=market[symbol]
 const pushQuote=(price,low)=>{
  const q={at:'2026-12-16T11:30:00+09:00',status:'OPEN',price,low}
  rrUpdateQuotes([symbol],new Map([[symbol,q]]));render(true)
 }
 const base=+stopPlan.entry
 const currentLow=Math.min(...savedBars.slice(-9).map(x=>x.l))-1
 const expectedMA=price=>rrInput((savedBars.slice(-59).reduce((n,x)=>n+x.c,0)+price)/60)
 pushQuote(base,currentLow)
 assert.equal(stopPlan.low,rrInput(currentLow))
 assert.equal(stopPlan.manual,'')
 assert.equal(stopPlan.ma,expectedMA(base))
 rrPreview('down',1.5)
 pushQuote(base+60,currentLow-1)
 assert.equal(stopPlan.manual,'')
 assert.equal(stopPlan.ma,expectedMA(base+60))
 assert.equal(stopPlan.low,rrInput(currentLow-1))
 rrEdit('manual','99')
 rrEdit('entry','111')
 pushQuote(base+120,currentLow-2)
 assert.equal(stopPlan.manual,'99')
 assert.equal(stopPlan.entry,'111')
 assert.equal(stopPlan.ma,expectedMA(base+120))
 assert.equal(stopPlan.low,rrInput(currentLow-2))
 assert.equal(stopPlan.manual,'99')
 rrReset();assert.equal(rrPlans.get(symbol).low,rrInput(currentLow-2))
 const fixture=Array.from({length:61},(_,i)=>({t:i===60?'2026-12-16':'2026-12-15',c:i===60?500:100,h:i===60?510:105,l:i===50?1:90}))
 liveHistory.set(symbol,fixture)
 pushQuote(160,91)
 assert.equal(rrPlans.get(symbol).ma,rrInput(101))
 assert.equal(rrPlans.get(symbol).low,rrInput(90))
 pushQuote(88,88)
 assert(rrCalc(rrPlans.get(symbol)).pending)
 liveHistory.delete(symbol)

 const data=Array.from({length:365},(_,i)=>({
  t:new Date(Date.UTC(2026,11,16)-(364-i)*86400000).toISOString().slice(0,10),
  c:100,h:i===0?999:i===304?140:i===364?888:101,l:99
 }))
 liveHistory.set(symbol,data)
 const update=(price,high,low=99,status='OPEN')=>{
  rrUpdateQuotes([symbol],new Map([[symbol,{price,high,low,status,at:'2026-12-16T11:33:00+09:00'}]]));render(true)
 }
 update(102,103)
 rrReset()
 const live=rrPlans.get(symbol)
 assert.equal(live.sixty.h,103)
 assert.equal(live.year.h,140)
 assert.equal(live.targetStatus,'장중')
 rrEdit('target','175');rrEdit('manual','91');update(104,110)
 assert.equal(live.sixty.h,110)
 const expectedATR=(rrATR(data.slice(0,-1))*21+11)/22
 assert.equal(live.atr,expectedATR)
 rrPreview('up',7);update(104,110)
 assert.equal(live.atr,expectedATR)
 assert.equal(live.target,'175')
 rrEdit('entry','105');update(107,115,96)
 assert.equal(live.entry,'105')
 assert.equal(live.atr,(21*rrATR(data.slice(0,-1))+19)/22)
 assert(rrReference(live,'up').includes(rrPrice(105+7*live.atr)))
 update(145,150,96)
 assert.equal(live.year.h,150)
 assert.equal(live.target,'175');assert.equal(live.manual,'91')
 assert(live.breakout)
 assert.equal($('rrBreak').hidden,false)
 rrEdit('target','180');update(146,153,95)
 assert.equal(live.target,'180')
 assert.equal(live.year.h,153)
 assert.equal(data.at(-1).h,888)
 rrPreview('up',3);assert.equal(live.target,'180')
 rrUpdateQuotes([symbol],new Map());render(true)
 assert.equal(live.targetStatus,'마지막 조회')
 assert.equal(live.target,'180')
 update(143,155,95,'CLOSE')
 assert.equal(live.targetStatus,'마감')
 assert.equal(live.target,'180');assert.equal(live.year.h,155)
 liveHistory.delete(symbol)
 update(100,null)
 assert.equal(live.targetStatus,'일봉')
 assert.equal(live.atr,rrATR(savedBars))
 rrReset()
 assert.equal($('rr-target').value,'')
 assert.equal($('rr-manual').value,'')
 assert(!rrReadStore()[symbol])
 for(const manual of [true,false]){
  rrPlans.delete(symbol)
  localStorage.setItem(rrStoreKey,JSON.stringify({[symbol]:{basis:manual?'custom':'atr',custom:'456',manual:'100',mode:manual?'manual':'low'}}))
  const restored=getPlan(symbol)
  assert.equal(restored.target,manual?'456':'')
  assert.equal(restored.manual,manual?'100':'')
 }
 const plan={entry:'213500',target:'227500',mode:'manual',manual:'206000'}
 assert.equal(rrCalc(plan).ceiling,kr?213000:213166.66)
 assert(rrVisualHTML(plan).includes('1.87 : 1'))
 if(kr)assert.deepEqual([1999,4999,19999,49999,199999,499999,500999].map(rrFloor),[1999,4995,19990,49950,199900,499500,500000])
 else assert.equal(rrFloor(100.2399),100.23)
 `,ctx)
 console.log(m,'risk calculator passed')
}
