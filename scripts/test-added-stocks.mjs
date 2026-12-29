import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read=f=>fs.readFileSync('web/'+f+'.js','utf8')
const init=[read('data'),read('business'),read('research'),read('sync').split('(async()=>')[0],read('app')].join(';\n')
for(const market of ['kr','us']){
 const els={}
 const ctx={assert,URLSearchParams,location:{search:'?market='+market},localStorage:{getItem(){},setItem(){}},
  clearTimeout(){},setTimeout(){},document:{hidden:true,documentElement:{setAttribute(){},getAttribute(){return 'light'}},
   addEventListener(){},getElementById(id){return els[id]??={value:'',children:[],focus(){},replaceChildren(){},setCustomValidity(){},setAttribute(){}}}}}
 vm.runInNewContext(init+`
 const rows=['2025.03','2025.06','2025.09','2025.12','2026.03'].map(date=>({date,r:100,n:5,m:5,ebit:5}))
 Object.assign(rows[4],{r:115,n:11.5,m:10,ebit:11.5})
 const stock={securityType:'stock',quarters:rows}
 const result=assessResults(stock)
 assert.equal(result.focus.count,3)
 assert.equal(result.score,13+8+10+10+20)
 assert.equal(assessResults({...stock,securityType:'etf'}),null)
 assert.equal(assessResults({...stock,securityType:'etn'}),null)
 for(const change of [{r:0},{r:null},{n:null},{date:'2026.06'},{m:null,o:null,ebit:null}]){
  assert.equal(assessResults({...stock,quarters:[...rows.slice(0,4),{...rows[4],...change}]}),null)
 }
 assert.equal(assessResults({...stock,quarters:rows.slice(1)}),null)
 Object.assign(rows[4],{r:80,n:-5,m:-10,ebit:-8})
 assert.equal(assessResults(stock).focus.count,0)
 assert.equal(assessResults(stock).score,15)
 const codes=kr?['005930','006400']:['MSFT','ANET']
 openAddModal()
 pickSearchResult(codes[0],'First')
 assert.equal($('stockName').value,'First')
 onStockSearch('Second')
 assert.equal($('ticker').value,'')
 pickSearchResult(codes[1],'Second')
 assert.equal($('ticker').value,codes[1])
 assert.equal($('stockName').value,'Second')
 $('ticker').oninput()
 assert.equal($('stockName').value,'')
 const first=shown[0]
 chosen=first
 market.PREVIEW=[{t:'2099-01-01'}]
 render()
 assert($('asof').textContent.includes(technical[first].at(-1).t.replaceAll('-','.')))
 latestQuotes.set(first,{at:'2099-01-02T12:00',status:'CLOSE'})
 updateAsof()
 assert($('asof').textContent.includes('일봉 지연'))
 assert(!isBuyWatch('PREVIEW'))
 `,ctx)
}
console.log('KR/US selection, selected chart date and reported-quarter scoring passed')
