import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
for(const m of ['us','kr']){
 const els={},files=[],ctx={console,URLSearchParams,location:{search:'?market='+m},assert,localStorage:{getItem(){},setItem(){}},clearTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],replaceChildren(){},setAttribute(){},showModal(){}}},createElement(){return {click(){}}}},setTimeout(){},Blob,URL:{createObjectURL(b){files.push(b)}}}
 const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
 vm.runInNewContext(init+`;
 const trial=(va,vb,vc)=>dipVolume([...Array(17).fill(va),...Array(3).fill(vb),...Array(3).fill(vc)].map(v=>({v})))
 assert.equal(trial(100,100,100).score,0)
 assert.equal(trial(200,80,100).score,5)
 assert.equal(trial(30,150,100).score,5)
 assert.equal(trial(200,150,100).score,10)
 assert.equal(trial(100,100,null),null)
 assert.equal(dipVolume([]),null)
 for(const t of shown){
  const b=last(t);chosen=t;detailTab='trade';render()
  const dip=b.entry.label==='상승 중 눌림'
  const data=market[t].map(q=>q.v).reverse(),sum=(start,n)=>data.slice(start,start+n).reduce((a,x)=>a+x,0)
  const expected=5*Number(sum(0,3)*20<sum(3,20)*3)+5*Number(sum(0,3)<sum(3,3))
  assert.equal(b.dipVol?.score,dip?expected:undefined)
  assert.equal($('detail').innerHTML.includes('눌림 거래량 '+expected+'/10'),dip)
  assert.equal(b.ts,series(market[t]).at(-1).ts)
  assert.equal(b.score,total(b.parts))
  console.log(t,b.score,b.ts,b.entry.label,b.dipVol?.score??'—')
 }
 openGuideModal();assert($('content').innerHTML.includes(volumeRule))
 downloadCSV();
 `,ctx)
 const [header,...lines]=(await files[0].text()).split('\r\n').map(x=>x.split('","'))
 const i=header.indexOf('눌림 거래량 점수(10)')
 assert(i>0)
 for(const row of lines){assert.equal(row.length,header.length);assert.equal(row[i]!=='',row[i-1]==='상승 중 눌림')}
}
