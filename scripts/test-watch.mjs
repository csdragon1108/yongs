import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
for(const [m,t] of [['kr','068270'],['us','ZETA']]){
 const els={}
 const ctx={assert,console,t,URLSearchParams,location:{search:'?market='+m+'&ticker='+t},localStorage:{getItem(){},setItem(){}},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){}}}},setTimeout(){}}
 vm.runInNewContext(init+`;
 assert(isBuyWatch(t))
 assert(!isBuyWatch('UNKNOWN'))
 assert($('list').innerHTML.includes('is-selected is-watch'))
 assert($('list').innerHTML.includes('aria-label="매수 관심"'))
 $('search').value=t
 render()
 assert.equal($('buyWatchCount').textContent,'매수 관심 1개')
 const base=last(t)
 for(const [score,ts,label,yes] of [
  [70,60,'눌림 후 반등',true],[70,60,'상승 중 눌림',true],
  [69,90,'눌림 후 반등',false],[80,59,'상승 중 눌림',false],
  [95,95,'과열',false],[85,73,'눌림 주의',false],[86,76,'추세상승',false]
 ]){
  base.score=score
  currentPositions.set(t,{...base,ts,entry:{...base.entry,label},bar:technical[t].at(-1),basis:'장중',at:'09:42'})
  render(true)
  assert.equal(isBuyWatch(t),yes)
  assert.equal($('list').innerHTML.includes('is-watch'),yes)
  assert.equal($('buyWatchCount').textContent,yes?'매수 관심 1개':'매수 관심 0개')
 }
 currentPositions.clear()
 assert(isBuyWatch(t))
 archive=true
 assert(!isBuyWatch(t))
 `,ctx)
 console.log(m,'watch highlighting passed')
}
