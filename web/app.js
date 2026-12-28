// Stockfolio — Antigravity Editorial Trading Workbench
// Core quantitative engine + interactive charting + R/R sizing + personal trade memos

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(x,d=1)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=x=>x==null||!Number.isFinite(x)?'—':(x>0?'+':'')+fmt(x)+'%';
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const total=a=>a.reduce((s,v)=>s+v,0);
const clip=x=>Math.max(0,Math.min(1,x));
const compare=(x,y,p)=>x>y?p:x<y?0:p/2;
const delta=x=>(x>0?'+':'')+x+'점';

const keys=['향후 실적 전망 및 컨센서스 변화','사업 경쟁력·성장 지속성·사업 위험','재무 건전성 및 수익성','밸류에이션 및 시장 기대치','실적 발표 및 이벤트 위험'];
const max=[25,20,25,20,10];
const trendNames=['볼린저밴드 점수(25)','일목균형표 점수(35)','이동평균 점수(40)','밴드 하단','밴드 상단','%B','전환선','기준선','현재 선행스팬 A','현재 선행스팬 B','20일선','60일선','5거래일 전 추세점수'];
const fields={r:'매출',y:'매출 성장률 YoY',gm:'매출총이익률',o:'영업이익',m:'영업이익률',eps:'희석 EPS ($)',epsYoY:'EPS 성장률 YoY',roe:'ROE (최근 4분기)',fcf:'FCF',fm:'FCF 마진',sm:'주식보상비 / 매출',forward:'분기 말 선행 PER'};
if(kr){fields.eps='EPS (원)';delete fields.sm;}

const modeKey=kr?'stockfolio.kr.v1':'stockfolio1';
const themeKey='stockfolio.theme';
const refreshKey='stockfolio.refresh.ms';
const rrStoreKey='stockfolio.rr.v1.'+sfMarket;
const rrSizingKey='stockfolio.sizing.v1.'+sfMarket;
const memoStoreKey='stockfolio.memo.v1.'+sfMarket;

const krTitle=t=>kr?(db[t]?.name||autoData.get(t)?.name||state.labels?.[t]||t):(db[t]?.name||autoData.get(t)?.name||state.labels?.[t]||t);
const krSource=t=>'https://kwcomp.fnguide.com/CompanyInfo/Consensus?cmp_cd='+t;
const krValue=t=>'https://comp.wisereport.co.kr/company/c1010001.aspx?cmp_cd='+t;
const krChart=t=>'https://finance.yahoo.com/quote/'+t+(t==='108490'?'.KQ':'.KS')+'/history/';
const autoHeading=t=>db[t]?.name||autoData.get(t)?.name||state.labels?.[t]||t;
const autoSource=t=>kr?'https://m.stock.naver.com/domestic/stock/'+t+'/total':'https://m.stock.naver.com/worldstock/stock/'+(autoData.get(t)?.id||latestQuotes.get(t)?.reuters||t)+'/total';
const last=t=>db[t]?.rows.at(-1)??autoData.get(t)?.b;

const rule='<b>배점 구성 (100점)</b><br>3~6개월 스윙 관점에서 20·60일 이동평균선으로 중기 방향(40점), 일목균형표로 구름대와 추세 일치 여부(35점), 볼린저밴드로 단기 가격 위치(25점)를 합산합니다.<br><br><b>20·60일선 (40점)</b>: 20일선 위(10), 60일선 위(10), 정배열(10), 5일 전 대비 20일선 상승(5), 60일선 상승(5).<br><b>일목균형표 (35점)</b>: 구름 위(15/안 7.5), 전환선>기준선(8), 후행스팬>26일 전 종가(6), 선행 양운(6).<br><b>볼린저밴드 (25점)</b>: 20일 ±2σ 기준 당일 %B(15) + 5일 평균 %B(10).';
const positionRules={
 '추세하락':'주가가 60일선 아래이고 추세점수가 40점 미만입니다.',
 '횡보':'뚜렷한 방향성 조건에 해당하지 않는 중립 구간입니다.',
 '추세상승':'추세점수 60점 이상이며 주가가 20일선과 60일선 위에서 상승 중입니다.',
 '과열':'추세 60점 이상 + 60일선 위에서 볼린저 상단 돌파 또는 %B 90% 이상 & 20일선 +5% 이상 구간입니다.',
 '눌림 주의':'60일선 이상이지만 60일선이 꺾였거나, 20일선 아래에서 10일 고점 대비 -7% 이상 하락 & %B 10% 이하인 깊은 조정 구간입니다.',
 '상승 중 눌림':'정배열·60일선 상승·60일선 지지 상태에서 20일선 이하이거나 10일 고점 대비 -3% 이상 조정(%B 60% 이하) 구간입니다.',
 '눌림 후 반등':'직전 5거래일 내 눌림 이후 60일선을 지키고 20일선·전일 고가를 거래량(20일 평균 이상) 동반 돌파한 구간입니다.'
};
const volumeRule='‘상승 중 눌림’ 종목에서 최근 3거래일 평균 거래량이 직전 20일 평균보다 적으면 5점, 직전 3일 평균보다 적으면 5점을 부여합니다(최대 10점). 거래량 감소 눌림을 확인하는 보조 지표입니다.';
const checkText=(kr?'국내는 2027년 예상 EPS가 1개월·3개월 전보다 모두 높아야 상향입니다. ':'')+'최근 분기 매출 YoY 성장 가속, 직전 분기 대비 영업이익률 개선, 향후 연간 EPS 컨센서스 상향의 3가지 핵심 조건을 점검합니다.';
const missingFCF='<p class="alert-banner" style="margin:12px 0">로보티즈의 유형자산 취득 누계 변동으로 단일 분기 FCF를 확정할 수 없어 —로 표시했습니다.</p>';

// ==================== THEME ====================
function applyTheme(theme){
 const t=theme==='dark'?'dark':'light';
 if(typeof document!=='undefined'&&document.documentElement?.setAttribute){
  document.documentElement.setAttribute('data-theme',t);
  const meta=$('themeMeta');
  if(meta)meta.setAttribute('content',t==='dark'?'#0b0f17':'#ffffff');
  const btn=$('themeToggle');
  if(btn)btn.textContent=t==='dark'?'☀️':'🌙';
 }
}
function toggleTheme(){
 const cur=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';
 const next=cur==='dark'?'light':'dark';
 try{localStorage.setItem(themeKey,next);}catch{}
 applyTheme(next);
}
(()=>{
 let saved='light';
 try{saved=localStorage.getItem(themeKey)||'light';}catch{}
 applyTheme(saved);
})();

// ==================== QUANT ENGINE ====================
function series(quotes){
 let result=[];
 for(let i=0;i<quotes.length;i++){
  let {c,t}=quotes[i],slice=n=>quotes.slice(Math.max(0,i-n+1),i+1),mid=n=>{let a=slice(n);return (Math.max(...a.map(x=>x.h))+Math.min(...a.map(x=>x.l)))/2;};
  let close=slice(20).map(x=>x.c),m20=avg(close),m60=avg(slice(60).map(x=>x.c)),width=2*Math.sqrt(avg(close.map(x=>(x-m20)**2))),lo=m20-width,hi=m20+width,pb=width?(c-lo)/(hi-lo):.5;
  let ten=mid(9),base=mid(26),futureA=(ten+base)/2,futureB=mid(52);
  let r={t,c,h:quotes[i].h,l:quotes[i].l,v:quotes[i].v,m20,m60,lo,hi,pb,ten,base,futureA,futureB};
  result.push(r);
  if(i<77)continue;
  let old=result[i-26],prev=result[i-5],a=old.futureA,b=old.futureB,top=Math.max(a,b),bottom=Math.min(a,b),inside=c>top?'위':c<bottom?'아래':'안',pb5=avg(result.slice(-5).map(x=>clip(x.pb)));
  let bb=15*clip(pb)+10*pb5,ichi=(c>top?15:c<bottom?0:7.5)+compare(ten,base,8)+compare(c,old.c,6)+compare(futureA,futureB,6);
  let moving=compare(c,m20,10)+compare(c,m60,10)+compare(m20,m60,10)+compare(m20,prev.m20,5)+compare(m60,prev.m60,5);
  Object.assign(r,{a,b,top,bottom,inside,pb5,bb,ichi,moving,ts:Math.round(bb+ichi+moving),lag:old.c,prev20:prev.m20,prev60:prev.m60});
 }
 return result.slice(77);
}

function dipVolume(bars){
 const values=bars.slice(-23).map(r=>r.v);
 if(values.length!==23||values.some(v=>!Number.isFinite(v)||v<=0))return null;
 const recent=avg(values.slice(-3)),long=avg(values.slice(0,20)),short=avg(values.slice(-6,-3));
 return {recent,long,short,score:(recent<long?5:0)+(recent<short?5:0)};
}

function priceState(list){
 const r=list.at(-1),prior=list.at(-2),gap=100*(r.c/r.m20-1),gap60=100*(r.c/r.m60-1);
 const up=x=>x.m20>x.m60&&x.m60>x.prev60&&x.c>=x.m60;
 const peakAt=i=>Math.max(...list.slice(i-9,i===-1?undefined:i+1).map(q=>q.c));
 const deep=i=>{const x=list.at(i);return x.c>=x.m60&&x.c<x.m20&&x.c*100<=93*peakAt(i)&&x.pb<=.10;};
 const dip=i=>{const x=list.at(i);return up(x)&&!deep(i)&&(x.c<=x.m20||(x.c<=.97*peakAt(i)&&x.pb<=.60));};
 const vol=avg(list.slice(-21,-1).map(x=>x.v)),strong=r.ts>=60&&gap60>0;
 const hot=strong&&(r.c>=r.hi||(r.pb>=.9&&gap>=5));
 const flatDip=x=>x.m20>x.m60&&x.m60<=x.prev60&&x.c>=x.m60&&x.c<=x.m20;
 const caution=i=>deep(i)||flatDip(list.at(i));
 const recent=[-2,-3,-4,-5,-6].some(i=>(dip(i)||caution(i))&&list.slice(i).every(x=>x.c>=x.m60));
 const rebound=recent&&strong&&up(r)&&r.c>r.m20&&r.c>prior.h&&r.v>=vol;
 const [label,tone,summary]=hot?['과열','hot','볼린저 상단 부근 강세 구간입니다. 추격 매수보다 분할·눌림 대기가 유리합니다.']:
  rebound?['눌림 후 반등','bounce','눌림 이후 20일선과 전일 고가를 거래량 동반 돌파했습니다.']:
  deep(-1)?['눌림 주의','caution','20일선 아래에서 10일 고점 대비 '+fmt(100*(1-r.c/peakAt(-1)),1)+'% 하락했습니다 (%B '+fmt(100*r.pb,1)+'%).']:
  dip(-1)?['상승 중 눌림','check','정배열과 60일선 지지를 유지하며 건강한 조정을 거치고 있습니다.']:
  flatDip(r)?['눌림 주의','caution','20일선 아래에서 60일선은 지지하지만 60일선 기울기가 둔화됐습니다.']:
  strong&&r.c>r.m20?['추세상승','green','20일선과 60일선 위에서 상승 추세가 이어지고 있습니다.']:
  r.ts<40&&gap60<0?['추세하락','red','60일선 하회 및 추세점수 40점 미만 약세 구간입니다.']:
  ['횡보','gray','방향성이 뚜렷하지 않은 중립·혼조 구간입니다.'];
 return {label,tone,gap,gap60,summary,vol,ratio:r.v/vol};
}

function revisions([old,mid,now]){
 if(![old,mid,now].every(Number.isFinite)||!old||!mid)return {d30:null,d60:null,name:'미확인',pass:false};
 const d30=100*(now/mid-1),d60=100*(now/old-1);
 const name=d30>0&&d60>0?'상향':d30<0&&d60<0?'하향':!d30&&!d60?'유지':d30*d60<0?'혼조':d30===0?'30일 유지':'60일 유지';
 return {d30,d60,name,pass:name==='상향'};
}

function growthEPS(x,y){
 if(![x,y].every(Number.isFinite))return '—';
 if(y<0&&x>0)return '흑자전환';
 if(y>0&&x<0)return '적자전환';
 if(y<0&&x<0)return x===y?'동일':x>y?'적자축소':'적자확대';
 if(y<=0)return '—';
 return 100*(x/y-1);
}

// ==================== STATE INIT ====================
if(kr)koreaData();
sfInstallData();

let state=JSON.parse(localStorage.getItem(modeKey)||'{"extra":[],"out":[]}');
let archive=false,chosen=new URLSearchParams(location.search).get('ticker')||(kr?listKR[0]:'ANET');
let filter=0,sortMode=0,metric='r',shown=[],detailTab='trade',chartView=0,chartSpan=60,showPlanLines=true;
let mobileView='list';
const sortModes=[{k:'',label:'정렬: 기본'},{k:'chg',label:'정렬: 등락률'},{k:'ts',label:'정렬: 추세점수'},{k:'score',label:'정렬: 종합점수'}];

function save(){localStorage.setItem(modeKey,JSON.stringify(state));}
if(!kr&&!state.watch20261216){
 const requested=['ANET','PLTR','CRWD','AMZN','META'];
 state.out=state.out.filter(t=>!requested.includes(t));
 state.extra=[...new Set(state.extra.filter(t=>!db[t]))];
 state.watch20261216=true;
 save();
}
sfSyncState();

const technical={};
for(const [t,{rows}] of Object.entries(db)){
 for(const b of rows){
  b.y=100*(b.r/b.p-1);b.m=100*b.o/b.r;b.gm=100*b.g/b.r;b.cm=100*b.c/b.r;
  if(!kr){b.sm=100*b.s/b.r;b.cr=b.ca/b.cl;b.nm=100*b.n/b.r;b.lr=100*b.l/b.a;}
  if(b===rows.at(-1)){b.parts=ratings[t][0];b.score=b.parts.reduce((a,c)=>a+c);b.pe=ratings[t][1];}
 }
 const list=technical[t]=series(market[t]),r=list.at(-1),ts=r.ts,prior=list.at(-6).ts;
 const values=[r.bb,r.ichi,r.moving,r.lo,r.hi,r.pb*100,r.ten,r.base,r.a,r.b,r.m20,r.m60,prior];
 const b=rows.at(-1),e=estimates[t],p=rows.at(-2),rev=revisions(e.est);
 rows.forEach((row,i)=>row.epsYoY=kr?(row.epsPrev==null?'—':growthEPS(i===4?row.eps:row.gaapEPS,row.epsPrev)):growthEPS(row.eps,i===4?rows[0].eps:e.prior[i]));
 const entry=priceState(list);
 const accel=b.y>0&&b.y>p.y,improve=b.m>p.m;
 Object.assign(b,{
  ts,values,price:r.c,move:ts-prior,
  direction:ts>=80?'강한 상승':ts>=60?'상승':ts>=40?'혼조':ts>=20?'하락':'강한 하락',
  tone:ts>=60?'green':ts<40?'red':'gray',
  entry,
  dipVol:entry.label==='상승 중 눌림'?dipVolume(market[t]):null,
  focus:{accel,improve,rev,count:Number(accel)+Number(improve)+Number(rev.pass),expected:kr?growthEPS(e.forwardEPS,e.ttm):100*(total(e.next)/total(e.trailing)-1)}
 });
}

// ==================== AUTO COMPANY LOADER & SEARCH ====================
const autoData=new Map(),autoQueue=[];
let autoInFlight=0,searchTimer,searchVersion=0;
const autoMsg=t=>{const d=autoData.get(t);return d?.loading?'조회 중…':d?.quarters?.length?'자동 조회':d?.securityType==='etf'||d?.securityType==='etn'?'ETF':d?.error||'대기';};

// Reported results only. Keep this distinct from the hand-reviewed ratings and estimates.
const fundamentals=t=>db[t]?last(t):autoData.get(t)?.assessment;
function assessResults(d){
 if(d.securityType!=='stock')return null;
 const rows=d.quarters.slice(-5);
 if(rows.length!==5)return null;
 const month=date=>{
  const m=/^(\d{4})\.(0[1-9]|1[012])$/.exec(date);
  return m?Number(m[1])*12+Number(m[2]):NaN;
 };
 if(rows.some((q,i)=>month(q.date)!==month(rows[0].date)+3*i))return null;
 const year=rows[0],prev=rows[3],now=rows[4];
 const margin=q=>kr&&Number.isFinite(q.m)?q.m:
  Number.isFinite(kr?q.o:q.ebit)&&Number.isFinite(q.r)&&q.r>0?100*(kr?q.o:q.ebit)/q.r:null;
 const m=margin(now),prior=margin(prev);
 if(![m,prior,year.r,now.r,...rows.map(q=>q.n)].every(Number.isFinite)||year.r<=0||now.r<=0)return null;
 const growth=100*(now.r-year.r)/year.r,change=m-prior,net=100*now.n/now.r;
 const profits=rows.slice(1).filter(q=>q.n>0).length;
 const label=kr?'영업이익률':'EBIT 마진';
 const checks=[
  ['매출 성장',growth>0,'전년 동기 대비',pct(growth)],
  ['수익성 개선',change>0,label+' · 전 분기 대비',fmt(prior,2)+'% → '+fmt(m,2)+'%'],
  ['순이익 증가',now.n>0&&now.n>year.n,'전년 동기 대비 · '+(kr?'억 원':'백만 달러'),fmt(year.n,0)+' → '+fmt(now.n,0)]
 ];
 // Linear interpolation between the displayed lower and upper bounds.
 const parts=[
  ['매출 성장률 · 전년 대비',growth,0,30,25,'%'],
  [label,m,0,30,25,'%'],
  [label+' 변화 · 전 분기 대비',change,-5,5,10,'%p'],
  ['순이익률',net,0,20,20,'%'],
  ['최근 4분기 흑자 횟수',profits,0,4,20,'회']
 ].map(([name,value,lo,hi,weight,unit])=>({
  name,value,lo,hi,weight,unit,points:Math.round(weight*clip((value-lo)/(hi-lo)))
 }));
 return {score:total(parts.map(x=>x.points)),focus:{count:checks.filter(x=>x[1]).length},
  checks,parts,now,prev,year,label,growth,m,prior,change,net,profits};
}

function autoStart(active){
 if(typeof fetch!=='function'||location.protocol==='file:')return;
 for(const t of active){
  if(db[t]||autoData.has(t))continue;
  autoData.set(t,{loading:true});
  autoQueue.push(t);
 }
 autoDrain();
}
function autoDrain(){
 while(autoQueue.length&&autoInFlight<3){
  const t=autoQueue.shift();
  autoInFlight++;
  autoLoad(t).finally(()=>{autoInFlight--;autoDrain();});
 }
}
async function autoLoad(t){
 const prev=autoData.get(t)||{};
 autoData.set(t,{...prev,loading:true});
 try{
  const r=await fetch('/api/company?market='+(kr?'kr':'us')+'&ticker='+encodeURIComponent(t),{cache:'no-store',signal:AbortSignal.timeout(29000)});
  if(!r.ok)throw Error(r.status===404?'unknown':'retry');
  const d=await r.json();
  if(t!==d.t||!Array.isArray(d.bars)||!Array.isArray(d.quarters))throw Error();
  if(!d.quarters.length&&prev.quarters?.length){d.quarters=prev.quarters;d.stale=true;}
  if(d.bars.length>=102){
   // A slower company response must not roll back already synchronized bars.
   const end=d.bars.at(-1).t;
   d.heatBars=d.bars.concat((market[t]||[]).filter(x=>x.t>end));
   d.bars=d.heatBars.slice(-340);
   liveHistory.set(t,d.bars);
   heatCache.delete(t);
   const a=series(d.bars),x=a.at(-1);
   market[t]=d.bars;technical[t]=a;
   const entry=priceState(a);
   d.b={ts:x.ts,price:x.c,entry,tone:x.ts>=60?'green':x.ts<40?'red':'gray',dipVol:entry.label==='상승 중 눌림'?dipVolume(d.bars):null};
  }else if(prev.b){d.b=prev.b;d.stale=true;}
  const isFund=d.securityType==='etf'||d.securityType==='etn';
  d.error=d.quarters.length?'':isFund?'ETF/ETN':'재무 미제공';
  d.assessment=assessResults(d);
  autoData.set(t,d);
  logos[t]='https://ssl.pstatic.net/imgstock/fn/real/logo/stock/Stock'+d.id+'.svg';
 }catch(e){
  autoData.set(t,{...prev,loading:false,stale:true,error:e.message==='unknown'?'종목 확인 필요':'조회 실패'});
 }
 const preview=$('autoPreview');
 if(preview&&!isListed(t)&&$('ticker')?.value.trim().toUpperCase()===t)preview.innerHTML=autoFinancial(t,true);
 if(state.extra.includes(t)){
  // Reuse quotes if they arrived first, without cancelling an in-flight history sync.
  const quote=latestQuotes.get(t);
  if(quote&&market[t]?.length){
   rrUpdateQuotes([t],latestQuotes);
   const live=quotePosition(t,quote);
   if(live)currentPositions.set(t,live);
   else currentPositions.delete(t);
  }
  render(chosen!==t);
 }
}
function autoRetry(t){if(!autoData.get(t)?.loading)autoLoad(t);}

// ==================== OVERHEAT / PULLBACK STATS ====================
const heatCache=new Map(),heatHistory=new Map();
async function extendHeatHistory(t){
 if(!kr||typeof sfHeatSeed==='undefined'||sfHeatSeed.kr.rows[t]||heatHistory.has(t)||typeof fetch!=='function')return;
 heatHistory.set(t,[]);
 try{
  const response=await fetch('/api/company?market=kr&ticker='+encodeURIComponent(t),{signal:AbortSignal.timeout(29000)});
  if(!response.ok)return;
  const data=await response.json();
  if(data.t!==t||!Array.isArray(data.bars))return;
  const prior=data.bars.filter(b=>b.t<market[t][0].t);
  if(!prior.length||!prior.every((b,i)=>(!i||b.t>prior[i-1].t)&&b.h>=b.c&&b.c>=b.l&&b.l>0))return;
  heatHistory.set(t,prior);
  heatCache.delete(t);
  if(chosen===t&&$('heatReadout'))$('heatReadout').innerHTML=heatContent(t);
 }catch{}
}
function heatPoint(bar,label,i){
 const hot=label==='과열';
 return {t:bar.t,c:bar.c,i,upper:hot&&bar.c>=bar.hi,goal:label==='상승 중 눌림'||label==='눌림 주의',broken:bar.c<bar.m60};
}
function heatSeries(t,bars){
 const saved=heatCache.get(t);
 if(saved?.bars===bars)return saved.points;
 const seed=typeof sfHeatSeed==='undefined'?null:sfHeatSeed[kr?'kr':'us'];
 const rows=seed?.rows[t],history=rows?rows.map(([i,c,h,l,v])=>({t:seed.dates[i],c,h,l,v,i})):(heatHistory.get(t)||autoData.get(t)?.heatBars||[]).map((b,i)=>({...b,i}));
 const all=history.filter(b=>b.t<bars[0].t);
 let next=(all.at(-1)?.i??-1)+1;
 for(const b of bars)all.push({...b,i:next++});
 const z=series(all),offset=all.length-z.length,points=[];
 for(let j=24;j<z.length;j++){
  points.push(heatPoint(z[j],priceState(z.slice(j-24,j+1)).label,all[offset+j].i));
 }
 heatCache.set(t,{bars,points});
 return points;
}
function heatStats(points){
 const now=points.at(-1);
 if(!now)return null;
 const start=String(+now.t.slice(0,4)-5)+now.t.slice(4);
 let prev=null,active=null,lastSignal=null,days=0,fall=0,count=0;
 for(const x of points){
  const trigger=x.upper&&!prev?.upper;
  prev=x;
  if(x.t<=start)continue;
  if(active&&x.i-active.first.i>60)active=null;
  if(!active&&trigger){active={first:x,peak:x};lastSignal=active;}
  else if(lastSignal){
   if(x.c>=lastSignal.peak.c)lastSignal.peak=x;
   if(active&&(x.goal||x.broken)){
    if(x.goal&&now.i-active.first.i>=60){days+=x.i-active.peak.i;fall+=100*(x.c/active.peak.c-1);count++;}
    active=null;
   }
  }
 }
 const first=lastSignal?.first,peak=lastSignal?.peak;
 return {now,first,peak,elapsed:first?now.i-first.i:null,change:peak?100*(now.c/peak.c-1):null,
  count,duration:count?days/count:null,fall:count?fall/count:null,short:points[0].t>start};
}
function heatContent(t){
 const bars=liveHistory.get(t)||market[t],live=currentPositions.get(t);
 if(!bars?.length)return '';
 const data=heatSeries(t,bars),points=data.slice(),provisional=live?.basis==='장중';
 if(live&&(!points.length||live.bar.t>=points.at(-1).t)){
  if(points.at(-1)?.t===live.bar.t)points.pop();
  points.push(heatPoint(live.bar,live.entry.label,(points.at(-1)?.i??0)+1));
 }
 const current=heatStats(points);
 if(!current)return '<div class="card-sub">과열 이력 계산용 일봉 부족</div>';
 const stats=provisional?heatStats(data):current;
 const {first,peak,elapsed,change}=current,n=stats?.count||0;
 const range=stats?.short?'가용 기간':'최근 5년';
 const cell=(l,v,s)=>'<div class="heat-cell"><span>'+l+'</span><b>'+v+'</b><small>'+s+'</small></div>';
 return '<div class="heat-grid">'+
  cell('과열 후 경과'+(provisional?' (장중 잠정)':''),first?elapsed+'일':'—',first?first.t.slice(5)+' 발생':'신호 없음')+
  cell('고점 대비',peak?fmt(change,2)+'%':'—',peak?rrPrice(peak.c):'—')+
  cell('평균 조정',n?fmt(stats.duration)+'일':'—',range+' '+n+'건')+
  cell('평균 낙폭',n?fmt(stats.fall,2)+'%':'—',n?'첫 눌림까지':'완료 사례 없음')+'</div>';
}

// ==================== LIVE QUOTES & DAILY BARS SYNC ====================
const currentPositions=new Map(),liveHistory=new Map(),latestQuotes=new Map();
let quoteKey='',quoteTimer,quoteController,historyCheck=0,barsCheck=0,sessionDate='',lastQuoteTime='';
let refreshMs=(()=>{try{const raw=localStorage.getItem(refreshKey);if(raw===null||raw==='')return 60000;const v=Number(raw);return [0,30000,60000].includes(v)?v:60000;}catch{return 60000;}})();

function syncRefreshUI(){
 for(const id of ['refreshSeg','refreshSegMenu']){
  const seg=$(id);
  if(!seg||!seg.children)continue;
  for(const b of seg.children){
   const on=Number(b.dataset.ms)===refreshMs;
   b.className=on?'on':'';
   b.setAttribute('aria-pressed',String(on));
  }
 }
}
function setRefreshMs(v){
 refreshMs=Number(v)||0;
 try{localStorage.setItem(refreshKey,String(refreshMs));}catch{}
 syncRefreshUI();
 clearTimeout(quoteTimer);
 if(refreshMs>0&&quoteKey&&!document.hidden)quoteTimer=setTimeout(()=>refreshQuotes(false),refreshMs);
}
function formatKST(d){
 try{return d.toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'})+' KST';}
 catch{return d.toTimeString().slice(0,8);}
}
function overSessionLabel(om){
 const s=om?.session||'';
 if(s==='PRE_MARKET')return '프리';
 if(s==='AFTER_MARKET')return '애프터';
 if(s==='OVERNIGHT')return '야간';
 if(s==='REGULAR_MARKET'&&kr)return 'NXT';
 return '시간외';
}

function applyFreshBars(t,incoming){
 if(!market[t]?.length||!Array.isArray(incoming)||!incoming.length)return false;
 const byDate=new Map(market[t].map(b=>[b.t,b]));
 let changed=false;
 for(const b of incoming){
  if(!b?.t||!Number.isFinite(b.c)||b.c<=0)continue;
  if(b.t>market[t].at(-1).t){byDate.set(b.t,b);changed=true;}
 }
 if(!changed)return false;
 const merged=[...byDate.values()].sort((a,b)=>a.t.localeCompare(b.t));
 market[t]=merged;
 liveHistory.set(t,merged.slice());
 const list=technical[t]=series(merged);
 if(list.length){
  const r=list.at(-1),prior=(list.at(-6)||list[0]).ts,ts=r.ts;
  const target=db[t]?db[t].rows.at(-1):autoData.get(t)?.b;
  if(target){
   const entry=priceState(list);
   const values=[r.bb,r.ichi,r.moving,r.lo,r.hi,r.pb*100,r.ten,r.base,r.a,r.b,r.m20,r.m60,prior];
   Object.assign(target,{
    ts,values,price:r.c,move:ts-prior,
    direction:ts>=80?'강한 상승':ts>=60?'상승':ts>=40?'혼조':ts>=20?'하락':'강한 하락',
    tone:ts>=60?'green':ts<40?'red':'gray',
    entry,dipVol:entry.label==='상승 중 눌림'?dipVolume(merged):null
   });
  }
  heatCache.delete(t);
 }
 return true;
}

function updateAsof(){
 const el=$('asof');
 if(!el)return;
 const date=technical[chosen]?.at(-1)?.t;
 const q=latestQuotes.get(chosen);
 const behind=q?.status==='CLOSE'&&q.at.slice(0,10)>date;
 el.textContent=date?'선택 종목 '+date.replaceAll('-','.')+' 종가'+(behind?' · 일봉 지연':''):
  !chosen?'종목 선택 대기':autoData.get(chosen)?.loading?'일봉 조회 중…':'일봉 미제공';
}

async function syncLiveHistory(rows,controller,force=false){
 const date=Array.from(rows.values()).find(q=>q.status==='OPEN'||q.status==='CLOSE')?.at.slice(0,10);
 const changed=sessionDate&&date&&date!==sessionDate;
 if(date)sessionDate=date;
 let anyBarChanged=false;
 if(date&&(force||changed||!historyCheck||Date.now()-historyCheck>=300000)){
  try{
   const result=await sfFetch('/api/snapshot?market='+sfMarket,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6500)])});
   if(!controller.signal.aborted&&result.code===200){
    const updated=new Map();
    for(const r of result.data.snapshots){
     if(r.kind!=='bar'||!market[r.ticker]||r.date<=market[r.ticker].at(-1).t)continue;
     if(!updated.has(r.ticker))updated.set(r.ticker,[]);
     updated.get(r.ticker).push(r.data);
    }
    for(const [t,bars] of updated)if(applyFreshBars(t,bars))anyBarChanged=true;
    historyCheck=Date.now();
   }
  }catch{}
 }
 const symbols=quoteKey?quoteKey.split(','):[];
 const needBars=symbols.filter(t=>{
  const bars=market[t];
  if(!bars?.length)return false;
  const q=rows.get(t),qDate=q?.at?.slice(0,10);
  return (qDate&&qDate>bars.at(-1).t)||force;
 });
 if(needBars.length&&(force||changed||!barsCheck||Date.now()-barsCheck>=300000)){
  const earliest=needBars.map(t=>market[t].at(-1).t).sort()[0];
  for(let i=0;i<needBars.length;i+=20){
   try{
    const part=needBars.slice(i,i+20);
    const resp=await fetch('/api/bars?market='+sfMarket+'&symbols='+encodeURIComponent(part.join(','))+'&since='+encodeURIComponent(earliest),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]),cache:'no-store'});
    if(controller.signal.aborted)return anyBarChanged;
    if(resp.ok){
     const payload=await resp.json();
     for(const [t,bars] of Object.entries(payload.bars||{}))if(applyFreshBars(t,bars))anyBarChanged=true;
    }
   }catch{}
  }
  barsCheck=Date.now();
 }

 return anyBarChanged;
}

function quotePosition(t,q,bars=market[t]){
 if(!bars?.length||!q||!['OPEN','CLOSE'].includes(q.status))return null;
 const date=q.at.slice(0,10),end=bars.at(-1).t;
 if(date<end||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 if(q.status==='CLOSE'&&date===market[t].at(-1).t&&market[t].at(-1).c===q.price)return null;
 if(![q.high,q.low,q.price,q.volume].every(n=>Number.isFinite(n)&&n>0)||q.low>q.price||q.high<q.price)return null;
 const history=date===end?bars.slice(0,-1):bars;
 if(history.length<100||Date.parse(date)-Date.parse(history.at(-1).t)>14*86400000)return null;
 const today={t:date,c:q.price,h:q.high,l:q.low,v:q.volume};
 const list=series([...history,today]);
 const ts=list.at(-1).ts;
 return {ts,tone:ts>=60?'green':ts<40?'red':'gray',entry:priceState(list),basis:q.status==='OPEN'?'장중':'마감',at:q.at.slice(5,16).replace('T',' '),bar:list.at(-1)};
}

function showQuotes(active){
 const key=archive?'':active.join(',');
 if(key===quoteKey)return;
 quoteKey=key;currentPositions.clear();rrQuotes.clear();latestQuotes.clear();
 if(key)refreshQuotes(false);
}

async function refreshQuotes(manual=false){
 clearTimeout(quoteTimer);
 quoteController?.abort();
 if(!quoteKey||document.hidden)return;
 const started=Date.now();
 const btn=$('quoteRefreshBtn');
 if(btn)btn.disabled=true;
 const controller=quoteController=new AbortController();
 const symbols=quoteKey.split(',');
 const rows=new Map();
 for(let i=0;i<symbols.length;i+=20){
  try{
   const response=await fetch('/api/quotes?market='+(kr?'kr':'us')+'&symbols='+encodeURIComponent(symbols.slice(i,i+20).join(',')),{signal:controller.signal,cache:'no-store'});
   if(response.ok)for(const q of (await response.json()).rows)rows.set(q.t,q);
  }catch{}
  if(controller.signal.aborted){if(btn)btn.disabled=false;return;}
 }
 const barsUpdated=await syncLiveHistory(rows,controller,manual);
 if(controller.signal.aborted){if(btn)btn.disabled=false;return;}
 if(rows.size){
  latestQuotes.clear();
  for(const [t,q] of rows)latestQuotes.set(t,q);
  lastQuoteTime=formatKST(new Date());
 }
 currentPositions.clear();
 rrUpdateQuotes(symbols,latestQuotes);
 for(const [t,q] of latestQuotes){
  const auto=autoData.get(t),session=q.at.slice(0,10);
  if(auto&&!auto.loading&&auto.seen&&auto.seen!==session+q.status)autoRetry(t);
  if(auto)auto.seen=session+q.status;
  const live=quotePosition(t,q,liveHistory.get(t));
  if(live)currentPositions.set(t,live);
 }
 updateLiveHeader();
 if(btn)btn.disabled=false;
 if(refreshMs>0)quoteTimer=setTimeout(()=>refreshQuotes(false),Math.max(1000,refreshMs-(Date.now()-started)));
 render(!barsUpdated);
}

function updateLiveHeader(){
 const vals=Array.from(latestQuotes.values());
 const anyOpen=vals.some(q=>q.status==='OPEN');
 const anyPre=vals.some(q=>q.status==='PREOPEN');
 const pill=$('liveStatusPill'),txt=$('liveStatusText'),clock=$('clockStamp');
 if(pill)pill.className='status-pill'+(anyOpen?' is-open':'');
 if(txt)txt.textContent=anyOpen?'장중 실시간':anyPre?'정규장 전':vals.length?'정규장 마감':'연결 대기';
 if(clock&&lastQuoteTime)clock.textContent=lastQuoteTime;
}

// ==================== WATCH & SIGNALS ====================
const trendScore=t=>currentPositions.get(t)?.ts??last(t)?.ts;
const watchCriteria={score:70,trend:60,positions:['상승 중 눌림','눌림 후 반등']};
function isBuyWatch(t){
 const base=last(t),position=currentPositions.get(t)||base;
 return !archive&&!autoData.get(t)?.stale&&fundamentals(t)?.score>=watchCriteria.score&&position?.ts>=watchCriteria.trend&&watchCriteria.positions.includes(position.entry?.label);
}

// ==================== RISK/REWARD & POSITION SIZING ====================
const rrPlans=new Map(),rrQuotes=new Map();
let rrSizing=(()=>{try{const x=JSON.parse(localStorage.getItem(rrSizingKey)||'null');if(x&&Number.isFinite(Number(x.budget)))return {budget:String(x.budget),riskPct:String(x.riskPct??'2')};}catch{}return {budget:kr?'10000000':'10000',riskPct:'2'};})();
const rrNumber=x=>Number.isFinite(x)&&x>0&&x<1e10;
const rrDigits=kr?0:2;
const rrPrice=x=>kr?fmt(x,0)+'원':'$'+fmt(x,2);
const rrInput=x=>rrNumber(x)?x.toFixed(rrDigits):'';
function rrFloor(x){
 const tick=!kr?0.01:x>=500000?1000:x>=200000?500:x>=50000?100:x>=20000?50:x>=5000?10:x>=2000?5:1;
 return Number((Math.floor(x/tick+1e-8)*tick).toFixed(rrDigits));
}
function rrReadStore(){try{return JSON.parse(localStorage.getItem(rrStoreKey)||'{}')||{};}catch{return {};}}
function rrSavePlan(t,p){
 try{
  const all=rrReadStore();
  all[t]={autoEntry:p.autoEntry,entry:p.entry,basis:p.basis,custom:p.custom,mode:p.mode,manual:p.manual};
  localStorage.setItem(rrStoreKey,JSON.stringify(all));
 }catch{}
}
function rrClearSaved(t){try{const all=rrReadStore();delete all[t];localStorage.setItem(rrStoreKey,JSON.stringify(all));}catch{}}

function rrPeak(t,bars,annual,end=bars.at(-1).t){
 const cut=new Date(Date.parse(end)-363*86400000).toISOString().slice(0,10);
 const candidates=annual?bars.filter(b=>b.t>=cut):bars.slice(-60);
 if(!annual&&candidates.length<60)return null;
 let best=candidates.reduce((b,q)=>rrNumber(q.h)&&(!b||q.h>=b.h)?q:b,null);
 if(!annual||bars[0].t<=cut)return best;
 if(!rrChecked.has(t)||end<'2026-12-15'||bars[0].t>(kr?'2026-05-22':'2026-05-28'))return null;
 for(const [date,h,until=date] of rrEarly[t]||[]){
  if(until<cut||date>end||best&&h<=best.h)continue;
  if(date<cut||until>end)return null;
  best={t:date,h,until};
 }
 if(t==='006400'&&cut>'2026-05-08'&&cut<'2026-05-22'&&best?.h<717000)return null;
 return best;
}
function rrATR(bars,period=22){
 if(bars.length<period)return null;
 let atr=0;
 for(let i=0;i<bars.length;i++){
  const {h,l}=bars[i],prev=i?bars[i-1].c:null;
  if(!rrNumber(h)||!rrNumber(l)||h<l||(i&&!rrNumber(prev)))return null;
  const tr=i?Math.max(h,prev)-Math.min(l,prev):h-l;
  atr=i<period?atr+tr/period:((period-1)*atr+tr)/period;
 }
 return rrNumber(atr)?atr:null;
}
function rrTargetData(t,a,r){
 const prior=rrPeak(t,a.slice(0,-1),true,r.t);
 return {close:r.c,sixty:rrPeak(t,a,false),year:rrPeak(t,a,true),atr:rrATR(a),scaleATR:rrATR(a,14),breakout:!!prior&&r.c>prior.h,targetDate:r.t};
}
function rrLiveData(t,q){
 const bars=liveHistory.get(t)||market[t],date=q.at.slice(0,10),end=bars.at(-1).t;
 if(date<end)return null;
 const past=date===end?bars.slice(0,-1):bars;
 if(past.length<59||Date.parse(date)-Date.parse(past.at(-1).t)>14*86400000)return null;
 const ma=avg([...past.slice(-59).map(x=>x.c),q.price]);
 const low=rrNumber(q.low)&&q.low<=q.price?Math.min(...past.slice(-9).map(x=>x.l),q.low):null;
 const stops={low:rrInput(low),ma:rrInput(ma)};
 if(!rrNumber(q.high)||q.high<q.price||!low)return {stops};
 const today={t:date,c:q.price,h:q.high,l:q.low};
 return {stops,targets:rrTargetData(t,[...past,today],today)};
}
function rrSyncStops(t,p){
 const stops=rrQuotes.get(t)?.stops;
 p.low=stops?.low||rrInput(Math.min(...market[t].slice(-10).map(x=>x.l)));
 p.ma=stops?.ma||rrInput(technical[t].at(-1).m60);
}
function rrSyncTargets(t,p){
 const q=rrQuotes.get(t),saved=liveHistory.get(t)||market[t];
 const data=q?.targets||rrTargetData(t,saved,saved===market[t]?technical[t].at(-1):saved.at(-1));
 Object.assign(p,data);
 p.targetStatus=q?.targets?(q.stale?'마지막 조회':q.open?'장중':'마감'):'일봉';
 if(!p.basis)p.basis=p.breakout&&p.atr?'atr':'sixty';
 p.target=rrTargetPrice(p,p.basis);
}
function rrUpdateQuotes(symbols,rows){
 for(const t of symbols){
  if(!market[t]?.length)continue;
  const q=rows.get(t),previous=rrQuotes.get(t);
  const valid=q&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(q.at)&&rrNumber(q.price)&&['OPEN','CLOSE'].includes(q.status)&&Number.isFinite(Date.parse(q.at))&&q.at.slice(0,10)>=market[t].at(-1).t;
  if(valid)rrQuotes.set(t,{...rrLiveData(t,q),price:q.price,at:q.at.slice(5,16).replace('T',' '),open:q.status==='OPEN'});
  else if(q?.status==='PREOPEN')rrQuotes.delete(t);
  else if(previous)rrQuotes.set(t,{...previous,stale:true});
  const p=rrPlans.get(t);
  if(p){rrSyncStops(t,p);rrSyncTargets(t,p);}
  if(p?.autoEntry)p.entry=rrAutoPrice(t);
 }
}
const rrAutoPrice=t=>rrInput(rrQuotes.get(t)?.price??technical[t].at(-1).c);
const rrTargets={sixty:'60일 고점',year:'52주 고점',atr:'ATR×3',custom:'직접 입력'};
const rrOptions={low:'10일 저가',ma:'60일선',percent:'−10%',manual:'직접 입력'};
function rrTargetPrice(p,kind){
 if(kind==='custom')return p.custom??'';
 if(kind==='atr')return p.atr?rrInput(p.close+3*p.atr):'';
 return rrInput(p[kind]?.h);
}
function rrStop(p){
 if(p.mode==='percent'){const stop=Number(p.entry)*.9;return rrNumber(stop)?String(Number(stop.toFixed(rrDigits+1))):'';}
 return p[p.mode];
}
function rrDefaults(t){
 const plan={autoEntry:true,entry:rrAutoPrice(t),custom:null,mode:'low',manual:''};
 rrSyncStops(t,plan);rrSyncTargets(t,plan);
 return plan;
}
function getPlan(t){
 let p=rrPlans.get(t);
 if(!p){
  p=rrDefaults(t);
  const saved=rrReadStore()[t];
  if(saved&&typeof saved==='object'){
   if(typeof saved.autoEntry==='boolean')p.autoEntry=saved.autoEntry;
   if(!p.autoEntry&&typeof saved.entry==='string')p.entry=saved.entry;
   if(saved.basis&&Object.hasOwn(rrTargets,saved.basis))p.basis=saved.basis;
   if(saved.custom!=null)p.custom=String(saved.custom);
   if(saved.mode&&Object.hasOwn(rrOptions,saved.mode))p.mode=saved.mode;
   if(typeof saved.manual==='string')p.manual=saved.manual;
  }
  rrPlans.set(t,p);
 }
 if(p.autoEntry)p.entry=rrAutoPrice(t);
 rrSyncStops(t,p);rrSyncTargets(t,p);
 return p;
}
function rrCalc(p){
 if(p.basis==='atr'&&!p.target)return {error:'ATR 계산용 일봉이 부족합니다. 다른 목표가 기준을 선택하세요.'};
 if((p.basis==='year'||p.basis==='sixty')&&!p.target)return {error:'고가 자료가 부족합니다. ATR 또는 직접 입력을 선택하세요.'};
 const e=Number(p.entry),s=Number(rrStop(p)),t=Number(p.target);
 if(![e,s,t].every(rrNumber))return {error:'진입가·목표가·손절가에 0보다 큰 숫자를 입력하세요.'};
 if(t<=e)return {error:'목표가가 진입가 이하입니다. ATR×3 또는 직접 입력으로 조정해 보세요.'};
 if(s===e&&p.mode==='low')return {error:'진입가가 10일 저가와 같아 손절폭이 0입니다.'};
 if(s>=e)return {error:'손절가는 진입가보다 낮아야 합니다.'};
 const profit=t-e,loss=e-s,ratio=profit/loss;
 const ceiling=rrFloor(p.mode==='percent'?t/1.2:(t+2*s)/3);
 const grade=ratio>=3-1e-10?'상승 여력 충분':ratio>=2-1e-10?'매수 검토':ratio>=1.5-1e-10?'추가 눌림 대기':'손익비 부족';
 const tone=ratio>=3-1e-10?'green':ratio>=2-1e-10?'check':ratio>=1.5-1e-10?'warm':'red';
 return {ratio,up:100*profit/e,down:100*loss/e,ceiling:ceiling>(p.mode==='percent'?0:s)?ceiling:null,grade,tone};
}

// ==================== PERSONAL MEMO STORE ====================
const memoTagList=['1차 매수 대기','분할 매수','분할 익절','추세 보유','실적 관망','손절 엄수'];
function readMemos(){try{return JSON.parse(localStorage.getItem(memoStoreKey)||'{}')||{};}catch{return {};}}
function getMemo(t){return readMemos()[t]||{text:'',tags:[],updated:''};}
function saveMemo(t,patch){
 const all=readMemos();
 const cur=all[t]||{text:'',tags:[],updated:''};
 const next={...cur,...patch,updated:formatKST(new Date())};
 if(!next.text.trim()&&!next.tags.length)delete all[t];
 else all[t]=next;
 try{localStorage.setItem(memoStoreKey,JSON.stringify(all));}catch{}
 const stamp=$('memoSaved');
 if(stamp)stamp.textContent=all[t]?'저장됨 · '+next.updated:'메모 비어 있음';
 renderRailOnly();
}
function onMemoInput(val){if(chosen)saveMemo(chosen,{text:val});}
function toggleMemoTag(tag){
 if(!chosen)return;
 const cur=getMemo(chosen);
 const tags=cur.tags.includes(tag)?cur.tags.filter(x=>x!==tag):[...cur.tags,tag];
 saveMemo(chosen,{tags});
 const wrap=$('memoTags');
 if(wrap)wrap.innerHTML=memoTagButtons(chosen);
}
function memoTagButtons(t){
 const cur=getMemo(t);
 return memoTagList.map(tag=>'<button type="button" class="memo-tag-btn'+(cur.tags.includes(tag)?' on':'')+'" onclick="toggleMemoTag(\''+tag+'\')">'+tag+'</button>').join('');
}

// ==================== SPARKLINE & INTERACTIVE CHART ====================
function sparklineSVG(t){
 const bars=market[t];
 if(!bars||bars.length<5)return '';
 const pts=bars.slice(-30).map(b=>b.c);
 const q=latestQuotes.get(t);
 if(q?.status==='OPEN'&&rrNumber(q.price))pts.push(q.price);
 const hi=Math.max(...pts),lo=Math.min(...pts),w=44,h=20;
 const poly=pts.map((v,i)=>((w-4)*i/(pts.length-1)+2).toFixed(1)+','+(h-3-(v-lo)/(hi-lo||1)*(h-6)).toFixed(1)).join(' ');
 const color=pts.at(-1)>=pts[0]?'var(--up)':'var(--down)';
 return '<svg width="44" height="20" viewBox="0 0 44 20" aria-hidden="true"><polyline fill="none" stroke="'+color+'" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="'+poly+'"/></svg>';
}

let activeChartState=null;
function getChartRows(t){
 const base=technical[t]||[];
 const live=currentPositions.get(t);
 let rows=base.slice();
 if(live?.bar&&(!rows.length||live.bar.t>=rows.at(-1).t)){
  if(rows.at(-1)?.t===live.bar.t)rows[rows.length-1]=live.bar;
  else rows.push(live.bar);
 }
 return chartSpan>0?rows.slice(-chartSpan):rows;
}

function renderInteractiveChart(t){
 const rows=getChartRows(t);
 if(!rows.length)return '<div class="card-sub">차트용 일봉 데이터가 부족합니다.</div>';
 const spec=[
  [['m20','#2563eb','20일선'],['m60','#d97706','60일선']],
  [['hi','#60a5fa','상단'],['m20','#2563eb','중심선'],['lo','#60a5fa','하단']],
  [['ten','#2563eb','전환선'],['base','#e11d48','기준선'],['a','#059669','선행 A'],['b','#64748b','선행 B']]
 ][chartView];
 const lines=[['c','var(--text)','종가'],...spec];
 const p=rrPlans.get(t)||getPlan(t);
 const planEntry=Number(p.entry),planTarget=Number(p.target),planStop=Number(rrStop(p));
 const overlayPrices=showPlanLines?[planEntry,planTarget,planStop].filter(rrNumber):[];

 const w=760,h=310,left=10,right=kr?114:92,top=16,priceBottom=232,volTop=246,volBottom=282;
 const rawPrices=[...rows.flatMap(r=>lines.map(([k])=>r[k]).filter(Number.isFinite)),...overlayPrices];
 const rawHi=Math.max(...rawPrices),rawLo=Math.min(...rawPrices),pad=(rawHi-rawLo||rawHi*0.05)*0.07;
 const hi=rawHi+pad,lo=Math.max(0,rawLo-pad);
 const lastIdx=Math.max(1,rows.length-1),plotEnd=w-right;
 const x=i=>left+(plotEnd-left)*i/lastIdx;
 const y=v=>top+(hi-v)*(priceBottom-top)/(hi-lo||1);
 const maxVol=Math.max(...rows.map(r=>r.v||0),1);
 const dec=kr?0:2;
 const pts=k=>rows.map((r,i)=>x(i).toFixed(1)+','+y(r[k]).toFixed(1));

 activeChartState={t,rows,w,left,plotEnd,priceBottom,top,hi,lo,dec,lastIdx};

 // Precompute collision-free plan badges on right price axis
 const planBadges=[];
 if(showPlanLines){
  for(const [val,color,tag] of [[planTarget,'#059669','목표'],[planEntry,'#2563eb','진입'],[planStop,'#dc2626','손절']]){
   if(!rrNumber(val))continue;
   const yy=y(val);
   if(yy<top-6||yy>priceBottom+6)continue;
   planBadges.push({val,color,tag,lineY:yy,labelY:Math.max(top+9,Math.min(priceBottom-9,yy))});
  }
  planBadges.sort((a,b)=>a.labelY-b.labelY);
  for(let i=1;i<planBadges.length;i++){
   if(planBadges[i].labelY-planBadges[i-1].labelY<20)planBadges[i].labelY=planBadges[i-1].labelY+20;
  }
  for(let i=planBadges.length-1;i>=0;i--){
   if(planBadges[i].labelY>priceBottom-8){
    planBadges[i].labelY=priceBottom-8;
    if(i>0&&planBadges[i].labelY-planBadges[i-1].labelY<20)planBadges[i-1].labelY=planBadges[i].labelY-20;
   }
  }
 }

 let svg='<svg id="mainChartSvg" class="chart-svg" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(krTitle(t))+' 기술적 차트" onmousemove="onChartMove(event)" onmouseleave="onChartLeave()" ontouchmove="onChartMove(event)" ontouchend="onChartLeave()">';
 // Horizontal price grid (hide tick text when an active plan pill occupies that vertical slot)
 for(let j=0;j<=4;j++){
  const v=lo+(hi-lo)*j/4,yy=y(v);
  svg+='<line x1="'+left+'" y1="'+yy.toFixed(1)+'" x2="'+plotEnd+'" y2="'+yy.toFixed(1)+'" stroke="var(--border)" stroke-width="1"/>';
  const blocked=planBadges.some(b=>Math.abs(b.labelY-yy)<15);
  if(!blocked)svg+='<text x="'+(w-4)+'" y="'+(yy+4).toFixed(1)+'" fill="var(--text-muted)" text-anchor="end" font-size="11" font-family="var(--font-mono)">'+fmt(v,dec)+'</text>';
 }
 // Date ticks
 const ticks=rows.length>=5?[0,Math.round(lastIdx*.25),Math.round(lastIdx*.5),Math.round(lastIdx*.75),lastIdx]:rows.map((_,i)=>i);
 for(const i of [...new Set(ticks)]){
  svg+='<text x="'+x(i).toFixed(1)+'" y="302" text-anchor="'+(i===0?'start':i===lastIdx?'end':'middle')+'" fill="var(--text-muted)" font-size="11.5" font-family="var(--font-mono)">'+rows[i].t.slice(2).replaceAll('-','.')+'</text>';
 }
 // Volume histogram
 const barW=Math.max(2,Math.min(9,(plotEnd-left)/rows.length*0.62));
 for(let i=0;i<rows.length;i++){
  const vh=Math.max(1.5,((rows[i].v||0)/maxVol)*(volBottom-volTop));
  const upBar=!i||rows[i].c>=rows[i-1].c;
  svg+='<rect x="'+(x(i)-barW/2).toFixed(1)+'" y="'+(volBottom-vh).toFixed(1)+'" width="'+barW.toFixed(1)+'" height="'+vh.toFixed(1)+'" rx="1.2" fill="'+(upBar?'var(--up)':'var(--down)')+'" opacity="0.28"/>';
 }
 // Bollinger fill or Ichimoku cloud
 if(chartView===1)svg+='<polygon points="'+pts('hi').concat(pts('lo').reverse()).join(' ')+'" fill="var(--accent)" opacity="0.09"/>';
 if(chartView===2){
  for(let i=1;i<rows.length;i++){
   svg+='<polygon points="'+[pts('a')[i-1],pts('a')[i],pts('b')[i],pts('b')[i-1]].join(' ')+'" fill="'+(rows[i].a>=rows[i].b?'var(--pass)':'var(--up)')+'" opacity="0.18"/>';
  }
 }
 // Trade plan horizontal lines + exact price pills on axis
 for(const b of planBadges){
  svg+='<line x1="'+left+'" y1="'+b.lineY.toFixed(1)+'" x2="'+plotEnd+'" y2="'+b.lineY.toFixed(1)+'" stroke="'+b.color+'" stroke-width="1.35" stroke-dasharray="5 4" opacity="0.9"/>';
  svg+='<rect x="'+(plotEnd+4)+'" y="'+(b.labelY-9).toFixed(1)+'" width="'+(right-6)+'" height="18" rx="4.5" fill="'+b.color+'"/>';
  svg+='<text x="'+(w-6)+'" y="'+(b.labelY+3.6).toFixed(1)+'" fill="#ffffff" text-anchor="end" font-size="10" font-weight="700" font-family="var(--font-mono)">'+b.tag+' '+fmt(b.val,dec)+'</text>';
 }
 // Indicator + Price polylines
 for(const [k,color] of [...lines].reverse()){
  svg+='<polyline points="'+pts(k).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="'+(k==='c'?2.4:1.5)+'" stroke-linejoin="round" stroke-linecap="round"/>';
 }
 const lastRow=rows.at(-1);
 svg+='<circle cx="'+x(rows.length-1).toFixed(1)+'" cy="'+y(lastRow.c).toFixed(1)+'" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/>';
 // Dynamic crosshair elements
 svg+='<line id="chLine" x1="0" y1="'+top+'" x2="0" y2="'+volBottom+'" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>';
 svg+='<circle id="chDot" cx="0" cy="0" r="4.5" fill="var(--text)" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>';
 svg+='</svg>';

 const legend='<div class="chart-legend">'+lines.map(([k,color,n])=>'<span><i class="legend-swatch" style="background:'+color+'"></i>'+n+' <b>'+fmt(lastRow[k],dec)+'</b></span>').join('')+'</div>';
 return '<div id="chartHud" class="chart-hud">'+chartHudHTML(lastRow,dec)+'</div><div class="chart-canvas-wrap">'+svg+'</div>'+legend;
}

function chartHudHTML(r,dec){
 if(!r)return '';
 const volStr=r.v!=null?fmt(r.v,0)+'주':'—';
 return '<span><b>'+r.t+'</b></span>'+
  '<span>종가 <b>'+rrPrice(r.c)+'</b></span>'+
  '<span>고/저 <b>'+fmt(r.h,dec)+' / '+fmt(r.l,dec)+'</b></span>'+
  '<span><i class="hud-dot" style="background:#2563eb"></i>20선 <b>'+fmt(r.m20,dec)+'</b></span>'+
  '<span><i class="hud-dot" style="background:#d97706"></i>60선 <b>'+fmt(r.m60,dec)+'</b></span>'+
  '<span>%B <b>'+fmt(100*r.pb,1)+'%</b></span>'+
  '<span>거래량 <b>'+volStr+'</b></span>';
}

function onChartMove(ev){
 const s=activeChartState;
 const svg=$('mainChartSvg');
 if(!s||!svg)return;
 const rect=svg.getBoundingClientRect();
 const clientX=ev.touches?ev.touches[0].clientX:ev.clientX;
 const relX=(clientX-rect.left)/rect.width*s.w;
 const frac=Math.max(0,Math.min(1,(relX-s.left)/(s.plotEnd-s.left)));
 const idx=Math.round(frac*s.lastIdx);
 const r=s.rows[idx];
 if(!r)return;
 const cx=s.left+(s.plotEnd-s.left)*idx/s.lastIdx;
 const cy=s.top+(s.hi-r.c)*(s.priceBottom-s.top)/(s.hi-s.lo||1);
 const line=$('chLine'),dot=$('chDot'),hud=$('chartHud');
 if(line){line.setAttribute('x1',cx.toFixed(1));line.setAttribute('x2',cx.toFixed(1));line.setAttribute('visibility','visible');}
 if(dot){dot.setAttribute('cx',cx.toFixed(1));dot.setAttribute('cy',cy.toFixed(1));dot.setAttribute('visibility','visible');}
 if(hud)hud.innerHTML=chartHudHTML(r,s.dec);
}
function onChartLeave(){
 const line=$('chLine'),dot=$('chDot'),hud=$('chartHud');
 if(line)line.setAttribute('visibility','hidden');
 if(dot)dot.setAttribute('visibility','hidden');
 if(hud&&activeChartState)hud.innerHTML=chartHudHTML(activeChartState.rows.at(-1),activeChartState.dec);
}
function setChartView(i){chartView=i;refreshChartCard();}
function setChartSpan(n){chartSpan=n;refreshChartCard();}
function togglePlanLines(){showPlanLines=!showPlanLines;refreshChartCard();}
function refreshChartCard(){
 const el=$('chartCardBody');
 if(el&&chosen&&technical[chosen]?.length)el.innerHTML=renderInteractiveChart(chosen);
 const tb=$('planLinesToggle');
 if(tb)tb.className='chart-toggle-btn'+(showPlanLines?' on':'');
 const segV=$('chartViewSeg');
 if(segV)for(const b of segV.children)b.className=Number(b.dataset.v)===chartView?'on':'';
 const segS=$('chartSpanSeg');
 if(segS)for(const b of segS.children)b.className=Number(b.dataset.s)===chartSpan?'on':'';
}

// ==================== QUARTERLY BAR+LINE CHART ====================
function financialChartSVG(t,k){
 if(kr&&k==='fcf'&&last(t).fcf==null)return missingFCF;
 const rows=db[t].rows,vals=rows.map(b=>b[k]);
 const w=620,h=190,top=30,base=150,lo=Math.min(0,...vals),hi=Math.max(0,...vals),span=hi-lo||1;
 const y=v=>base-(v-lo)/span*(base-top),zeroY=y(0);
 const x=i=>66+i*122;
 let svg='<svg class="chart-svg" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(krTitle(t))+' '+fields[k]+' 추이">';
 svg+='<line x1="20" y1="'+zeroY.toFixed(1)+'" x2="'+(w-20)+'" y2="'+zeroY.toFixed(1)+'" stroke="var(--border-strong)" stroke-width="1"/>';
 for(let i=0;i<rows.length;i++){
  const v=vals[i],yy=y(v),bh=Math.max(3,Math.abs(zeroY-yy)),by=v>=0?yy:zeroY;
  const isLast=i===rows.length-1;
  svg+='<rect x="'+(x(i)-24)+'" y="'+by.toFixed(1)+'" width="48" height="'+bh.toFixed(1)+'" rx="7" fill="'+(v<0?'var(--danger)':isLast?'var(--accent)':'var(--accent-border)')+'"/>';
  svg+='<text x="'+x(i)+'" y="'+(v>=0?yy-9:by+bh+14).toFixed(1)+'" text-anchor="middle" fill="var(--text)" font-size="12.5" font-weight="700" font-family="var(--font-mono)">'+fmt(v,Math.abs(v)<1?2:1)+(k==='m'?'%':'')+'</text>';
  svg+='<text x="'+x(i)+'" y="176" text-anchor="middle" fill="var(--text-muted)" font-size="12">'+rows[i].label+'</text>';
 }
 svg+='</svg>';
 return svg;
}

// ==================== LEFT WATCHLIST RAIL ====================
function logoHTML(t,large=false){
 const cls='logo-box logo-'+t+(large?' lg':'');
 if(logos[t])return '<span class="'+cls+'"><img referrerpolicy="no-referrer" onerror="this.parentNode.textContent=this.dataset.code.slice(0,2)" data-code="'+esc(t)+'" src="'+logos[t]+'" alt=""></span>';
 return '<span class="'+cls+'">'+esc(t.slice(0,2))+'</span>';
}

function renderRailOnly(){
 const all=[...new Set([...(kr?listKR:Object.keys(db)),...state.extra])].filter(t=>state.out.includes(t)==archive);
 const q=($('search')?.value||'').trim().toUpperCase();
 if(!archive)autoStart(all);
 showQuotes(all);

 const watchTotal=all.filter(isBuyWatch).length;
 if($('railHeading'))$('railHeading').innerHTML=(archive?'제외 목록':'관심종목')+' <span id="railCount" class="count-chip">'+all.length+'</span>';
 if($('archiveToggle')){
  $('archiveToggle').className='archive-pill'+(archive?' on':'');
  $('archiveToggle').textContent=archive?'← 관심종목':'제외 목록';
 }
 const filterDefs=[
  ['전체',0,''],
  ['매수 관심'+(watchTotal?' '+watchTotal:''),5,'watch-chip'],
  ['눌림·반등',4,''],
  ['추세 60+',2,''],
  ['종합 80+',1,''],
  ['핵심 3/3',3,'']
 ];
 if($('filters')){
  $('filters').innerHTML=filterDefs.map(([label,idx,cls])=>'<button type="button" class="'+(filter===idx?'on ':'')+cls+'" onclick="setFilter('+idx+')">'+label+'</button>').join('');
 }
 shown=all.filter(t=>{
  const hay=(t+(t==='034020'?' 두에빌 ':' ')+(db[t]?.name||autoData.get(t)?.name||state.labels?.[t]||'')).toUpperCase();
  if(!hay.includes(q))return false;
  if(!filter)return true;
  if(filter===1)return fundamentals(t)?.score>=80;
  if(filter===2)return trendScore(t)>=60;
  if(filter===3)return fundamentals(t)?.focus?.count===3;
  if(filter===4)return ['상승 중 눌림','눌림 주의','눌림 후 반등'].includes((currentPositions.get(t)||last(t))?.entry?.label);
  if(filter===5)return isBuyWatch(t);
  return true;
 });
 const sk=sortModes[sortMode].k;
 if(sk){
  const val=t=>sk==='ts'?(trendScore(t)??-1):sk==='chg'?(latestQuotes.get(t)?.change??-9999):(fundamentals(t)?.score??-1);
  shown.sort((a,b)=>val(b)-val(a));
 }
 if($('sortCycleBtn'))$('sortCycleBtn').textContent=sortModes[sortMode].label;
 if(!shown.includes(chosen))chosen=shown[0];
 updateAsof();
 const shownWatch=shown.filter(isBuyWatch).length;
 if($('buyWatchCount'))$('buyWatchCount').textContent=archive?'':'매수 관심 '+shownWatch+'개';

 const listEl=$('list');
 if(!listEl)return;
 if(!shown.length){
  listEl.innerHTML='<div class="rail-empty">조건에 맞는 종목이 없습니다.</div>';
  return;
 }
 listEl.innerHTML=shown.map(t=>{
  const b=last(t),live=currentPositions.get(t),qt=latestQuotes.get(t);
  const watch=isBuyWatch(t),sel=chosen===t;
  const score=fundamentals(t)?.score;
  const priceVal=qt?.status==='PREOPEN'&&b?b.price:qt?qt.price:b?.price;
  const chg=qt&&qt.status!=='PREOPEN'&&qt.change!=null?qt.change:null;
  const chgCls=chg==null?'flat':chg>0?'up':chg<0?'down':'flat';
  const chgTxt=chg==null?(b?market[t]?.at(-1)?.t?.slice(5)||'종가':autoMsg(t)):(chg>0?'+':'')+chg.toFixed(2)+'%';
  const pos=live||b;
  const over=qt?.over&&qt.over.price&&Math.abs(qt.over.price-qt.price)>1e-6?overSessionLabel(qt.over)+' '+rrPrice(qt.over.price):'';
  return '<button type="button" role="option" aria-selected="'+sel+'" class="stock-item'+(sel?' is-selected':'')+(watch?' is-watch':'')+'"'+(watch?' title="매수 관심 종목"':'')+' onclick="selectRow(\''+t+'\')">'+
   '<div class="si-left">'+logoHTML(t)+'<div class="si-meta">'+
    '<div class="si-name-row"><span class="si-name">'+esc(autoHeading(t))+'</span><span class="si-code">'+esc(t)+'</span>'+(watch?'<span class="watch-dot" aria-label="매수 관심" title="매수 관심"></span>':'')+'</div>'+
    '<div class="si-badges">'+(pos?'<span class="pill tone-'+pos.entry.tone+'">'+pos.entry.label+'</span><span class="pill tone-'+pos.tone+'">추세 '+pos.ts+'</span>':'<span class="pill tone-gray">'+autoMsg(t)+'</span>')+(score!=null?'<span class="pill tone-score'+(score<60?' low':'')+'">'+(db[t]?'':autoData.get(t).stale?'이전 ':'실적 ')+score+'점</span>':'')+'</div>'+
   '</div></div>'+
   '<div class="si-spark">'+sparklineSVG(t)+'</div>'+
   '<div class="si-right"><span class="si-price">'+(priceVal!=null?rrPrice(priceVal):'—')+'</span><span class="si-chg '+chgCls+'">'+chgTxt+'</span>'+(over?'<span class="si-over">'+over+'</span>':'')+'</div>'+
  '</button>';
 }).join('');
}

// ==================== RIGHT STAGE SECTIONS ====================
function readinessHTML(t,b){
 const live=currentPositions.get(t),pos=live||b;
 const p=b?getPlan(t):null,rr=p?rrCalc(p):null;
 const rating=fundamentals(t),d=autoData.get(t);
 const missing=d?.loading?'조회 중…':['etf','etn'].includes(d?.securityType)?'평가 제외':d?.error||'자료 부족';
 const fVal=rating?.score!=null?'<span class="pill pill-md tone-score'+(rating.score<60?' low':'')+'">'+rating.score+' / 100</span><small style="color:var(--text-muted)">핵심 '+rating.focus.count+'/3</small>':'<span class="pill pill-md tone-gray">'+esc(missing)+'</span>';
 const tVal=pos?'<span class="pill pill-md tone-'+pos.tone+'">'+pos.ts+'점</span><small style="color:var(--text-muted)">'+(live?live.basis:'종가')+'</small>':'—';
 const pVal=pos?'<span class="pill pill-md tone-'+pos.entry.tone+'">'+pos.entry.label+'</span>':'—';
 const rVal=!rr?'—':rr.error?'<span class="pill pill-md tone-warm">조정 필요</span>':'<span class="pill pill-md tone-'+rr.tone+'">'+fmt(rr.ratio,2)+'배</span><small style="color:var(--text-muted)">'+rr.grade+'</small>';
 return '<div id="readinessStrip" class="readiness-grid">'+
  '<div class="readiness-cell"><span class="readiness-label">펀더멘털'+(db[t]?'':d?.stale?' · 이전 자료':' · 실적 기반')+'</span><div class="readiness-val">'+fVal+'</div></div>'+
  '<div class="readiness-cell"><span class="readiness-label">추세 강도</span><div class="readiness-val">'+tVal+'</div></div>'+
  '<div class="readiness-cell"><span class="readiness-label">주가 위치</span><div class="readiness-val">'+pVal+'</div></div>'+
  '<div class="readiness-cell"><span class="readiness-label">예상 손익비</span><div class="readiness-val">'+rVal+'</div></div>'+
 '</div>';
}

function heroCardHTML(t,b){
 const qt=latestQuotes.get(t);
 const priceVal=qt?.status==='PREOPEN'&&b?b.price:qt?qt.price:b?.price;
 const chg=qt&&qt.status!=='PREOPEN'&&qt.change!=null?qt.change:null;
 const chgCls=chg==null?'flat':chg>0?'up':chg<0?'down':'flat';
 const chgTxt=chg==null?'':(chg>0?'+':'')+chg.toFixed(2)+'%';
 const over=qt?.over&&qt.over.price&&Math.abs(qt.over.price-qt.price)>1e-6?'<span class="over-chip">'+overSessionLabel(qt.over)+' '+rrPrice(qt.over.price)+(qt.over.change!=null?' '+(qt.over.change>0?'+':'')+qt.over.change.toFixed(2)+'%':'')+'</span>':'';
 const sector=business[t]?.sector||(autoData.get(t)?.securityType==='etf'?'ETF':'');
 const when=qt?qt.at.slice(0,16).replace('T',' '):(market[t]?.at(-1)?.t?market[t].at(-1).t+' 종가':'');
 const naverLink=kr?'https://finance.naver.com/item/main.naver?code='+t:autoSource(t);
 return '<section class="card card-pad">'+
  '<div class="hero-top">'+
   '<div class="hero-id">'+logoHTML(t,true)+'<div class="hero-name-block">'+
    '<div class="hero-name-line"><h2>'+esc(autoHeading(t))+'</h2><span class="hero-ticker">'+esc(t)+'</span>'+(sector?'<span class="pill tone-gray">'+esc(sector)+'</span>':'')+(isBuyWatch(t)?'<span class="pill tone-green">매수 관심</span>':'')+'</div>'+
    '<div class="hero-links"><a href="'+naverLink+'" target="_blank" rel="noopener">네이버 증권 ↗</a>'+(db[t]&&last(t)?.url?'<a href="'+last(t).url+'" target="_blank" rel="noopener">'+(kr?'DART 공시 ↗':'SEC 공시 ↗')+'</a>':'')+'<button type="button" class="btn-ghost" style="padding:2px 7px;font-size:.76rem" onclick="toggle(\''+t+'\')">'+(archive?'관심종목 복원':'목록에서 제외')+'</button></div>'+
   '</div></div>'+
   '<div id="heroPriceBox" class="hero-price-box">'+
    '<div class="hero-price-main"><span class="hero-price">'+(priceVal!=null?rrPrice(priceVal):'—')+'</span><span class="hero-chg '+chgCls+'">'+chgTxt+'</span></div>'+
    '<div class="hero-subprice">'+over+'<span>'+when+'</span></div>'+
   '</div>'+
  '</div>'+
  readinessHTML(t,b)+
 '</section>';
}

function rrVisualHTML(p){
 const r=rrCalc(p);
 if(r.error)return '<div class="alert-banner">'+r.error+'</div>';
 const near=[1.5,2,3].find(v=>r.ratio<v-1e-10&&Number(r.ratio.toFixed(2))===v);
 const display=near?fmt(near,2)+'배 미만':fmt(r.ratio,2)+' : 1';
 const totalPct=r.up+r.down||1;
 const lossW=Math.max(10,Math.min(85,r.down/totalPct*100));
 const over=r.down>10.000001&&p.mode!=='percent';
 return '<div class="rr-visual-bar">'+
  '<div class="rr-visual-top">'+
   '<div class="rr-ratio-display"><span class="rr-ratio-num">'+display+'</span><span class="pill pill-md tone-'+r.tone+'">'+r.grade+'</span></div>'+
   '<div class="rr-ceiling-note">손익비 2배 진입 상한 <b>'+(r.ceiling?rrPrice(r.ceiling):'호가 없음')+'</b></div>'+
  '</div>'+
  '<div class="rr-track"><div class="rr-track-loss" style="width:'+lossW.toFixed(1)+'%"></div><div class="rr-track-gain" style="width:'+(100-lossW).toFixed(1)+'%"></div></div>'+
  '<div class="rr-track-labels"><span class="down" style="color:var(--danger)">손절 −'+fmt(r.down,2)+'%</span><span style="color:var(--pass)">상승 여력 +'+fmt(r.up,2)+'%</span></div>'+
  (over?'<div class="alert-banner" style="margin-top:8px">손절폭이 10%를 넘습니다. 비중을 줄이거나 눌림을 기다리세요.</div>':'')+
 '</div>';
}

function sizingStatsHTML(p){
 const r=rrCalc(p),budget=Number(rrSizing.budget),riskPct=Number(rrSizing.riskPct);
 const e=Number(p.entry),s=Number(rrStop(p)),t=Number(p.target);
 if(r.error||!rrNumber(budget)||!Number.isFinite(riskPct)||riskPct<0||riskPct>100){
  return '<div style="grid-column:1/-1;font-size:.8rem;color:var(--text-muted)">유효한 진입·목표·손절가와 투자 예산을 입력하면 권장 수량이 계산됩니다.</div>';
 }
 const maxByBudget=Math.floor(budget/e);
 const maxByRisk=riskPct>0?Math.floor((budget*(riskPct/100))/(e-s)):maxByBudget;
 const qty=Math.max(0,Math.min(maxByBudget,maxByRisk));
 const cost=qty*e,weight=budget>0?100*cost/budget:0;
 const expProfit=qty*(t-e),expLoss=qty*(e-s);
 return '<div class="stat-tile"><span>권장 매수 수량</span><b>'+fmt(qty,0)+'주</b></div>'+
  '<div class="stat-tile"><span>필요 매수금 ('+fmt(weight,1)+'%)</span><b>'+rrPrice(cost)+'</b></div>'+
  '<div class="stat-tile"><span>목표 도달 수익</span><b style="color:var(--pass)">+'+rrPrice(expProfit)+'</b></div>'+
  '<div class="stat-tile"><span>손절 시 손실</span><b style="color:var(--danger)">−'+rrPrice(expLoss)+'</b></div>';
}

function scaleGridHTML(p){
 const e=Number(p.entry),atr=p.scaleATR;
 return ['1차 진입','2차 (+1ATR)','3차 (+2ATR)'].map((title,i)=>{
  const ok=rrNumber(e)&&(!i||rrNumber(atr));
  return '<div class="scale-cell"><span>'+title+'</span><b>'+(ok?rrPrice(e+(i?i*atr:0)):'—')+'</b><small>'+(ok&&i?'+'+fmt(i*atr/e*100,1)+'%':'기준')+'</small></div>';
 }).join('');
}

function tradeTabHTML(t,b){
 if(!b||!technical[t]?.length){
  return '<section class="card card-pad"><p style="margin:0;color:var(--text-muted)">추세 및 손익비 계산에는 유효한 일봉 102개 이상이 필요합니다. 잠시 후 다시 조회해 주세요.</p></section>';
 }
 const p=getPlan(t),r=technical[t].at(-1),live=currentPositions.get(t);
 const rel=(x,y)=>x>y?'위':x<y?'아래':'동일',slope=(x,y)=>x>y?'상승':x<y?'하락':'보합';
 const chartCard='<section class="card card-pad">'+
  '<div class="card-head">'+
   '<h2>기술적 차트 <span class="pill tone-'+(live||b).tone+'">'+(live||b).ts+'점</span></h2>'+
   '<div class="chart-controls">'+
    '<div id="chartSpanSeg" class="seg-control">'+[[60,'3M'],[120,'6M'],[240,'1Y'],[0,'전체']].map(([n,lbl])=>'<button type="button" data-s="'+n+'" class="'+(chartSpan===n?'on':'')+'" onclick="setChartSpan('+n+')">'+lbl+'</button>').join('')+'</div>'+
    '<div id="chartViewSeg" class="seg-control">'+['이평선','볼린저','일목'].map((lbl,i)=>'<button type="button" data-v="'+i+'" class="'+(chartView===i?'on':'')+'" onclick="setChartView('+i+')">'+lbl+'</button>').join('')+'</div>'+
    '<button type="button" id="planLinesToggle" class="chart-toggle-btn'+(showPlanLines?' on':'')+'" onclick="togglePlanLines()">목표·손절선</button>'+
   '</div>'+
  '</div>'+
  '<div id="chartCardBody">'+renderInteractiveChart(t)+'</div>'+
 '</section>';

 const targetBtns=Object.entries(rrTargets).map(([k,lbl])=>{
  const pr=rrTargetPrice(p,k);
  return '<button type="button" id="rrBasis-'+k+'" aria-pressed="'+(k===p.basis)+'" onclick="rrSetBasis(\''+k+'\')">'+lbl+'<span id="rrQuote-'+k+'">'+(pr?rrPrice(+pr):k==='custom'?'직접':'—')+'</span></button>';
 }).join('');
 const stopBtns=Object.entries(rrOptions).map(([k,lbl])=>{
  const v=rrStop({...p,mode:k});
  return '<button type="button" id="rrStop-'+k+'" aria-pressed="'+(k===p.mode)+'" onclick="rrChoose(\''+k+'\')">'+lbl+'<span id="rrStopPrice-'+k+'">'+(rrNumber(+v)?rrPrice(+v):k==='manual'?'직접':'—')+'</span></button>';
 }).join('');

 const rrCard='<section class="card card-pad">'+
  '<div class="card-head">'+
   '<h2>매매 플랜 · 손익비 계산기</h2>'+
   '<div style="display:flex;gap:6px;align-items:center">'+
    '<button type="button" id="rrFollow" class="chart-toggle-btn on" onclick="rrFollow()" '+(p.autoEntry?'hidden':'')+'>현재가 연동</button>'+
    '<button type="button" class="btn-ghost" onclick="rrReset()">초기화</button>'+
   '</div>'+
  '</div>'+
  '<div id="rrVisual">'+rrVisualHTML(p)+'</div>'+
  '<div class="preset-group"><div class="preset-label">목표가 기준 <small id="rrTargetMeta">'+(p.targetDate?p.targetDate.replaceAll('-','.')+' '+p.targetStatus:'')+'</small></div><div class="preset-btns">'+targetBtns+'</div><div id="rrBreak" class="breakout-banner"'+(p.breakout?'':' hidden')+'>52주 고점 돌파 · ATR×3 목표가를 함께 확인하세요</div></div>'+
  '<div class="preset-group"><div class="preset-label">손절가 기준</div><div class="preset-btns">'+stopBtns+'</div></div>'+
  '<div class="price-inputs">'+
   '<div class="price-field"><label for="rr-entry">진입가 <span id="rrEntryMode" style="color:var(--accent)">'+(p.autoEntry?'자동':'고정')+'</span></label><input id="rr-entry" type="number" step="any" min="0" value="'+p.entry+'" oninput="rrEdit(\'entry\',this.value)"></div>'+
   '<div class="price-field"><label for="rr-target">목표가</label><input id="rr-target" type="number" step="any" min="0" value="'+p.target+'" oninput="rrEdit(\'target\',this.value)"></div>'+
   '<div class="price-field"><label for="rr-manual">손절가</label><input id="rr-manual" type="number" step="any" min="0" value="'+rrStop(p)+'" oninput="rrEdit(\'manual\',this.value)"></div>'+
  '</div>'+
  '<div class="scale-strip"><div class="preset-label">분할매수 참고가 <small>'+(rrNumber(p.scaleATR)?'ATR(14) '+rrPrice(p.scaleATR):'일봉 부족')+'</small></div><div id="rrScale" class="scale-grid">'+scaleGridHTML(p)+'</div></div>'+
 '</section>';

 const meter=(label,v,m,desc)=>'<div><div class="meter-row-head"><b>'+label+'</b><strong>'+fmt(v,1)+' / '+m+'</strong></div><div class="meter-bar"><div style="width:'+Math.min(100,v/m*100)+'%"></div></div><div class="meter-desc">'+desc+'</div></div>';
 const dipInfo=b.entry.label==='상승 중 눌림'&&b.dipVol?'<div class="pos-line" style="margin-top:10px"><span class="pill tone-green">눌림 거래량 '+b.dipVol.score+'/10</span><div class="pos-line-body"><div class="pos-line-desc">최근 3일 평균 '+fmt(b.dipVol.recent,0)+'주 (직전 20일 '+fmt(b.dipVol.long,0)+'주 · 직전 3일 '+fmt(b.dipVol.short,0)+'주)</div></div></div>':'';
 const diagCard='<section class="card card-pad">'+
  '<div class="card-head"><h2>시그널 진단 & 과열 이력</h2><span class="card-sub">'+r.t.replaceAll('-','.')+' 종가 '+rrPrice(r.c)+'</span></div>'+
  '<div id="posCompare" class="pos-compare">'+posCompareHTML(t,b)+'</div>'+
  '<div class="meter-list">'+
   meter('20·60일 이동평균',r.moving,40,'종가 20일선 '+rel(r.c,r.m20)+' · 60일선 '+rel(r.c,r.m60)+' · '+(r.m20>r.m60?'정배열':'역배열')+' (20선 '+slope(r.m20,r.prev20)+', 60선 '+slope(r.m60,r.prev60)+')')+
   meter('볼린저밴드',r.bb,25,'%B '+fmt(100*r.pb)+'% (5일 평균 '+fmt(100*r.pb5)+'%) · 하단 '+rrPrice(r.lo)+' ~ 상단 '+rrPrice(r.hi))+
   meter('일목균형표',r.ichi,35,'구름 '+r.inside+' ('+rrPrice(r.bottom)+' ~ '+rrPrice(r.top)+') · 전환선 '+rel(r.ten,r.base)+' · 선행 '+(r.futureA>r.futureB?'양운':'음운'))+
  '</div>'+dipInfo+
  '<div id="heatReadout">'+heatContent(t)+'</div>'+
 '</section>';

 return chartCard+rrCard+diagCard;
}

function scoreRingSVG(score){
 const rad=50,circ=2*Math.PI*rad,dash=circ*(score/100);
 const col=score>=80?'var(--pass)':score>=60?'var(--accent)':'var(--warn)';
 return '<svg width="124" height="124" viewBox="0 0 124 124"><circle cx="62" cy="62" r="'+rad+'" fill="none" stroke="var(--surface-muted)" stroke-width="10"/>'+
  '<circle cx="62" cy="62" r="'+rad+'" fill="none" stroke="'+col+'" stroke-width="10" stroke-linecap="round" stroke-dasharray="'+dash.toFixed(1)+' '+circ.toFixed(1)+'" transform="rotate(-90 62 62)"/>'+
  '<text x="62" y="60" text-anchor="middle" fill="var(--text)" font-size="28" font-weight="800" font-family="var(--font-mono)">'+score+'</text>'+
  '<text x="62" y="79" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">/ 100점</text></svg>';
}

function resultsHTML(t){
 const d=autoData.get(t)||{},a=d.assessment;
 const link='<a href="'+esc(autoSource(t))+'" target="_blank" rel="noopener">네이버 증권 기업정보 ↗</a>';
 if(!a){
  const reason=d.loading?'분기 실적을 조회하고 있습니다.':
   ['etf','etn'].includes(d.securityType)?'ETF·ETN은 기업 실적 평가 대상에서 제외됩니다. 차트와 손익비 계산을 이용할 수 있습니다.':
   (d.error?d.error+' · ':'')+'실적 평가에는 연속 5개 분기의 순이익, 전년 동기와 최근 분기 매출, 최근 두 분기의 이익률이 필요합니다. 재무 · KPI에서 자료를 확인하거나 다시 조회하세요.';
  return '<section class="card card-pad"><h2>기업 · 투자포인트 분석</h2><p>'+esc(reason)+'</p>'+link+'</section>';
 }
 const {score,focus,checks,parts,now,prev,year,label,growth,m,change,net,profits}=a;
 const movement=n=>n>0?'증가':'감소';
 const income=now.n===0?'손익분기점입니다.':now.n<0?(year.n>=0?'적자로 전환했습니다.':'전년 동기에 이어 적자입니다.'):
  year.n<=0?'흑자로 전환했습니다.':now.n===year.n?'전년 동기와 같습니다.':
  '전년 동기보다 '+fmt(Math.abs(100*(now.n/year.n-1)))+'% '+movement(now.n-year.n)+'했습니다.';
 const risk=now.n<=0?'다음 분기에 흑자로 전환하는지 확인하세요.':
  change<0?'비용 증가 여부와 이익률 회복을 확인하세요.':growth<=0?'이익률을 유지하면서 매출이 회복되는지 확인하세요.':
  '다음 분기에도 매출 성장과 현재 이익률이 함께 유지되는지 확인하세요.';
 const valuation=Number.isFinite(now.pbr)&&Number.isFinite(prev.pbr)?
  '<p>분기 PBR은 '+fmt(prev.pbr,2)+'배에서 '+fmt(now.pbr,2)+'배로 변했습니다. 실적 점수에는 주가 수준이 반영되지 않습니다.</p>':'';
 return `<section class="card card-pad">
  <div class="card-head"><h2>실적 기반 스코어카드</h2><span class="pill pill-md tone-score">핵심 ${focus.count} / 3 충족</span></div>
  <div class="score-hero">
   <div class="score-ring-wrap">${scoreRingSVG(score)}<small>${esc(now.date)} 실적${d.stale?' · 이전 자료':''}</small></div>
   <div class="meter-list">${parts.map(p=>`<div>
    <div class="meter-row-head"><b>${p.name}</b><strong>${p.points} / ${p.weight}</strong></div>
    <div class="meter-bar"><div style="width:${100*p.points/p.weight}%;background:var(--accent)"></div></div>
   </div>`).join('')}</div>
  </div>
  <div class="conditions-grid">${checks.map(([name,pass,sub,value])=>`<div class="cond-card">
   <div class="cond-head"><b>${name}</b><span class="pill tone-${pass?'green':'gray'}">${pass?'충족':'미충족'}</span></div>
   <div class="cond-sub">${sub}</div><div class="cond-trail">${value}</div>
  </div>`).join('')}</div>
  <details class="score-method"><summary>실적 점수와 핵심 조건 계산법</summary>
   <p>네이버 증권의 최근 5개 분기 실적을 사용합니다. 기존 종목의 정성 평가, 전망치와 컨센서스는 포함하지 않습니다. 순이익 증가는 흑자이면서 전년 동기보다 증가한 경우에 충족합니다.</p>
   <p>각 항목은 하한 이하 0점, 상한 이상 만점이며 중간값은 비례 계산해 반올림합니다.</p>
   ${parts.map(p=>`<div>${p.name} · ${fmt(p.value,p.unit==='회'?0:2)}${p.unit} (범위 ${p.lo}~${p.hi}${p.unit})</div>`).join('')}
  </details>
 </section>
 <section class="card card-pad">
  <div class="card-head"><h2>${esc(autoHeading(t))} · 투자포인트</h2>${link}</div>
  <div class="thesis-callout">
   <h3>${growth>0?'매출 성장':growth<0?'매출 감소':'매출 보합'} · ${label} ${change>0?'개선':change<0?'하락':'유지'}</h3>
   <p>${esc(now.date)} 매출은 ${fmt(now.r,kr?0:2)}${kr?'억 원':'백만 달러'}입니다(전년 동기 대비 ${pct(growth)}). ${label}은 ${fmt(m,2)}%입니다(직전 분기 대비 ${change>0?'+':''}${fmt(change,2)}%p).</p>
   <p>순이익은 ${income} 순이익률은 ${fmt(net,2)}%이며 최근 4개 분기 중 ${profits}개 분기가 흑자입니다.</p>
   ${valuation}
  </div>
  <div class="thesis-next"><b>다음 실적에서 볼 점</b>${risk}</div>
 </section>`;
}

function analysisTabHTML(t,b){
 if(!db[t])return resultsHTML(t);
 const f=b.focus,e=estimates[t],rev=f.rev,p=db[t].rows.at(-2);
 const flow=k=>db[t].rows.slice(-3).map(x=>fmt(x[k],Math.abs(x[k])<.1?2:1)+'%').join(' → ');
 const [points,pe,,,biz,val,event]=ratings[t];
 const [title,opinion,next]=companyViews[t];
 const forecastText=kr?((t==='034020'||t==='003490'||e.refs)?localViews[t].forecast:'2027년 예상 EPS는 '+fmt(e.est[2],0)+'원으로 1개월 전 대비 '+pct(rev.d30)+', 3개월 전 대비 '+pct(rev.d60)+'입니다. '+(localViews[t].forecast||'')):'FY2027 예상 EPS $'+fmt(e.est[2],2)+' (30일 전 대비 '+pct(rev.d30)+', 60일 전 대비 '+pct(rev.d60)+').';
 const notes=[forecastText,biz,info[t][2],(pe==null?'선행 PER 미확인. ':'선행 PER '+fmt(pe,2)+'배. ')+val,event];

 const scoreCard='<section class="card card-pad">'+
  '<div class="card-head"><h2>종합 스코어카드 & 핵심 3조건</h2><span class="pill pill-md tone-score">핵심 '+f.count+' / 3 충족</span></div>'+
  '<div class="score-hero">'+
   '<div class="score-ring-wrap">'+scoreRingSVG(b.score)+'<small>'+((kr&&localViews[t]?.analysisDate)||'2026.12.15')+' 평가 기준</small></div>'+
   '<div class="meter-list">'+keys.map((name,i)=>{
    const part=b.parts[i],ratio=part/max[i],col=ratio>=.85?'var(--pass)':ratio<.7?'var(--warn)':'var(--accent)';
    return '<div><div class="meter-row-head"><b>'+name+'</b><strong>'+part+' / '+max[i]+'</strong></div><div class="meter-bar"><div style="width:'+100*ratio+'%;background:'+col+'"></div></div></div>';
   }).join('')+'</div>'+
  '</div>'+
  '<div class="conditions-grid">'+
   '<div class="cond-card"><div class="cond-head"><b>성장 가속</b><span class="pill tone-'+(f.accel?'green':b.y<p.y?'red':'gray')+'">'+(f.accel?'가속':b.y<p.y?'둔화':b.y<=0?'역성장':'유지')+'</span></div><div class="cond-sub">매출 YoY · 최근 3분기</div><div class="cond-trail">'+flow('y')+'</div></div>'+
   '<div class="cond-card"><div class="cond-head"><b>수익성 개선</b><span class="pill tone-'+(f.improve?'green':b.m<p.m?'red':'gray')+'">'+(f.improve?'개선':b.m<p.m?'하락':'유지')+'</span></div><div class="cond-sub">영업이익률 · 최근 3분기</div><div class="cond-trail">'+flow('m')+'</div></div>'+
   '<div class="cond-card"><div class="cond-head"><b>컨센서스 상향</b><span class="pill tone-'+(rev.pass?'green':rev.name==='하향'?'red':'gray')+'">'+rev.name+'</span></div><div class="cond-sub">'+(kr?'2027 EPS · 3M→1M→현재':'FY27 EPS · 60D→30D→현재')+'</div><div class="cond-trail">'+e.est.map(v=>v==null?'—':kr?fmt(v,0)+'원':'$'+fmt(v,2)).join(' → ')+'</div></div>'+
  '</div>'+
  '<div class="outlook-strip"><div>향후 12M 예상 EPS 성장 <b>'+(typeof f.expected==='string'?f.expected:pct(f.expected))+'</b></div><div>'+(kr?'1개월':'30일')+' 전망 변화 <b>'+pct(rev.d30)+'</b></div><div>'+(kr?'3개월':'60일')+' 전망 변화 <b>'+pct(rev.d60)+'</b></div></div>'+
 '</section>';

 let outlookHTML='';
 if(kr&&localViews[t]?.outlook&&(localViews[t].outlookLabel||e.valueAsOf==='2026-12-21')){
  const v=localViews[t],[[a,b1],[c,d]]=v.outlook,unit=t==='000660'?'조 원':'억 원',money=n=>fmt(n/(unit==='조 원'?10000:1),unit==='조 원'?1:0),m=100*(d/c-b1/a);
  outlookHTML='<div style="margin-top:16px"><div class="card-head" style="margin-bottom:8px"><h2>연간 실적 전망</h2><span class="card-sub">'+(v.outlookLabel||'FnGuide · '+e.valueAsOf)+' · '+unit+'</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>연결 기준</th><th>2026 예상</th><th>2027 예상</th><th>증감</th></tr></thead><tbody><tr><td>매출</td><td>'+money(a)+'</td><td class="latest">'+money(c)+'</td><td>'+pct(100*(c/a-1))+'</td></tr><tr><td>영업이익</td><td>'+money(b1)+'</td><td class="latest">'+money(d)+'</td><td>'+pct(100*(d/b1-1))+'</td></tr><tr><td>영업이익률</td><td>'+fmt(100*b1/a)+'%</td><td class="latest">'+fmt(100*d/c)+'%</td><td>'+(m>0?'+':'')+fmt(m)+'%p</td></tr></tbody></table></div></div>';
 }

 const thesisCard='<section class="card card-pad">'+
  '<div class="card-head"><h2>핵심 투자 의견 & 체크포인트</h2><span class="card-sub">'+(pe!=null?'선행 PER '+fmt(pe,2)+'배':'선행 PER 미확인')+'</span></div>'+
  '<div class="thesis-callout"><h3>'+title+'</h3><p>'+opinion+'</p><div class="thesis-next"><b>다음 실적 체크포인트</b>'+next+'</div></div>'+
  '<div class="evidence-grid">'+keys.map((k,i)=>'<div class="evidence-item"><div class="evidence-item-head"><b>'+k+'</b><span class="pill tone-score">'+points[i]+' / '+max[i]+'</span></div><p>'+notes[i]+'</p></div>').join('')+'</div>'+
  outlookHTML+
 '</section>';

 return scoreCard+thesisCard;
}

function autoFinancial(t,preview=false){
 const d=autoData.get(t)||{},q=d.quarters||[],isFund=d.securityType==='etf'||d.securityType==='etn';
 const when=d.loading?'조회 중…':d.stale&&q.length?'재조회 실패 · 이전 자료':d.error;
 const head='<div class="card-head"><h2>'+esc(autoHeading(t))+' · '+(isFund?'ETF 정보':'분기 실적')+'</h2><button type="button" class="btn-ghost" onclick="autoRetry(\''+t+'\')">다시 조회</button></div>';
 if(!q.length)return head+'<p style="color:var(--text-secondary);margin:0">'+(isFund?'ETF/ETN은 실시간 시세·인터랙티브 차트·손익비 계산을 지원합니다.':(when||'재무 자료 없음'))+'</p>'+(preview?'<p style="margin:8px 0 0;font-weight:700">'+(d.b?'추세 '+d.b.ts+'점 · '+d.b.entry.label+' · 손익비 계산 가능':'일봉 확인 중')+'</p>':'');
 const labels=kr?{r:'매출',o:'영업이익',m:'영업이익률 (%)',n:'순이익',eps:'EPS (원)',roe:'ROE (%)',debt:'부채비율 (%)',per:'PER (배)',pbr:'PBR (배)'}:{r:'매출',ebit:'EBIT',ebitda:'EBITDA',n:'순이익',roa:'ROA (%)',pbr:'PBR (배)'};
 const tr=(key,title)=>'<tr><td>'+title+'</td>'+q.map((x,i)=>'<td'+(i===q.length-1?' class="latest"':'')+'>'+fmt(x[key],kr&&['r','o','n','eps'].includes(key)?0:2)+'</td>').join('')+'</tr>';
 return head+'<div class="table-scroll"><table class="data-table"><thead><tr><th>항목 ('+(kr?'억 원':'$M')+')</th>'+q.map(x=>'<th>'+x.date+'</th>').join('')+'</tr></thead><tbody>'+Object.entries(labels).filter(([k])=>q.some(x=>x[k]!=null)).map(([k,l])=>tr(k,l)).join('')+'</tbody></table></div>'+
  (preview?'<p style="margin:10px 0 0;font-weight:700;color:var(--accent)">'+(d.b?'추세 '+d.b.ts+'점 · '+d.b.entry.label+' · 손익비 계산 가능':'추세 계산용 일봉 부족')+'</p>':'');
}

function buildCompareTable(t,metrics,links){
 const rows=db[t].rows;
 const headers=rows.map((r,i)=>'<th>'+(links?'':r.label)+'<a href="'+(links?links[i]:r.url)+'" target="_blank" rel="noopener">'+(links?r.label:r.date)+'</a></th>').join('');
 const body=metrics.map(([name,type,values])=>{
  const v=values.at(-1),yoy=type==='arpu'?'+22%':difference(v,values[0],type),qoq=(type==='arpu'?'≈':'')+difference(v,values[3],type);
  const extra=!links&&['영업현금흐름','공시 희석 EPS (원)',fields.roe,fields.sm].includes(name);
  const colorDelta=s=>s.startsWith('+')||s==='흑자전환'?' style="color:var(--pass);font-weight:700"':s.startsWith('-')||s.startsWith('−')||s==='적자전환'?' style="color:var(--danger);font-weight:700"':'';
  return '<tr'+(extra?' class="extra-row"':'')+'><td>'+name+'</td>'+values.map((val,i)=>'<td'+(i===4?' class="latest"':'')+'>'+metricValue(val,type)+'</td>').join('')+'<td'+colorDelta(yoy)+'>'+yoy+'</td><td'+colorDelta(qoq)+'>'+qoq+'</td></tr>';
 }).join('');
 return '<div class="table-scroll"><table class="data-table"><thead><tr><th>항목</th>'+headers+'<th>YoY</th><th>QoQ</th></tr></thead><tbody>'+body+'</tbody></table></div>';
}

function financialTabHTML(t){
 if(!db[t])return '<section class="card card-pad">'+autoFinancial(t)+'</section>';
 const rows=db[t].rows;
 const trendCard='<section id="salesCard" class="card card-pad">'+
  '<div class="card-head"><h2>5분기 실적 추이 · '+fields[metric]+'</h2>'+
   '<div class="seg-control">'+Object.entries({r:'매출',o:'영업이익',m:'이익률',fcf:'FCF'}).map(([k,l])=>'<button type="button" class="'+(metric===k?'on':'')+'" onclick="switchMetric(\''+k+'\')">'+l+'</button>').join('')+'</div>'+
  '</div>'+financialChartSVG(t,metric)+'</section>';

 const metrics=Object.entries(fields).map(([k,name])=>[name,k==='epsYoY'?'epsGrowth':k==='forward'?'multiple':k==='eps'?'eps':['y','gm','m','roe','fm','sm'].includes(k)?'rate':'usd',rows.map(r=>r[k])]);
 metrics.push(['영업현금흐름','usd',rows.map(r=>r.c)]);
 if(kr&&localViews[t]?.outlook)metrics.push(['공시 희석 EPS (원)','eps',rows.map(x=>x.gaapEPS)]);
 const sec=m=>Number(['영업현금흐름','공시 희석 EPS (원)',fields.roe,fields.sm].includes(m[0]));
 metrics.sort((a,b)=>sec(a)-sec(b));

 const peVal=currentPE[t];
 const fStrip='<div class="forward-strip"><span>선행 PER <b>'+(peVal!=null?fmt(peVal,2)+'배':'미확인')+'</b> · 단위 '+(kr?'억 원':'백만 달러')+' · 결산일 클릭 시 공시 원문</span><a href="'+(kr?krSource(t):'https://stockanalysis.com/stocks/'+t.toLowerCase()+'/financials/ratios/?p=quarterly')+'" target="_blank" rel="noopener">밸류에이션 출처 ↗</a></div>';
 const finCard='<section class="card"><div class="card-pad" style="padding-bottom:8px"><div class="card-head" style="margin-bottom:10px"><h2>핵심 재무지표 (5분기)</h2></div>'+fStrip+'</div>'+buildCompareTable(t,metrics,null)+'<button type="button" class="expand-btn" onclick="this.closest(\'section\').classList.toggle(\'show-extra\');this.textContent=this.closest(\'section\').classList.contains(\'show-extra\')?\'− 보조지표 접기\':\'＋ 보조지표 더보기 (영업현금흐름 · ROE 등)\'">＋ 보조지표 더보기 (영업현금흐름 · ROE 등)</button></section>';

 let kpiCard='';
 const k=business[t];
 if(k&&k.period===last(t).date){
  kpiCard='<section class="card"><div class="card-pad" style="padding-bottom:8px"><div class="card-head" style="margin-bottom:4px"><h2>사업 핵심 KPI</h2><span class="card-sub">'+esc(k.sector)+'</span></div><p style="margin:6px 0 0;font-size:.85rem;color:var(--text-secondary)">'+k.read+'</p></div>'+buildCompareTable(t,k.metrics,k.sources)+'</section>';
 }
 return trendCard+finCard+kpiCard;
}

// ==================== DETAIL STAGE RENDER ====================
function updateMobileBar(t,b){
 const qt=latestQuotes.get(t);
 const priceVal=qt?.status==='PREOPEN'&&b?b.price:qt?qt.price:b?.price;
 const chg=qt&&qt.status!=='PREOPEN'&&qt.change!=null?qt.change:null;
 if($('mobileBarTitle'))$('mobileBarTitle').textContent=autoHeading(t)+' ('+t+')';
 if($('mobileBarPrice'))$('mobileBarPrice').innerHTML=(priceVal!=null?rrPrice(priceVal):'')+(chg!=null?' <span class="'+(chg>0?'up':chg<0?'down':'flat')+'">'+(chg>0?'+':'')+chg.toFixed(2)+'%</span>':'');
}

function detail(){
 const t=chosen,D=$('detail');
 if(!D)return;
 if(!t){D.innerHTML='<section class="card card-pad"><p style="margin:0;color:var(--text-muted)">좌측에서 종목을 선택해 분석을 시작하세요.</p></section>';return;}
 const b=last(t);
 if(db[t])extendHeatHistory(t);
 updateMobileBar(t,b);

 const tabs=[['trade','차트 · 매매'],['analysis','기업 · 분석'],['financial','재무 · KPI']];
 const tabBar='<div class="stage-tabs-bar"><div class="stage-tabs" role="tablist">'+
  tabs.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(detailTab===k)+'" class="'+(detailTab===k?'on':'')+'" onclick="setDetailTab(\''+k+'\')">'+lbl+'</button>').join('')+
 '</div></div>';

 const body=detailTab==='trade'?tradeTabHTML(t,b):detailTab==='analysis'?analysisTabHTML(t,b):financialTabHTML(t);
 D.innerHTML=heroCardHTML(t,b)+tabBar+body;
}

function posCompareHTML(t,b){
 const live=currentPositions.get(t);
 if(!b)return '';
 return (live?'<div class="pos-line is-live"><span class="pill tone-check">'+live.basis+'</span><div class="pos-line-body"><div class="pos-line-top"><span class="pill tone-'+live.entry.tone+'">'+live.entry.label+'</span><span class="pill tone-'+live.tone+'">'+live.ts+'점 ('+delta(live.ts-b.ts)+')</span><span class="card-sub">'+live.at+'</span></div><div class="pos-line-desc">'+live.entry.summary+'</div></div></div>':'')+
  '<div class="pos-line"><span class="pill tone-gray">종가</span><div class="pos-line-body"><div class="pos-line-top"><span class="pill tone-'+b.entry.tone+'">'+b.entry.label+'</span><span class="pill tone-'+b.tone+'">'+b.ts+'점</span><span class="card-sub">거래량 20일 평균의 '+fmt(100*b.entry.ratio,0)+'%</span></div><div class="pos-line-desc">'+b.entry.summary+'</div></div></div>';
}

function render(quoteOnly=false){
 const prior=chosen;
 renderRailOnly();
 if(quoteOnly&&chosen===prior&&chosen){
  const b=last(chosen),qt=latestQuotes.get(chosen);
  updateMobileBar(chosen,b);
  if($('readinessStrip'))$('readinessStrip').outerHTML=readinessHTML(chosen,b);
  if($('heroPriceBox')&&b){
   const priceVal=qt?.status==='PREOPEN'?b.price:qt?qt.price:b.price;
   const chg=qt&&qt.status!=='PREOPEN'&&qt.change!=null?qt.change:null;
   const over=qt?.over&&qt.over.price&&Math.abs(qt.over.price-qt.price)>1e-6?'<span class="over-chip">'+overSessionLabel(qt.over)+' '+rrPrice(qt.over.price)+(qt.over.change!=null?' '+(qt.over.change>0?'+':'')+qt.over.change.toFixed(2)+'%':'')+'</span>':'';
   $('heroPriceBox').innerHTML='<div class="hero-price-main"><span class="hero-price">'+rrPrice(priceVal)+'</span><span class="hero-chg '+(chg==null?'flat':chg>0?'up':chg<0?'down':'flat')+'">'+(chg==null?'':(chg>0?'+':'')+chg.toFixed(2)+'%')+'</span></div><div class="hero-subprice">'+over+'<span>'+(qt?qt.at.slice(0,16).replace('T',' '):'')+'</span></div>';
  }
  if(detailTab==='trade'){
   if($('posCompare'))$('posCompare').innerHTML=posCompareHTML(chosen,b);
   if($('heatReadout'))$('heatReadout').innerHTML=heatContent(chosen);
   if(rrPlans.has(chosen))rrRefresh();
  }
 }else detail();
}

// ==================== INTERACTIVE ACTIONS ====================
function setFilter(i){filter=i;render();}
function cycleSort(){sortMode=(sortMode+1)%sortModes.length;render();}
function switchTab(v){archive=v;filter=0;if($('search'))$('search').value='';render();}
function toggle(t){state.out=archive?state.out.filter(x=>x!==t):[...state.out,t];sfSaveWatch();render();}
function setDetailTab(tab){detailTab=tab;detail();}
function switchMetric(k){metric=k;const el=$('salesCard');if(el&&chosen)el.outerHTML='<section id="salesCard" class="card card-pad"><div class="card-head"><h2>5분기 실적 추이 · '+fields[metric]+'</h2><div class="seg-control">'+Object.entries({r:'매출',o:'영업이익',m:'이익률',fcf:'FCF'}).map(([mk,l])=>'<button type="button" class="'+(metric===mk?'on':'')+'" onclick="switchMetric(\''+mk+'\')">'+l+'</button>').join('')+'</div></div>'+financialChartSVG(chosen,metric)+'</section>';else detail();}

let savedListScroll=0;
function selectRow(t){
 chosen=t;
 if(typeof window!=='undefined'&&window.innerWidth<=1080){
  savedListScroll=window.scrollY||0;
  mobileView='detail';
  $('workbench')?.setAttribute('data-mobile-view','detail');
  try{history.pushState({sfDetail:t},'');}catch{}
  window.scrollTo?.({top:0,behavior:'instant'});
 }
 render();
}
function closeMobileDetail(fromPop=false){
 mobileView='list';
 $('workbench')?.setAttribute('data-mobile-view','list');
 if(!fromPop&&history.state?.sfDetail)try{history.back();}catch{}
 setTimeout(()=>window.scrollTo?.({top:savedListScroll,behavior:'instant'}),0);
}

// R/R Interactive Handlers
function rrRefresh(){
 if(!chosen||!rrPlans.has(chosen))return;
 const p=rrPlans.get(chosen);
 if(p.autoEntry&&$('rr-entry')&&$('rr-entry').value!==p.entry)$('rr-entry').value=p.entry;
 if($('rrEntryMode'))$('rrEntryMode').textContent=p.autoEntry?'자동':'고정';
 if($('rrFollow'))$('rrFollow').hidden=p.autoEntry;
 if($('rrTargetMeta'))$('rrTargetMeta').textContent=p.targetDate?p.targetDate.replaceAll('-','.')+' '+p.targetStatus:'';
 for(const k of Object.keys(rrTargets)){
  if($('rrBasis-'+k))$('rrBasis-'+k).setAttribute('aria-pressed',String(p.basis===k));
  const pr=rrTargetPrice(p,k);
  if($('rrQuote-'+k))$('rrQuote-'+k).textContent=pr?rrPrice(+pr):k==='custom'?'직접':'—';
 }
 if(p.basis!=='custom'&&$('rr-target')&&$('rr-target').value!==p.target)$('rr-target').value=p.target;
 if($('rrBreak'))$('rrBreak').hidden=!p.breakout;
 for(const k of Object.keys(rrOptions)){
  if($('rrStop-'+k))$('rrStop-'+k).setAttribute('aria-pressed',String(p.mode===k));
  const v=rrStop({...p,mode:k});
  if($('rrStopPrice-'+k))$('rrStopPrice-'+k).textContent=rrNumber(+v)?rrPrice(+v):k==='manual'?'직접':'—';
 }
 if(p.mode!=='manual'&&$('rr-manual'))$('rr-manual').value=rrStop(p);
 if($('rrVisual'))$('rrVisual').innerHTML=rrVisualHTML(p);
 if($('rrSizingGrid'))$('rrSizingGrid').innerHTML=sizingStatsHTML(p);
 if($('rrScale'))$('rrScale').innerHTML=scaleGridHTML(p);
 if($('readinessStrip'))$('readinessStrip').outerHTML=readinessHTML(chosen,last(chosen));
 if(showPlanLines)refreshChartCard();
}
function rrSetBasis(key){
 const p=getPlan(chosen);
 if(key==='custom'&&p.custom===null)p.custom=p.target;
 p.basis=key;p.target=rrTargetPrice(p,key);
 if($('rr-target'))$('rr-target').value=p.target;
 rrSavePlan(chosen,p);rrRefresh();
 if(key==='custom'){$('rr-target')?.focus();$('rr-target')?.select();}
}
function rrChoose(mode){
 const p=getPlan(chosen);
 if(mode==='manual'&&!p.manual)p.manual=rrStop(p);
 p.mode=mode;
 if(mode==='manual'&&$('rr-manual'))$('rr-manual').value=p.manual;
 rrSavePlan(chosen,p);rrRefresh();
 if(mode==='manual'){$('rr-manual')?.focus();$('rr-manual')?.select();}
}
function rrEdit(key,value){
 const p=getPlan(chosen);
 p[key]=/^(?:\d+\.?\d*|\.\d+)$/.test(value)?value:'';
 if(key==='entry')p.autoEntry=false;
 if(key==='target'){p.custom=p.target;p.basis='custom';}
 if(key==='manual')p.mode='manual';
 rrSavePlan(chosen,p);rrRefresh();
}
function rrFollow(){
 const p=getPlan(chosen);
 p.autoEntry=true;p.entry=rrAutoPrice(chosen);
 rrSavePlan(chosen,p);rrRefresh();
}
function rrReset(){
 rrClearSaved(chosen);
 const p=rrDefaults(chosen);
 rrPlans.set(chosen,p);
 if($('rr-entry'))$('rr-entry').value=p.entry;
 if($('rr-target'))$('rr-target').value=p.target;
 rrRefresh();
}
function rrEditSizing(key,val){
 rrSizing[key]=/^(?:\d+\.?\d*|\.\d+)$/.test(val)?val:'';
 try{localStorage.setItem(rrSizingKey,JSON.stringify(rrSizing));}catch{}
 if($('rrSizingGrid')&&chosen)$('rrSizingGrid').innerHTML=sizingStatsHTML(getPlan(chosen));
}

// ==================== MODALS & POPOVER ====================
function toggleMoreMenu(){
 const m=$('moreMenu'),b=$('moreBtn');
 if(!m)return;
 const open=m.hidden;
 m.hidden=!open;
 if(b)b.setAttribute('aria-expanded',String(open));
}
function closeMoreMenu(){
 const m=$('moreMenu'),b=$('moreBtn');
 if(m)m.hidden=true;
 if(b)b.setAttribute('aria-expanded','false');
}
function pop(title,html){
 if($('modalTitle'))$('modalTitle').textContent=title;
 if($('content'))$('content').innerHTML=html;
 $('modal')?.showModal?.();
}
function openGuideModal(){
 pop('지표 · 계산 가이드',
  '<div class="guide-section"><h3>매수 관심 강조 기준</h3><p>종합점수 70점 이상 + 추세점수 60점 이상 + 주가 위치가 ‘상승 중 눌림’ 또는 ‘눌림 후 반등’인 종목을 좌측 목록에서 에메랄드 강조선으로 표시합니다.</p></div>'+
  '<div class="guide-section"><h3>직접 추가한 주식의 실적 평가</h3><p>최근 5개 분기 실적으로 평가합니다. 핵심 조건은 전년 동기 대비 매출 증가, 직전 분기 대비 영업이익률(미국은 EBIT 마진) 개선, 전년 동기 대비 순이익 증가와 흑자입니다. 기존 분석 종목과 평가 기준이 다르며 두 방식 모두 점수 필터와 매수 관심 표시에 적용됩니다. 세부 배점은 기업 · 분석에서 확인하세요.</p></div>'+
  '<div class="guide-section"><h3>추세점수 (100점)</h3><p>'+rule+'</p></div>'+
  '<div class="guide-section"><h3>주가 위치 7단계</h3>'+Object.entries(positionRules).map(([k,v])=>'<p><b>'+k+'</b> — '+v+'</p>').join('')+'</div>'+
  '<div class="guide-section"><h3>눌림 거래량 점수 (10점)</h3><p>'+volumeRule+'</p></div>'+
  '<div class="guide-section"><h3>손익비 계산기</h3><p>예상 손익비 = (목표가 − 진입가) ÷ (진입가 − 손절가). 3배 이상 상승 여력 충분, 2배 이상 매수 검토, 1.5배 이상 추가 눌림 대기, 1.5배 미만 손익비 부족으로 구분합니다.</p></div>');
}
function isListed(t){
 return !state.out.includes(t)&&(state.extra.includes(t)||(kr?listKR.includes(t):Object.hasOwn(db,t)));
}
function openAddModal(){
 searchVersion++;
 pop((kr?'국내':'미국')+' 관심종목 추가',
  '<p style="margin:0 0 10px;font-size:.86rem;color:var(--text-secondary)">종목명이나 티커로 검색해 추가하세요. 주식과 ETF 모두 실시간 시세·차트·손익비를 자동 연동합니다.</p>'+
  '<input id="stockSearch" style="width:100%" type="search" autocomplete="off" placeholder="'+(kr?'예: 삼성전자, KODEX 200':'예: 엔비디아, NVDA, QQQ')+'" oninput="onStockSearch(this.value)">'+
  '<div id="stockResults" class="search-results"></div>'+
  '<form id="form" class="add-form">'+
   '<label>'+(kr?'종목코드 (6자리)':'티커')+'<input id="ticker" required '+(kr?'minlength="6" maxlength="6" pattern="[0-9A-Za-z]{6}" placeholder="예) 005930"':'pattern="[A-Za-z][A-Za-z0-9.\\-]{0,9}" placeholder="예) NVDA"')+'></label>'+
   '<label>표시명 (선택)<input id="stockName" maxlength="30" placeholder="'+(kr?'예) 삼성전자':'예) 엔비디아')+'"></label>'+
   '<div style="display:flex;gap:8px;margin-top:4px"><button type="button" onclick="previewCompany()" style="flex:1">미리보기</button><button class="btn-primary" style="flex:1.4">관심종목 추가</button></div>'+
  '</form><div id="autoPreview" style="margin-top:12px" aria-live="polite"></div>');
 $('stockSearch')?.focus();
 $('form').onsubmit=ev=>{
  ev.preventDefault();
  const t=$('ticker').value.trim().toUpperCase(),n=$('stockName').value.trim();
  const ok=kr?/^[0-9][A-Z0-9]{5}$/.test(t):/^[A-Z][A-Z0-9.\-]{0,9}$/.test(t);
  if(!ok){$('ticker').setCustomValidity(kr?'숫자로 시작하는 6자리 종목코드를 입력하세요.':'올바른 미국 티커를 입력하세요.');$('ticker').reportValidity();return;}
  if(isListed(t)){
   chosen=t;$('modal').close();switchTab(false);return;
  }
  state.labels??={};
  if(!Object.hasOwn(db,t)&&n)state.labels[t]=n.replace(/[^가-힣ㄱ-ㅎa-zA-Z0-9 &.()_-]/g,'').trim();
  if(!Object.hasOwn(db,t)&&!state.extra.includes(t))state.extra.push(t);
  state.out=state.out.filter(x=>x!==t);
  sfSaveWatch();chosen=t;$('modal').close();switchTab(false);
 };
 $('ticker').oninput=()=>{
  $('ticker').setCustomValidity('');
  $('stockName').value='';
  $('autoPreview').textContent='';
  $('stockSearch').value='';
  searchVersion++;
  clearTimeout(searchTimer);
  $('stockResults').replaceChildren();
 };
}
function onStockSearch(q){
 clearTimeout(searchTimer);
 const version=++searchVersion,box=$('stockResults');
 if(!box)return;
 const term=q.trim();
 box.replaceChildren();
 // Do not let Enter submit the previous match while a new search is pending.
 $('ticker').value='';
 $('ticker').setCustomValidity('');
 $('stockName').value='';
 $('autoPreview').textContent='';
 if(!term)return;
 searchTimer=setTimeout(async()=>{
  try{
   const r=await fetch('/api/search?market='+(kr?'kr':'us')+'&q='+encodeURIComponent(term),{cache:'no-store'});
   if(!r.ok)throw Error();
   const {items}=await r.json();
   if(version!==searchVersion)return;
   if(!items?.length){box.textContent='검색 결과가 없습니다. 아래에 코드를 직접 입력하세요.';return;}
   for(const x of items){
    const button=document.createElement('button');
    button.type='button';
    button.className='search-result-btn';
    button.innerHTML='<span><b>'+esc(x.name)+'</b> <small>'+esc(x.code)+'</small></span><small>'+esc(x.exchange)+'</small>';
    button.onclick=()=>pickSearchResult(x.code,x.name);
    box.append(button);
   }
  }catch{
   if(version===searchVersion)box.textContent='검색에 실패했습니다. 다시 검색하거나 코드를 직접 입력하세요.';
  }
 },200);
}
function pickSearchResult(code,name){
 searchVersion++;
 $('ticker').value=code;
 $('ticker').setCustomValidity('');
 $('stockName').value=name.slice(0,30);
 $('stockResults').replaceChildren();
 previewCompany();
}
function previewCompany(){
 const t=$('ticker').value.trim().toUpperCase();
 if(!(kr?/^[0-9][A-Z0-9]{5}$/:/^[A-Z][A-Z0-9.\-]{0,9}$/).test(t)){$('autoPreview').textContent=kr?'6자리 종목코드를 입력하세요.':'티커를 입력하세요.';return;}
 if(isListed(t)){
  $('autoPreview').textContent=autoHeading(t)+' · 이미 관심종목에 있습니다.';
  return;
 }
 if(db[t]){$('autoPreview').textContent=autoHeading(t)+' · 관심종목으로 복원합니다.';return;}
 $('autoPreview').textContent='실적과 일봉을 조회하고 있습니다…';
 if(autoData.get(t)?.quarters?.length||autoData.get(t)?.b)$('autoPreview').innerHTML=autoFinancial(t,true);
 else autoRetry(t);
}

// ==================== CSV EXPORT ====================
function autoCSV(data,t){
 const d=autoData.get(t),b=d?.b;
 if(!d?.quarters?.length){data.push([t,autoMsg(t)]);return;}
 for(const r of d.quarters){
  const row=Array(data[0].length).fill('');
  row[0]=t;row[1]=r.date;
  for(const k of ['r','o','m',...(kr?['eps','roe']:[])])row[3+Object.keys(fields).indexOf(k)]=r[k]??'';
  if(r===d.quarters.at(-1)&&d.assessment){
   row[data[0].indexOf('현재 종합점수')]=d.assessment.score;
   row[data[0].indexOf('핵심 조건 충족 수')]=d.assessment.focus.count;
   row[data[0].indexOf('판단 근거')]='실적 기반 · 매출 성장 / 수익성 개선 / 순이익 증가';
  }
  if(r===d.quarters.at(-1)&&b){row[data[0].indexOf('추세점수')]=b.ts;row[data[0].indexOf('주가 위치')]=b.entry.label;row[data[0].findIndex(s=>s.startsWith('종가 '))]=b.price;}
  row[data[0].indexOf('SEC 원문')]=autoSource(t);
  data.push(row);
 }
}
function downloadCSV(){
 const data=[['티커','회계분기','종료일',...Object.values(fields),'현재 종합점수',...keys,'최근 선행 PER','추세점수','방향','종가 '+Object.values(market).map(b=>b.at(-1).t).sort().at(-1),...trendNames,'주가 위치','눌림 거래량 점수(10)','최근 3일 평균 거래량(주)','직전 20일 평균 거래량(주)','직전 3일 평균 거래량(주)','20일선 대비(%)','60일선 대비(%)','기업 평가 의견','판단 근거','다음 실적에서 볼 점','SEC 원문','영업현금흐름 ($M)','KPI 1','값 1','KPI 2','값 2','KPI 3','값 3',...(kr?Array.from({length:6},(_,i)=>['KPI '+(i+4),'값 '+(i+4)]).flat():[]),'KPI 출처','핵심 조건 충족 수','성장 가속','수익성 개선','컨센서스','FY2027 EPS 60일 전','FY2027 EPS 30일 전','FY2027 EPS 현재','EPS 30일 변화율 (%)','EPS 60일 변화율 (%)','향후 12개월 예상 EPS 성장률 (%)']];
 for(const t of shown)if(db[t])for(const r of db[t].rows)data.push([t,r.label,r.date,...Object.keys(fields).map(k=>typeof r[k]==='number'?+r[k].toFixed(4):r[k]),r.score??'',...(r.parts||Array(5).fill('')),r.pe??'',r.ts??'',r.direction??'',r.price??'',...(r.values?.map(v=>v.toFixed(2))||Array(trendNames.length).fill('')),r.entry?.label??'',r.dipVol?.score??'',...['recent','long','short'].map(k=>r.dipVol?.[k].toFixed(2)??''),r.entry?.gap.toFixed(2)??'',r.entry?.gap60.toFixed(2)??'',...(r.entry?companyViews[t]:Array(3).fill('')),r.url,r.c,...exportMetrics(t,r),...(r.focus?[r.focus.count,r.focus.accel?'충족':'미충족',r.focus.improve?'충족':'미충족',r.focus.rev.name,...estimates[t].est,...[r.focus.rev.d30,r.focus.rev.d60,r.focus.expected].map(v=>typeof v==='number'?v.toFixed(2):v)]:Array(10).fill(''))]);else autoCSV(data,t);
 if(kr){data[0]=data[0].map(h=>h.replace('티커','종목코드').replace('SEC','DART').replace('($M)','(억 원)').replace('60일 전','3개월 전').replace('30일 전','1개월 전').replace('30일 변화율','1개월 변화율').replace('60일 변화율','3개월 변화율'));data[0].splice(1,0,'종목명');for(const r of data.slice(1)){const t=r[0];r.splice(1,0,krTitle(t));r[0]='\t'+t;}}
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+data.map(x=>x.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));
 a.download=kr?'Stockfolio_KR_KRW.csv':'Stockfolio_USD_millions.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

// ==================== BOOT & EVENTS ====================
function initMarket(){
 const s=kr?'국내':'미국';
 $('switchKR')?.setAttribute('aria-current',kr?'page':'false');
 $('switchUS')?.setAttribute('aria-current',!kr?'page':'false');
 if($('brandLink'))$('brandLink').href='?market='+(kr?'kr':'us');
 if($('foot'))$('foot').textContent=kr?'단위: 억 원 · 주가 원':'단위: $M · 주가 USD';
 if($('search'))$('search').placeholder=kr?'종목명 · 코드 검색 (/)':'티커 · 종목명 검색 (/)';
 document.title='Stockfolio | '+s+'주식';
 syncRefreshUI();
}

if(typeof document!=='undefined'&&document.addEventListener){
 document.addEventListener('visibilitychange',()=>refreshQuotes(false));
 document.addEventListener('click',ev=>{
  const m=$('moreMenu'),b=$('moreBtn');
  if(m&&!m.hidden&&!m.contains(ev.target)&&ev.target!==b&&!b?.contains(ev.target))closeMoreMenu();
 });
 document.addEventListener('keydown',ev=>{
  if(ev.metaKey||ev.ctrlKey||ev.altKey)return;
  const tag=ev.target?.tagName;
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'){
   if(ev.key==='Escape')ev.target.blur();
   return;
  }
  if(ev.key==='/'){ev.preventDefault();$('search')?.focus();}
  else if(ev.key==='r'||ev.key==='R'){refreshQuotes(true);}
  else if(ev.key==='1'){setDetailTab('trade');}
  else if(ev.key==='2'){setDetailTab('analysis');}
  else if(ev.key==='3'){setDetailTab('financial');}
  else if(ev.key==='ArrowDown'&&shown.length){ev.preventDefault();const i=(shown.indexOf(chosen)+1)%shown.length;chosen=shown[i];render();}
  else if(ev.key==='ArrowUp'&&shown.length){ev.preventDefault();const i=(shown.indexOf(chosen)-1+shown.length)%shown.length;chosen=shown[i];render();}
 });
}
if(typeof window!=='undefined'&&window.addEventListener){
 window.addEventListener('popstate',()=>{if(mobileView==='detail')closeMobileDetail(true);});
}

initMarket();
render();
