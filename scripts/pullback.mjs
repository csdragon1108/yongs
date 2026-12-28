// Run node scripts/pullback.mjs <directory with kr/<code>-navp and backtest/<ticker>.json>
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
const base=process.argv[2],read=f=>fs.readFileSync(f,'utf8')
const app=read('web/app.js')
const rules=app.slice(app.indexOf('const avg='),app.indexOf('const technical='))+'\n'+app.slice(app.indexOf('function priceState('),app.indexOf('function revisions('))
const {series,priceState}=Function('fmt',rules+'\nreturn {series,priceState}')((x,n)=>x.toFixed(n))
const start='2021-12-15',end='2026-12-14',fee=.001
const codes={kr:['068270','006400','108490','352820','000660'],us:['ANET','PLTR','SNPS','ZETA','APP','CRWD','AMZN','META']}
const kinds=['상승 중 눌림','눌림 주의','눌림 후 반등']
const rows=[],pairs=[],horizons=[20,60,120]
function load(t,kr){
 let a
 if(kr){
  const s=read(path.join(base,'kr',t+'-navp'))
  assert(s.includes('symbol="'+t+'"'))
  a=[...s.matchAll(/data="([0-9|]+)"/g)].map(x=>{
   const [d,o,h,l,c,v]=x[1].split('|').map(Number)
   if(h<c){assert.equal(t,'006400');assert.equal(d,20221101);assert.equal(c-h,1)}
   return {t:String(d).replace(/(....)(..)(..)/,'$1-$2-$3'),o,h:Math.max(h,c),l,c,v,adj:c}
  })
 }else{
  const x=JSON.parse(read(path.join(base,'backtest',t+'.json'))).chart.result[0]
  assert.equal(x.meta.symbol,t)
  const p=x.indicators.quote[0]
  a=x.timestamp.map((sec,i)=>({t:new Date(sec*1000).toISOString().slice(0,10),o:p.open[i],h:p.high[i],l:p.low[i],c:p.close[i],v:p.volume[i],adj:x.indicators.adjclose[0].adjclose[i]}))
 }
 a=a.filter(r=>r.t>='2021-01-01'&&r.t<=end)
 for(const [i,r] of a.entries()){
  assert(r.l>0&&r.v>0&&r.adj>0&&r.h>=Math.max(r.o,r.c)-.0001&&r.l<=Math.min(r.o,r.c)+.0001&&(!i||a[i-1].t<r.t),t+JSON.stringify(r))
  r.openAdj=r.o*r.adj/r.c
  for(const k of ['h','l','c'])r[k]=+r[k].toFixed(4)
 }
 return a
}
const ret=(b,s)=>100*(s.adj*(1-fee)/(b.openAdj*(1+fee))-1)
const round=x=>+x.toFixed(6)
for(const [market,tickers] of Object.entries(codes)){
 const kr=market==='kr'
 const dates=load(kr?'069500':'QQQ',kr).filter(x=>x.t>=start).map(x=>x.t)
 assert.equal(dates[0],start);assert.equal(dates.at(-1),end)
 for(const t of tickers){
  const a=load(t,kr),first=a.findIndex(x=>x.t===start),bars=series(a),offset=a.length-bars.length
  assert.deepEqual(a.slice(first).map(x=>x.t),dates)
  assert(first>=offset+30)
  for(let i=first-5;i<a.length;i++){
   const j=i-offset,b=bars[j],kind=kinds.indexOf(priceState(bars.slice(j-24,j+1)).label)
   assert.equal(a[i].t,b.t)
   if(kind===2||i%41===0){
    const seen=series(a.slice(0,i+1))
    assert.equal(kinds.indexOf(priceState(seen).label),kind)
    assert.equal(b.ts,seen.at(-1).ts)
   }
   a[i].kind=kind
   a[i].held=b.c>=b.m60
   if(kind===2)for(let k=i-1;k>=i-5&&a[k].held;k--){
    if(a[k].kind===1&&k>=first){a[i].prior=k;break}
   }
  }
  for(const h of horizons){
   const locks=[0,0,0]
   for(let i=first;i+h<a.length;i++){
    const s=a[i],k=s.kind
    if(k<0||i<locks[k]||(k===2&&s.prior===undefined))continue
    locks[k]=i+h
    const b=a[i+1],e=a[i+h],r=round(ret(b,e))
    const low=round(Math.min(0,...a.slice(i+1,i+h+1).map(x=>ret(b,x))))
    rows.push({t,h,k,d:s.t,b:b.t,e:e.t,r,low,p:k===2?a[s.prior].t:''})
    if(k===1){
     let j=i+1
     while(j<=i+5&&a[j].held&&a[j].kind!==2)j++
     const enter=j<=i+5&&a[j].held
     if(enter)assert(a[j].prior>=i)
     pairs.push({t,h,d:s.t,b:b.t,e:e.t,r,signal:enter?a[j].t:'',entry:enter?a[j+1].t:'',wait:enter?round(ret(a[j+1],e)):0})
    }
   }
  }
 }
}
const data={start,end,codes,kinds,rows,pairs,horizons}
const template=read('scripts/pullback-template.html')
assert(template.includes('__DATA__'))
fs.writeFileSync('web/pullback.html',template.replace('__DATA__',JSON.stringify(data)))
console.log(rows.length,'trades',pairs.length,'pairs')
