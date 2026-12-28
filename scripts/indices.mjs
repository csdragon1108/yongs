// node scripts/indices.mjs <data dir with KRX members.json and kr/<ticker>-navp Naver daily XML>
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const dir=process.argv[2],read=f=>fs.readFileSync(f,'utf8')
const app=read('web/app.js')
const rules=app.slice(app.indexOf('const avg='),app.indexOf('const technical='))+'\n'+app.slice(app.indexOf('function priceState('),app.indexOf('function revisions('))
const {series,priceState}=Function('fmt',rules+'\nreturn {series,priceState}')((x,n)=>x.toFixed(n))
const members=JSON.parse(read(path.join(dir,'members.json')))
const codes={p:[],q:[]},labels=['상승 중 눌림','눌림 주의','눌림 후 반등'],trades=[],horizons=[20,60,120]
const start='2021-12-15',end='2026-12-14'
function readPrices(t){
 const xml=read(path.join(dir,'kr',t+'-navp'))
 assert(xml.includes('symbol="'+t+'"'))
 return [...xml.matchAll(/data="([0-9|]+)"/g)].map(x=>{
  const [date,o,h,l,c,v]=x[1].split('|').map(Number)
  return {t:String(date).replace(/(....)(..)(..)/,'$1-$2-$3'),o,h:Math.max(o,h,c),l:Math.min(o,l,c),c,v}
 }).filter(x=>x.t>='2021-01-01'&&x.t<=end)
}
const dates=readPrices('069500').map(x=>x.t)
const first=dates.indexOf(start)
const ret=(b,e)=>Math.round((e.c*.999/(b.o*1.001)-1)*1e8)/1e6
assert(first>110&&dates.at(-1)===end)
let short=0,delays=0
for(let [t,[name,m]] of Object.entries(members)){
 codes[m].push(t)
 const raw=readPrices(t),offset=dates.length-raw.length
 assert.deepEqual(raw.map(x=>x.t),dates.slice(offset))
 if(offset>first)short++
 const a=raw.map((r,i)=>({...r,i:i+offset})).filter(r=>r.o>0&&r.l>0&&r.c>0&&r.v>0)
 const bars=series(a),delta=a.length-bars.length
 for(let j=24;j<bars.length;j++){
  const b=bars[j],r=a[j+delta]
  if(r.i<first)continue
  const k=labels.indexOf(priceState(bars.slice(j-24,j+1)).label)
  r.k=k;r.safe=b.c>=b.m60
  assert.equal(b.t,r.t)
  if(j%381===0)assert.equal(labels.indexOf(priceState(series(a.slice(0,j+delta+1))).label),k)
  if(k===2)for(let u=j+delta-1;u>=j+delta-5&&a[u].safe&&r.i-a[u].i<=5;u--){
   if(a[u].k===1){r.prior=a[u].i;break}
  }
 }
 for(const h of horizons){
  const lock=[0,0,0]
  for(let i=0;i<a.length-1;i++){
   const s=a[i],k=s.k,b=a[i+1]
   if(!(k>=0)||s.i<lock[k]||b.i!==s.i+1||(k===2&&s.prior===undefined))continue
   let j=i+1
   while(j<a.length&&a[j].i<s.i+h)j++
   if(j===a.length)break
   const e=a[j]
   lock[k]=e.i
   if(e.i>s.i+h)delays++
   const row=[t,h,k,s.i,e.i,ret(b,e),Math.min(0,...a.slice(i+1,j+1).map(x=>ret(b,x)))]
   if(k===2)row.push(s.prior)
   if(k===1){
    let z=i+1
    while(a[z].i<=s.i+5&&a[z].safe&&a[z].k!==2)z++
    if(a[z].i<=s.i+5&&a[z].safe&&a[z+1].i===a[z].i+1){
     assert(a[z].prior>=s.i)
     row.push(a[z].i,ret(a[z+1],e))
    }
   }
   trades.push(row)
  }
 }
}
assert.equal(codes.p.length,200);assert.equal(codes.q.length,150)
const data={kinds:labels,codes,members,dates,trades,horizons,short,delays}
const bytes=Buffer.from(JSON.stringify(data))
fs.writeFileSync(path.join(dir,'trades.json'),bytes)
console.log(trades.length,'trades',short,'short histories',delays,'delayed exits',bytes.length,'bytes')

const template=read('scripts/pullback-template.html').replaceAll('\r\n','\n')
const page=template.replaceAll('눌림 매수 전략 비교','국내 지수별 눌림 전략 비교')
 .replace('<a href="./indices.html">코스피200 · 코스닥150 비교 →</a>','<a href="./pullback.html?market=kr">관심종목 비교 →</a>')
 .replace('</p></header>','</p><p>2026년 12월 정기변경 명단을 과거에 적용했습니다. 당시 편출 종목이 빠지는 생존편향이 있습니다.</p></header>')
 .replace('<button value="kr">국내</button><button value="us">미국</button>','<button value="p">코스피200</button><button value="q">코스닥150</button>')
 .replace('</style>','@media(max-width:660px){#market{flex-basis:100%}#stock{max-width:100%;width:100%}#period{flex-basis:100%}}</style>')
 .replace('선택한 조건의 모든 거래를 최신순으로 표시합니다.','최근 100건까지 표시합니다. 전체 내역은 CSV에서 확인하세요.')
 .replace('lines.map(line=>','lines.slice(0,100).map(line=>')
 .replace(/<p>국내는 네이버.*?<\/p>/,'<p><a href="https://index.krx.co.kr/board/MKD01040000/bbs">한국거래소 지수운영공지</a>의 2026년 11월 18일 발표 자료에 수록된 12월 정기변경 명단을 사용했습니다. 기간 중 신규 상장한 '+short+'종목은 유효한 일봉 102개 이상이 쌓인 시점부터 집계했습니다. 신호가 없거나 보유 기간이 부족한 종목은 거래 수에 들어가지 않습니다.</p><p>네이버 증권 수정 일봉을 사용했고 배당은 별도로 더하지 않았습니다. 수정 고가·저가가 시가나 종가를 벗어나면 해당 가격까지 범위를 넓혔습니다. 거래가 없는 날은 지표 계산에서 제외하고 다음 거래일에 매수할 수 없으면 건너뛰었습니다. 청산일에 거래가 없었던 '+delays+'건은 거래 재개일 종가로 청산했습니다. 보유 기간과 반등 대기 기간은 시장 거래일 기준입니다.</p>')
 .replace('국내 5종목과 미국 8종목','지수 구성종목 350개')
 .replace(/<footer>.*?<\/footer>/,'<footer><a href="./pullback.html?market=kr">관심종목 5년 백테스트</a> <a href="./?market=kr">관심종목 분석</a></footer>')
 .replace(/const names=.*\n/,'const name=t=>data.members[t][0]\n')
 .replace("['us','all'].includes(params.get('market'))?params.get('market'):'kr'","['p','q'].includes(params.get('market'))?params.get('market'):'all'")
 .replaceAll('[...data.codes.kr,...data.codes.us]','[...data.codes.p,...data.codes.q]')
 .replace("set.length+'종목'","new Set(rows.map(x=>x.t)).size+' / '+set.length+'종목 거래'")
 .replace('codes.map(t=>','codes.slice().sort((a,b)=>name(a).localeCompare(name(b),"ko")).map(t=>')
 .replace("name(t)+'</option>'","name(t)+' · '+t+'</option>'")
 .replace('<p>신호 다음 날','<p>거래가 발생한 종목 수를 전체 종목 수와 함께 표시합니다. 신호 다음 날')
 .replace('__DATA__',()=>bytes.toString().replaceAll('<','\\u003c')+'\n'+
 'data.rows=[];data.pairs=[]\nfor(const [t,h,k,i,j,r,low,z,wait] of data.trades){const D=data.dates,d=D[i],b=D[i+1],e=D[j];data.rows.push({t,h,k,r,low,d,b,e,p:k===2?D[z]:""});if(k===1)data.pairs.push({t,h,d,b,e,r,signal:D[z]||"",entry:D[z+1]||"",wait:wait??0})}')
fs.writeFileSync('web/indices.html',page)
