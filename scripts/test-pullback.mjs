import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const html=fs.readFileSync('web/pullback.html','utf8')
const els={},el=id=>els[id]??={children:[],tHead:{},tBodies:[{}]}
for(const [id,values] of Object.entries({market:['kr','us','all'],period:['20','60','120']}))el(id).children=values.map(value=>({value,setAttribute(){}}))
let csv
const context={document:{getElementById:el,createElement:()=>({click(){}})},location:{search:'?market=kr'},URLSearchParams,URL:{createObjectURL(x){csv=x}},Blob,setTimeout(){}}
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+';globalThis.db=data',context)
const {rows,pairs,codes}=context.db
assert(el('main').tBodies[0].innerHTML.includes('15.98%'))
assert(el('pair').innerHTML.includes('2.38%'))
let count=0
for(const button of el('market').children){
 button.onclick()
 const set=button.value==='all'?Object.values(codes).flat():codes[button.value]
 for(const period of el('period').children){
  period.onclick()
  for(const ticker of ['',...set]){
   el('stock').value=ticker
   el('stock').onchange()
   const chosen=x=>x.h==period.value&&(ticker?x.t===ticker:set.includes(x.t))
   const list=rows.filter(chosen)
   el('csv').onclick()
   const lines=(await csv.text()).split('\r\n').slice(1)
   assert.equal(list.length,lines.length)
   assert.equal(lines.filter(x=>x.split(',')[7]).length,pairs.filter(chosen).length)
   assert.equal(el('log').innerHTML.split('<tr>').length,list.length+2)
   for(const key of ['main','insight','pair','conditional','log'])assert.doesNotMatch((key==='main'?el(key).tBodies[0].innerHTML:el(key).innerHTML||el(key).textContent),/NaN|undefined|Infinity/)
   count++
  }
 }
}
for(const [i,x] of rows.entries()){
 assert(x.d<x.b&&x.b<x.e)
 assert(x.low<=Math.min(x.r,0))
 if(x.k===2)assert(x.p&&x.p<x.d)
 assert(!rows.slice(0,i).some(y=>x.t===y.t&&x.k===y.k&&x.h===y.h&&y.e>=x.b))
}
for(const x of pairs)assert(x.entry?x.d<x.signal&&x.signal<x.entry&&x.entry<x.e:x.wait===0)
console.log(count,'views and CSV exports passed')
