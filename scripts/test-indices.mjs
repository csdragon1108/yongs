import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const code=fs.readFileSync('web/indices.html','utf8').split('<script>')[1].split('</script>')[0]
const els={},el=id=>els[id]??={children:[],tHead:{},tBodies:[{}]}
for(const [id,values] of Object.entries({market:['p','q','all'],period:['20','60','120']}))el(id).children=values.map(value=>({value,setAttribute(){}}))
let csv
const context={document:{getElementById:el,createElement:()=>({click(){}})},location:{search:''},URLSearchParams,URL:{createObjectURL(x){csv=x}},Blob,setTimeout(){}}
vm.runInNewContext(code+';globalThis.db=data',context)
const {rows,pairs,codes}=context.db
assert.equal(rows.length,20823)
assert(el('main').tBodies[0].innerHTML.includes('49.9%'))
assert(el('pair').innerHTML.includes('0.61%'))
const locks={}
for(const x of rows){
 const key=x.t+'_'+x.h+'_'+x.k
 assert(!locks[key]||x.b>locks[key]);locks[key]=x.e
 assert(x.d<x.b&&x.b<x.e&&x.low<=Math.min(0,x.r))
 if(x.k===2)assert(x.p&&x.p<x.d)
}
for(const x of pairs)assert(x.entry?x.d<x.signal&&x.signal<x.entry&&x.entry<x.e:x.wait===0)
for(const button of el('market').children){
 button.onclick()
 for(const period of el('period').children){
  period.onclick()
  el('csv').onclick()
  const lines=(await csv.text()).split('\r\n').slice(1)
  assert.equal(lines.length,rows.filter(x=>x.h==period.value&&(button.value==='all'||codes[button.value].includes(x.t))).length)
  console.log(button.value,period.value,lines.length)
 }
}
for(const ticker of Object.keys(context.db.members)){
 el('stock').value=ticker
 el('stock').onchange()
 assert.doesNotMatch(el('main').tBodies[0].innerHTML+el('pair').innerHTML,/NaN|undefined|Infinity/)
}
