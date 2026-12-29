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
function series(quotes,includeWarmup=false){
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
 return includeWarmup?result:result.slice(77);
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

// ==================== QUALITATIVE ANALYSIS MANAGER (SEPARATED FROM QUANT) ====================
const seedAnalysisCache=new Map();
const liveFundamentals=new Map();
const fundamentalsInFlight=new Set();
const autoData=new Map(),autoQueue=[];

function normalizeQuarterKey(s){
 if(typeof s!=='string')return '';
 const m=s.trim().replaceAll('.','-').replaceAll('/','-').match(/^(\d{4})-(\d{2})/);
 return m?m[1]+'-'+m[2]:'';
}
function normalizeIsoDate(s){
 if(typeof s!=='string')return '';
 const v=s.trim().replaceAll('.','-').replaceAll('/','-');
 if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
 const ym=v.match(/^(\d{4})-(\d{2})$/);
 if(ym)return new Date(Date.UTC(+ym[1],+ym[2],0)).toISOString().slice(0,10);
 return '';
}
function emptyAnalysisObj(){
 return {status:'unanalyzed',analysisDate:'',basisQuarter:'',sector:'',scores:null,summary:'',opinion:'',next:'',risks:'',notes:['','','','',''],kpiSummary:'',kpis:[],sources:[],rev:0};
}
function buildSeedAnalysis(t){
 if(!db[t])return emptyAnalysisObj();
 if(seedAnalysisCache.has(t))return seedAnalysisCache.get(t);
 const rows=db[t].rows,latestRow=rows.at(-1),e=estimates[t],rev=revisions(e.est);
 const [scores,pe,,,biz,val,event,extraRef]=ratings[t];
 const [summary,opinion,next]=companyViews[t];
 const lv=kr?localViews[t]:null;
 const forecastText=kr
  ?((t==='034020'||t==='003490'||e.refs)?(lv?.forecast||''):'2027년 예상 EPS는 '+fmt(e.est[2],0)+'원으로 1개월 전 대비 '+pct(rev.d30)+', 3개월 전 대비 '+pct(rev.d60)+'입니다. '+(lv?.forecast||''))
  :'FY2027 예상 EPS $'+fmt(e.est[2],2)+' (30일 전 대비 '+pct(rev.d30)+', 60일 전 대비 '+pct(rev.d60)+').';
 const notes=[forecastText.trim(),biz||'',info[t]?.[2]||'',(pe==null?'선행 PER 미확인. ':'선행 PER '+fmt(pe,2)+'배. ')+(val||''),event||''];
 const k=business[t];
 const kpis=(k?.metrics||[]).slice(0,12).map(([name,type,vals])=>({name,value:metricValue(vals.at(-1),type),note:''}));
 const seen=new Set(),sources=[];
 const addSrc=(label,url)=>{if(typeof url==='string'&&/^https:\/\//.test(url)&&!seen.has(url)){seen.add(url);sources.push({label,url});}};
 if(latestRow.url)addSrc(kr?'DART 최근 분기 공시':'SEC 최근 분기 공시',latestRow.url);
 if(kr&&lv?.ir)addSrc('IR / 실적발표 자료',lv.ir);
 if(!kr&&releases[t])addSrc('IR 실적발표 원문',releases[t]);
 if(!kr&&extraRef)addSrc('외부 리서치 참고',extraRef);
 if(kr&&Array.isArray(e.refs))for(const ref of e.refs.slice(0,3))addSrc(ref[1]||'참고 자료',ref[0]);
 const out={
  status:'analyzed',
  analysisDate:normalizeIsoDate((kr&&lv?.analysisDate)||'2026-12-15'),
  basisQuarter:normalizeIsoDate(latestRow.date),
  sector:k?.sector||lv?.sector||'',
  scores:scores.slice(),
  summary,opinion,next,
  risks:event||'',
  notes,
  kpiSummary:String(k?.read||'').replace(/<[^>]+>/g,'').trim(),
  kpis,sources,rev:0
 };
 seedAnalysisCache.set(t,out);
 return out;
}
function getAnalysis(t){
 if(typeof sfAnalyses==='object'&&sfAnalyses&&Object.hasOwn(sfAnalyses,t)&&sfAnalyses[t]){
  return {...emptyAnalysisObj(),...sfAnalyses[t]};
 }
 if(db[t])return buildSeedAnalysis(t);
 return emptyAnalysisObj();
}
function getAnalysisScore(t){
 const a=getAnalysis(t);
 if(a.status==='analyzed'&&Array.isArray(a.scores)&&a.scores.length===5&&a.scores.every(Number.isFinite)){
  return Math.round(total(a.scores)*10)/10;
 }
 return null;
}
function getLatestQuarterDate(t){
 const dates=[
  normalizeIsoDate(db[t]?.rows?.at(-1)?.date||''),
  normalizeIsoDate(autoData.get(t)?.quarters?.at(-1)?.date||''),
  normalizeIsoDate(liveFundamentals.get(t)?.latestQuarter||'')
 ].filter(Boolean).sort();
 return dates.at(-1)||'';
}
function needsAnalysisUpdate(t){
 const a=getAnalysis(t);
 if(!a||a.status!=='analyzed'||!a.basisQuarter)return false;
 const latestQ=getLatestQuarterDate(t);
 if(!latestQ)return false;
 return normalizeQuarterKey(latestQ)>normalizeQuarterKey(a.basisQuarter);
}
function applyAnalysisScores(onlyTicker){
 const targets=onlyTicker?[onlyTicker]:[...new Set([...Object.keys(db),...Array.from(autoData.keys())])];
 for(const t of targets){
  const b=last(t);
  if(!b)continue;
  const a=getAnalysis(t);
  if(a.status==='analyzed'&&Array.isArray(a.scores)&&a.scores.length===5&&a.scores.every(Number.isFinite)){
   b.parts=a.scores.slice();
   b.score=Math.round(total(a.scores)*10)/10;
  }else{
   b.parts=null;
   b.score=null;
  }
 }
}
async function fetchFundamentals(t,force=false){
 if(!t||typeof fetch!=='function'||location.protocol==='file:')return null;
 if(!force&&(liveFundamentals.has(t)||fundamentalsInFlight.has(t)))return liveFundamentals.get(t)||null;
 fundamentalsInFlight.add(t);
 try{
  const r=await fetch('/api/fundamentals?market='+(kr?'kr':'us')+'&ticker='+encodeURIComponent(t),{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(r.ok){
   const data=await r.json();
   liveFundamentals.set(t,data);
   renderRailOnly();
   if(chosen===t&&(detailTab==='analysis'||detailTab==='financial'))detail();
   return data;
  }
 }catch{}
 finally{fundamentalsInFlight.delete(t);}
 return null;
}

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
applyAnalysisScores();

// ==================== AUTO COMPANY LOADER & SEARCH ====================
let autoInFlight=0,autoTimer,searchTimer,searchVersion=0;
const autoMsg=t=>{const d=autoData.get(t);return d?.loading?'조회 중…':d?.quarters?.length?'자동 조회':d?.securityType==='etf'||d?.securityType==='etn'?'ETF':d?.error||'대기';};

// Reported results fallback for unanalyzed added stocks; D1 qualitative analysis scores take priority once analyzed.
const fundamentals=t=>{
 if(db[t])return last(t);
 const sc=getAnalysisScore(t),autoA=autoData.get(t)?.assessment;
 if(sc!=null)return {...(autoA||{}),score:sc,focus:autoA?.focus||{count:0}};
 return autoA;
};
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
   weeklyCache.delete(t);
   const a=series(d.bars),x=a.at(-1);
   market[t]=d.bars;technical[t]=a;
   const entry=priceState(a);
   d.b={ts:x.ts,price:x.c,entry,tone:x.ts>=60?'green':x.ts<40?'red':'gray',dipVol:entry.label==='상승 중 눌림'?dipVolume(d.bars):null};
  }else if(prev.b){d.b=prev.b;d.stale=true;}
  const isFund=d.securityType==='etf'||d.securityType==='etn';
  d.error=d.quarters.length?'':isFund?'ETF/ETN':'재무 미제공';
  d.assessment=assessResults(d);
  autoData.set(t,d);
  applyAnalysisScores(t);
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

// ==================== DAILY AND WEEKLY SIGNALS ====================
const weeklyCache=new Map(),weeklyHistory=new Map();
async function extendWeeklyHistory(t){
 if(!kr||typeof sfHeatSeed==='undefined'||sfHeatSeed.kr.rows[t]||weeklyHistory.has(t)||typeof fetch!=='function')return;
 weeklyHistory.set(t,[]);
 try{
  const response=await fetch('/api/company?market=kr&ticker='+encodeURIComponent(t),{signal:AbortSignal.timeout(29000)});
  if(!response.ok)return;
  const data=await response.json();
  if(data.t!==t||!Array.isArray(data.bars))return;
  const prior=data.bars.filter(b=>b.t<market[t][0].t);
  if(!prior.length||!prior.every((b,i)=>(!i||b.t>prior[i-1].t)&&b.h>=b.c&&b.c>=b.l&&b.l>0))return;
  weeklyHistory.set(t,prior);
  weeklyCache.delete(t);
  if(chosen===t)refreshSignal(t);
 }catch{}
}
// Group exchange-local session dates into Monday-based weeks, never using the open week.
const weekNumber=t=>Math.floor((Date.parse(t)/86400000+3)/7);
const marketDay=new Intl.DateTimeFormat('sv-SE',{timeZone:kr?'Asia/Seoul':'America/New_York'});
function completedWeeks(bars,cutoff){
 const weeks=[];
 for(const {t,c,h,l,v} of bars){
  const week=weekNumber(t);
  if(week>=cutoff)break;
  const prior=weeks.at(-1);
  if(week===prior?.week){
   prior.h=Math.max(prior.h,h);prior.l=Math.min(prior.l,l);
   prior.t=t;prior.c=c;prior.v+=v;
  }else weeks.push({week,t,c,h,l,v});
 }
 // A stale midweek snapshot alone cannot confirm that week's last close.
 const end=weeks.at(-1);
 if(end&&end.t===bars.at(-1).t&&new Date(end.t).getUTCDay()!==5)weeks.pop();
 return weeks;
}
function weeklySignal(weeks){
 if(weeks.length<26)return null;
 const r=series(weeks.slice(-78),true).at(-1);
 const m26=avg(weeks.slice(-26).map(x=>x.c));
 const prev=weeks.length>=27?avg(weeks.slice(-27,-1).map(x=>x.c)):null;
 const slope=prev===null?'':m26>prev?'상승':m26<prev?'하락':'보합';
 const gap=100*(r.c/m26-1),side=r.c>m26?'위':r.c<m26?'아래':'동일';
 const ts=r.ichi==null?null:Math.round(compare(r.c,m26,20)+compare(m26,prev,20)+r.bb+r.ichi);
 const hot=gap>0&&r.pb>=1;
 return {...r,m26,slope,side,gap,ts,hot};
}
function weeklyFor(t){
 const bars=liveHistory.get(t)||market[t],cutoff=weekNumber(marketDay.format(new Date()));
 const close=currentPositions.get(t);
 const final=close?.basis==='마감'&&weekNumber(close.bar.t)<cutoff?close.bar:null;
 const saved=weeklyCache.get(t);
 if(saved?.bars===bars&&saved.cutoff===cutoff&&saved.final===final)return saved.signal;
 const seed=typeof sfHeatSeed==='undefined'?null:sfHeatSeed[kr?'kr':'us'];
 const history=seed?.rows[t]?.map(([i,c,h,l,v])=>({t:seed.dates[i],c,h,l,v}))||weeklyHistory.get(t)||autoData.get(t)?.heatBars||[];
 const all=history.filter(b=>b.t<bars[0].t).concat(bars);
 if(final&&final.t>=all.at(-1).t){
  if(final.t===all.at(-1).t)all.pop();
  all.push(final);
 }
 const signal=weeklySignal(completedWeeks(all,cutoff));
 weeklyCache.set(t,{bars,cutoff,final,signal});
 return signal;
}
function combinedSignal(label,w){
 if(!w)return '확정 주봉이 26개 미만이라 일봉만 진단합니다.';
 const up=w.gap>0&&w.slope==='상승',down=w.gap<0&&w.slope==='하락';
 if(w.hot&&label==='과열')return '일봉과 주봉이 모두 과열 구간입니다.';
 if(w.hot)return '직전 주봉은 과열 구간입니다. 현재 일봉은 '+label+' 상태입니다.';
 if(up&&label==='상승 중 눌림')return '주봉은 상승 추세를 유지하고, 일봉은 눌림 구간입니다.';
 if(up&&label==='눌림 후 반등')return '주봉 상승 추세 속에서 일봉이 눌림 후 반등했습니다.';
 if(up&&label==='추세상승')return '일봉과 주봉 모두 상승 추세입니다.';
 if(down&&label==='추세하락')return '일봉과 주봉 모두 하락 추세입니다.';
 if(w.gap<0&&['눌림 후 반등','추세상승','과열'].includes(label))return '일봉은 강세지만 직전 주봉은 아직 26주선 아래입니다.';
 const trend=up?'주봉 상승 추세':down?'주봉 하락 추세':
  w.gap>0?'주봉은 26주선 위':w.gap<0?'주봉은 26주선 아래':'주봉은 26주선과 일치';
 return trend+' · 일봉 '+label;
}
function signalHTML(t){
 const live=currentPositions.get(t),d=live?.bar||technical[t].at(-1),label=(live||last(t)).entry.label,w=weeklyFor(t);
 const row=(key,day,week)=>'<tr><th scope="row">'+key+'</th><td>'+day+'</td><td>'+(week??'—')+'</td></tr>';
 const band=x=>(x.pb>=1?'상단 이상':x.pb<=0?'하단 이하':x.pb>.5?'중심선 위':x.pb<.5?'중심선 아래':'중심선')+'<small>%B '+fmt(100*x.pb)+'%</small>';
 const cloud=x=>x?.inside?'구름 '+x.inside:null;
 const side=m=>d.c>m?'위':d.c<m?'아래':'동일';
 return '<table class="signal-table" aria-label="일봉과 확정 주봉 비교"><thead><tr><th scope="col">분석 항목</th>'+
  '<th scope="col">일봉<small>'+d.t+' '+(live?.basis||'종가')+'</small></th>'+
  '<th scope="col">확정 주봉<small>'+(w?w.t+' 종가':'26주 미만')+'</small></th></tr></thead><tbody>'+
  row('추세점수','<strong>'+d.ts+'점</strong>',w?.ts!=null?'<strong>'+w.ts+'점</strong>':w?'78주 미만':null)+
  row('주가 위치',label,w?(w.hot?'과열':'26주선 '+w.side)+'<small>'+pct(w.gap)+'</small>':null)+
  row('이동평균선','20일선 '+side(d.m20)+'<small>60일선 '+side(d.m60)+'</small>',w?'26주선 '+w.slope+'<small>'+rrPrice(w.m26)+'</small>':null)+
  row('볼린저밴드',band(d),w?band(w):null)+row('일목균형표',cloud(d),cloud(w))+
  '</tbody></table><div class="signal-summary"><strong>종합 진단</strong><span>'+combinedSignal(label,w)+'</span></div>';
}
function refreshSignal(t){
 const el=$('signalReadout');
 if(el&&technical[t]?.length)el.innerHTML=signalHTML(t);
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
  weeklyCache.delete(t);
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
// Preserve the v1 storage keys so existing manual prices survive the change.
function rrSavePlan(t,p){
 try{
  const all=JSON.parse(localStorage.getItem(rrStoreKey)||'{}');
  all[t]={autoEntry:p.autoEntry,entry:p.entry,basis:'custom',custom:p.target,mode:'manual',manual:p.manual};
  localStorage.setItem(rrStoreKey,JSON.stringify(all));
  p.saveFailed=false;
 }catch{p.saveFailed=true;}
}
function rrClearSaved(t){
 try{
  const all=JSON.parse(localStorage.getItem(rrStoreKey)||'{}');
  delete all[t];
  localStorage.setItem(rrStoreKey,JSON.stringify(all));
  return true;
 }catch{return false;}
}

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
const rrMultiples={up:[3,5,7],down:[1.5,2,2.5]};
const rrClean=value=>/^(?:\d+\.?\d*|\.\d+)$/.test(value)?String(value):'';
function rrReference(p,side){
 const entry=Number(p.entry);
 if(!rrNumber(entry)||!rrNumber(p.atr))return '—';
 const delta=(side==='up'?1:-1)*p[side]*p.atr;
 const price=entry+delta;
 return rrNumber(price)?rrPrice(price)+' ('+pct(100*delta/entry)+')':'—';
}
function rrLevels(p){
 const value=n=>rrNumber(+n)?rrPrice(+n):'—';
 return [['60일 고점',p.sixty?.h],['52주 고점',p.year?.h],['10일 저가',p.low],['60일선',p.ma],['진입가 −10%',Number(p.entry)*.9]]
  .map(([label,n])=>'<span>'+label+' <b>'+value(n)+'</b></span>').join('');
}
function rrSaveText(p){
 return p.saveFailed?'저장 실패 · 브라우저 저장 공간을 확인하세요.':'입력값은 이 브라우저에 종목별로 자동 저장됩니다.';
}
function rrReferenceHTML(p,side){
 const title=side==='up'?'목표 참고가':'손절 참고가';
 const buttons=rrMultiples[side].map(n=>
  `<button type="button" id="rr-${side}-${n}" aria-pressed="${p[side]===n}" onclick="rrPreview('${side}',${n})">×${n}</button>`).join('');
 return `<div class="atr-row">
  <div class="atr-heading"><b>${title}</b><output id="rrPrice-${side}">${rrReference(p,side)}</output></div>
  <div class="atr-buttons" role="group" aria-label="${title} ATR 배수">${buttons}</div>
 </div>`;
}
function rrMeta(p){
 return 'ATR(22) '+(rrNumber(p.atr)?rrPrice(p.atr):'자료 부족')+' · '+p.targetDate.replaceAll('-','.')+' '+p.targetStatus;
}
function rrDefaults(t){
 const plan={autoEntry:true,entry:rrAutoPrice(t),target:'',manual:'',up:3,down:2,saveFailed:false};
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
   if(!p.autoEntry)p.entry=rrClean(saved.entry);
   if(saved.basis==='custom')p.target=rrClean(saved.custom);
   if(saved.mode==='manual')p.manual=rrClean(saved.manual);
  }
  rrPlans.set(t,p);
 }
 if(p.autoEntry)p.entry=rrAutoPrice(t);
 rrSyncStops(t,p);rrSyncTargets(t,p);
 return p;
}
function rrCalc(p){
 if(!p.entry||!p.target||!p.manual)return {pending:true,error:'진입가, 목표가, 손절가를 입력하면 손익비가 표시됩니다.'};
 const e=Number(p.entry),s=Number(p.manual),t=Number(p.target);
 if(![e,s,t].every(rrNumber))return {error:'진입가·목표가·손절가에 0보다 큰 숫자를 입력하세요.'};
 if(t<=e)return {error:'목표가는 진입가보다 높아야 합니다.'};
 if(s>=e)return {error:'손절가는 진입가보다 낮아야 합니다.'};
 const profit=t-e,loss=e-s,ratio=profit/loss;
 const ceiling=rrFloor((t+2*s)/3);
 const grade=ratio>=3-1e-10?'상승 여력 충분':ratio>=2-1e-10?'매수 검토':ratio>=1.5-1e-10?'추가 눌림 대기':'손익비 부족';
 const tone=ratio>=3-1e-10?'green':ratio>=2-1e-10?'check':ratio>=1.5-1e-10?'warm':'red';
 return {ratio,up:100*profit/e,down:100*loss/e,ceiling:ceiling>s?ceiling:null,grade,tone};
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
 const planEntry=Number(p.entry),planTarget=Number(p.target),planStop=Number(p.manual);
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
  const b=last(t),live=currentPositions.get(t),qt=latestQuotes.get(t),a=getAnalysis(t);
  const sc=getAnalysisScore(t),stale=needsAnalysisUpdate(t);
  const watch=isBuyWatch(t),sel=chosen===t;
  const score=fundamentals(t)?.score;
  const priceVal=qt?.status==='PREOPEN'&&b?b.price:qt?qt.price:b?.price;
  const chg=qt&&qt.status!=='PREOPEN'&&qt.change!=null?qt.change:null;
  const chgCls=chg==null?'flat':chg>0?'up':chg<0?'down':'flat';
  const chgTxt=chg==null?(b?market[t]?.at(-1)?.t?.slice(5)||'종가':autoMsg(t)):(chg>0?'+':'')+chg.toFixed(2)+'%';
  const pos=live||b;
  const over=qt?.over&&qt.over.price&&Math.abs(qt.over.price-qt.price)>1e-6?overSessionLabel(qt.over)+' '+rrPrice(qt.over.price):'';
  const qualPill=stale?'<span class="pill tone-warm" title="실적 갱신됨 · 분석 검토 필요">갱신필요</span>':sc!=null?'<span class="pill tone-score'+(sc<60?' low':'')+'">'+sc+'점</span>':score!=null?'<span class="pill tone-score'+(score<60?' low':'')+'">'+(autoData.get(t)?.stale?'이전 ':'실적 ')+score+'점</span><span class="pill tone-gray">미분석</span>':'<span class="pill tone-gray">미분석</span>';
  return '<button type="button" role="option" aria-selected="'+sel+'" class="stock-item'+(sel?' is-selected':'')+(watch?' is-watch':'')+'"'+(watch?' title="매수 관심 종목"':'')+' onclick="selectRow(\''+t+'\')">'+
   '<div class="si-left">'+logoHTML(t)+'<div class="si-meta">'+
    '<div class="si-name-row"><span class="si-name">'+esc(autoHeading(t))+'</span><span class="si-code">'+esc(t)+'</span>'+(watch?'<span class="watch-dot" aria-label="매수 관심" title="매수 관심"></span>':'')+'</div>'+
    '<div class="si-badges">'+(pos?'<span class="pill tone-'+pos.entry.tone+'">'+pos.entry.label+'</span><span class="pill tone-'+pos.tone+'">추세 '+pos.ts+'</span>':'<span class="pill tone-gray">'+autoMsg(t)+'</span>')+qualPill+'</div>'+
   '</div></div>'+
   '<div class="si-spark">'+sparklineSVG(t)+'</div>'+
   '<div class="si-right"><span class="si-price">'+(priceVal!=null?rrPrice(priceVal):'—')+'</span><span class="si-chg '+chgCls+'">'+chgTxt+'</span>'+(over?'<span class="si-over">'+over+'</span>':'')+'</div>'+
  '</button>';
 }).join('');
}

// ==================== RIGHT STAGE SECTIONS ====================
function readinessHTML(t,b){
 const live=currentPositions.get(t),pos=live||b,sc=getAnalysisScore(t),stale=needsAnalysisUpdate(t);
 const p=b?getPlan(t):null,rr=p?rrCalc(p):null;
 const rating=fundamentals(t),d=autoData.get(t);
 const fLabel=sc!=null?'정성 · 펀더멘털':rating?.score!=null?(d?.stale?'펀더멘털 · 이전 자료':'펀더멘털 · 실적 기반'):'정성 · 펀더멘털';
 const fVal=sc!=null?'<span class="pill pill-md tone-score'+(sc<60?' low':'')+'">'+sc+' / 100</span>'+(stale?'<small style="color:var(--warn);font-weight:700">갱신 필요</small>':rating?.focus?'<small style="color:var(--text-muted)">핵심 '+rating.focus.count+'/3</small>':''):rating?.score!=null?'<span class="pill pill-md tone-score'+(rating.score<60?' low':'')+'">'+rating.score+' / 100</span><small style="color:var(--text-muted)">미분석 · 핵심 '+rating.focus.count+'/3</small>':'<span class="pill pill-md tone-gray">미분석</span>';
 const tVal=pos?'<span class="pill pill-md tone-'+pos.tone+'">'+pos.ts+'점</span><small style="color:var(--text-muted)">'+(live?live.basis:'종가')+'</small>':'—';
 const pVal=pos?'<span class="pill pill-md tone-'+pos.entry.tone+'">'+pos.entry.label+'</span>':'—';
 const rVal=!rr?'—':rr.pending?'<small>가격 입력 대기</small>':rr.error?'<span class="pill pill-md tone-warm">조정 필요</span>':'<span class="pill pill-md tone-'+rr.tone+'">'+fmt(rr.ratio,2)+'배</span><small style="color:var(--text-muted)">'+rr.grade+'</small>';
 return '<div id="readinessStrip" class="readiness-grid">'+
  '<div class="readiness-cell"><span class="readiness-label">'+fLabel+'</span><div class="readiness-val">'+fVal+'</div></div>'+
  '<div class="readiness-cell"><span class="readiness-label">추세 강도</span><div class="readiness-val">'+tVal+'</div></div>'+
  '<div class="readiness-cell"><span class="readiness-label">주가 위치</span><div class="readiness-val">'+pVal+'</div></div>'+
  '<div class="readiness-cell"><span class="readiness-label">예상 손익비</span><div class="readiness-val">'+rVal+'</div></div>'+
 '</div>';
}

function heroCardHTML(t,b){
 const qt=latestQuotes.get(t),a=getAnalysis(t),stale=needsAnalysisUpdate(t);
 const priceVal=qt?.status==='PREOPEN'&&b?b.price:qt?qt.price:b?.price;
 const chg=qt&&qt.status!=='PREOPEN'&&qt.change!=null?qt.change:null;
 const chgCls=chg==null?'flat':chg>0?'up':chg<0?'down':'flat';
 const chgTxt=chg==null?'':(chg>0?'+':'')+chg.toFixed(2)+'%';
 const over=qt?.over&&qt.over.price&&Math.abs(qt.over.price-qt.price)>1e-6?'<span class="over-chip">'+overSessionLabel(qt.over)+' '+rrPrice(qt.over.price)+(qt.over.change!=null?' '+(qt.over.change>0?'+':'')+qt.over.change.toFixed(2)+'%':'')+'</span>':'';
 const sector=a.sector||business[t]?.sector||(autoData.get(t)?.securityType==='etf'?'ETF':'');
 const when=qt?qt.at.slice(0,16).replace('T',' '):(market[t]?.at(-1)?.t?market[t].at(-1).t+' 종가':'');
 const naverLink=kr?'https://finance.naver.com/item/main.naver?code='+t:autoSource(t);
 return '<section class="card card-pad">'+
  '<div class="hero-top">'+
   '<div class="hero-id">'+logoHTML(t,true)+'<div class="hero-name-block">'+
    '<div class="hero-name-line"><h2>'+esc(autoHeading(t))+'</h2><span class="hero-ticker">'+esc(t)+'</span>'+(sector?'<span class="pill tone-gray">'+esc(sector)+'</span>':'')+(isBuyWatch(t)?'<span class="pill tone-green">매수 관심</span>':'')+(a.status==='unanalyzed'?'<span class="pill tone-gray">미분석</span>':'')+(stale?'<span class="pill tone-warm">분석 갱신 필요</span>':'')+'</div>'+
    '<div class="hero-links"><a href="'+naverLink+'" target="_blank" rel="noopener">네이버 증권 ↗</a>'+(db[t]&&last(t)?.url?'<a href="'+last(t).url+'" target="_blank" rel="noopener">'+(kr?'DART 공시 ↗':'SEC 공시 ↗')+'</a>':'')+'<button type="button" class="btn-ghost" style="padding:2px 8px;font-size:.76rem;color:var(--accent);font-weight:700" onclick="openAnalysisEditor(\''+t+'\')">분석 편집</button><button type="button" class="btn-ghost" style="padding:2px 7px;font-size:.76rem" onclick="toggle(\''+t+'\')">'+(archive?'관심종목 복원':'목록에서 제외')+'</button></div>'+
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
 if(r.pending)return '<div class="rr-prompt">'+r.error+'</div>';
 if(r.error)return '<div class="alert-banner">'+r.error+'</div>';
 const near=[1.5,2,3].find(v=>r.ratio<v-1e-10&&Number(r.ratio.toFixed(2))===v);
 const display=near?fmt(near,2)+'배 미만':fmt(r.ratio,2)+' : 1';
 const totalPct=r.up+r.down||1;
 const lossW=Math.max(10,Math.min(85,r.down/totalPct*100));
 const over=r.down>10.000001;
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
 const e=Number(p.entry),s=Number(p.manual),t=Number(p.target);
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

 const rrCard='<section class="card card-pad">'+
  '<div class="card-head">'+
   '<h2>매매 플랜 · 손익비 계산기</h2>'+
   '<div style="display:flex;gap:6px;align-items:center">'+
    '<button type="button" id="rrFollow" class="chart-toggle-btn on" onclick="rrFollow()" '+(p.autoEntry?'hidden':'')+'>현재가 연동</button>'+
    '<button type="button" class="btn-ghost" onclick="rrReset()">초기화</button>'+
   '</div>'+
  '</div>'+
  '<div class="price-inputs">'+
   '<div class="price-field"><label for="rr-entry">진입가 <span id="rrEntryMode" style="color:var(--accent)">'+(p.autoEntry?'자동':'고정')+'</span></label><input id="rr-entry" type="number" step="any" min="0" value="'+p.entry+'" oninput="rrEdit(\'entry\',this.value)"></div>'+
   '<div class="price-field"><label for="rr-target">목표가</label><input id="rr-target" type="number" step="any" min="0" placeholder="직접 입력" value="'+p.target+'" oninput="rrEdit(\'target\',this.value)"></div>'+
   '<div class="price-field"><label for="rr-manual">손절가</label><input id="rr-manual" type="number" step="any" min="0" placeholder="직접 입력" value="'+p.manual+'" oninput="rrEdit(\'manual\',this.value)"></div>'+
  '</div>'+
  '<small id="rrSaveState" role="status">'+rrSaveText(p)+'</small>'+
  '<div id="rrVisual">'+rrVisualHTML(p)+'</div>'+
  '<div class="scale-strip">'+
   '<div class="preset-label">ATR 참고가 <small id="rrTargetMeta">'+rrMeta(p)+'</small></div>'+
   '<p class="atr-note">진입가 기준입니다. 배수를 눌러도 입력한 가격은 바뀌지 않습니다.</p>'+
   '<div class="atr-grid">'+rrReferenceHTML(p,'up')+rrReferenceHTML(p,'down')+'</div>'+
   '<div id="rrLevels">'+rrLevels(p)+'</div>'+
   '<div id="rrBreak" class="breakout-banner"'+(p.breakout?'':' hidden')+'>52주 고점 돌파</div>'+
  '</div>'+
  '<div class="scale-strip"><div class="preset-label">분할매수 참고가 <small>'+(rrNumber(p.scaleATR)?'ATR(14) '+rrPrice(p.scaleATR):'일봉 부족')+'</small></div><div id="rrScale" class="scale-grid">'+scaleGridHTML(p)+'</div></div>'+
 '</section>';

 const meter=(label,v,m,desc)=>'<div><div class="meter-row-head"><b>'+label+'</b><strong>'+fmt(v,1)+' / '+m+'</strong></div><div class="meter-bar"><div style="width:'+Math.min(100,v/m*100)+'%"></div></div><div class="meter-desc">'+desc+'</div></div>';
 const dipInfo=b.entry.label==='상승 중 눌림'&&b.dipVol?'<div class="pos-line" style="margin-top:10px"><span class="pill tone-green">눌림 거래량 '+b.dipVol.score+'/10</span><div class="pos-line-body"><div class="pos-line-desc">최근 3일 평균 '+fmt(b.dipVol.recent,0)+'주 (직전 20일 '+fmt(b.dipVol.long,0)+'주 · 직전 3일 '+fmt(b.dipVol.short,0)+'주)</div></div></div>':'';
 const diagCard='<section class="card card-pad">'+
  '<div class="card-head"><h2>시그널 진단</h2><span class="card-sub">'+r.t.replaceAll('-','.')+' 종가 '+rrPrice(r.c)+'</span></div>'+
  '<details class="signal-details"><summary>일봉 상세 · 주봉 계산 기준</summary>'+
  '<p>주봉은 이번 주를 제외한 종가로 판단합니다. 26주선 대비 위치와 전주 대비 기울기 각 20점, 볼린저밴드 25점, 일목균형표 35점입니다. 26주선 위에서 밴드 상단에 닿거나 넘으면 과열로 표시합니다. 점수와 구름은 78주부터 표시합니다.</p>'+
  '<div id="posCompare" class="pos-compare">'+posCompareHTML(t,b)+'</div>'+
  '<div class="meter-list">'+
   meter('20·60일 이동평균',r.moving,40,'종가 20일선 '+rel(r.c,r.m20)+' · 60일선 '+rel(r.c,r.m60)+' · '+(r.m20>r.m60?'정배열':'역배열')+' (20선 '+slope(r.m20,r.prev20)+', 60선 '+slope(r.m60,r.prev60)+')')+
   meter('볼린저밴드',r.bb,25,'%B '+fmt(100*r.pb)+'% (5일 평균 '+fmt(100*r.pb5)+'%) · 하단 '+rrPrice(r.lo)+' ~ 상단 '+rrPrice(r.hi))+
   meter('일목균형표',r.ichi,35,'구름 '+r.inside+' ('+rrPrice(r.bottom)+' ~ '+rrPrice(r.top)+') · 전환선 '+rel(r.ten,r.base)+' · 선행 '+(r.futureA>r.futureB?'양운':'음운'))+
  '</div>'+dipInfo+
  '</details><div id="signalReadout">'+signalHTML(t)+'</div>'+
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

function liveConsensusStripHTML(t){
 const fd=liveFundamentals.get(t);
 if(!fd)return '';
 const c=fd.consensus||{};
 const items=[];
 if(fd.latestQuarter)items.push(['최신 검증 분기',fd.latestQuarter.replaceAll('-','.'),'네이버 공시 실적']);
 if(c.forwardPER!=null)items.push(['추정 PER',fmt(c.forwardPER,2)+'배',c.forwardEPS!=null?'추정 EPS '+rrPrice(c.forwardEPS):'컨센서스']);
 else if(c.trailingPER!=null)items.push(['PER (TTM)',fmt(c.trailingPER,2)+'배',c.trailingEPS!=null?'EPS '+rrPrice(c.trailingEPS):'최근 결산']);
 if(c.priceTargetMean!=null)items.push(['목표주가 평균',rrPrice(c.priceTargetMean),c.priceTargetLow!=null&&c.priceTargetHigh!=null?rrPrice(c.priceTargetLow)+'~'+rrPrice(c.priceTargetHigh):(c.updatedAt||'컨센서스')]);
 if(c.recommMean!=null)items.push(['투자의견 평균',fmt(c.recommMean,2)+' / 5.0',c.updatedAt?c.updatedAt.replaceAll('-','.')+' 기준':'애널리스트 집계']);
 if(!items.length)return '';
 return '<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">'+
  '<div class="card-head" style="margin-bottom:8px"><h3 style="margin:0;font-size:.86rem;font-weight:800;color:var(--text-secondary)">최신 자동 갱신 수치 · 컨센서스 <span class="pill tone-green" style="font-size:.68rem">자동 검증</span></h3>'+
   '<div style="display:flex;gap:8px;align-items:center"><a style="font-size:.76rem" href="'+esc(fd.sourceUrl)+'" target="_blank" rel="noopener">네이버 재무 ↗</a><button type="button" class="btn-ghost" style="padding:2px 7px;font-size:.74rem" onclick="fetchFundamentals(\''+t+'\',true)">수치 갱신 ↻</button></div>'+
  '</div>'+
  '<div class="consensus-live-grid">'+items.slice(0,4).map(([l,v,s])=>'<div class="consensus-tile"><span>'+l+'</span><b>'+v+'</b><small>'+s+'</small></div>').join('')+'</div>'+
 '</div>';
}

function resultsHTML(t){
 const d=autoData.get(t)||{},a=d.assessment;
 const link='<a href="'+esc(autoSource(t))+'" target="_blank" rel="noopener">네이버 증권 기업정보 ↗</a>';
 if(!a)return '';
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
  <div class="card-head"><h2>실적 기반 스코어카드 <span class="pill tone-green" style="font-size:.7rem">자동 수치</span></h2><span class="pill pill-md tone-score">핵심 ${focus.count} / 3 충족</span></div>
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
   <p>네이버 증권의 최근 5개 분기 실적을 사용합니다. 정성 평가, 전망치와 컨센서스는 별도 영역으로 분리되어 있습니다. 순이익 증가는 흑자이면서 전년 동기보다 증가한 경우에 충족합니다.</p>
   <p>각 항목은 하한 이하 0점, 상한 이상 만점이며 중간값은 비례 계산해 반올림합니다.</p>
   ${parts.map(p=>`<div>${p.name} · ${fmt(p.value,p.unit==='회'?0:2)}${p.unit} (범위 ${p.lo}~${p.hi}${p.unit})</div>`).join('')}
  </details>
  ${liveConsensusStripHTML(t)}
 </section>
 <section class="card card-pad">
  <div class="card-head"><h2>${esc(autoHeading(t))} · 투자포인트 <span class="pill tone-green" style="font-size:.7rem">자동 실적</span></h2>${link}</div>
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
 const a=getAnalysis(t),sc=getAnalysisScore(t),stale=needsAnalysisUpdate(t),latestQ=getLatestQuarterDate(t);
 const staleBanner=stale?'<div class="stale-banner"><div><b>분석 갱신 필요</b> · 최신 검증 실적 분기(<b>'+latestQ.replaceAll('-','.')+'</b>)가 반영되었습니다. 기존 투자 의견(기준: '+a.basisQuarter.replaceAll('-','.')+')은 자동으로 덮어쓰지 않고 유지했습니다.</div><button type="button" class="btn-primary" style="padding:6px 12px;font-size:.8rem" onclick="openAnalysisEditor(\''+t+'\')">분석 갱신하기</button></div>':'';

 // 1) Auto-refreshed Quantitative Card (Core 3 Conditions + Consensus + Annual Outlook)
 let quantCard='';
 if(db[t]){
  const f=b.focus,e=estimates[t],rev=f.rev,p=db[t].rows.at(-2);
  const flow=k=>db[t].rows.slice(-3).map(x=>fmt(x[k],Math.abs(x[k])<.1?2:1)+'%').join(' → ');
  let outlookHTML='';
  if(kr&&localViews[t]?.outlook&&(localViews[t].outlookLabel||e.valueAsOf==='2026-12-21')){
   const v=localViews[t],[[a1,b1],[c1,d1]]=v.outlook,unit=t==='000660'?'조 원':'억 원',money=n=>fmt(n/(unit==='조 원'?10000:1),unit==='조 원'?1:0),m=100*(d1/c1-b1/a1);
   outlookHTML='<div style="margin-top:14px"><div class="card-head" style="margin-bottom:8px"><h3 style="margin:0;font-size:.9rem;font-weight:800">연간 실적 전망</h3><span class="card-sub">'+(v.outlookLabel||'FnGuide · '+e.valueAsOf)+' · '+unit+'</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>연결 기준</th><th>2026 예상</th><th>2027 예상</th><th>증감</th></tr></thead><tbody><tr><td>매출</td><td>'+money(a1)+'</td><td class="latest">'+money(c1)+'</td><td>'+pct(100*(c1/a1-1))+'</td></tr><tr><td>영업이익</td><td>'+money(b1)+'</td><td class="latest">'+money(d1)+'</td><td>'+pct(100*(d1/b1-1))+'</td></tr><tr><td>영업이익률</td><td>'+fmt(100*b1/a1)+'%</td><td class="latest">'+fmt(100*d1/c1)+'%</td><td>'+(m>0?'+':'')+fmt(m)+'%p</td></tr></tbody></table></div></div>';
  }
  quantCard='<section class="card card-pad">'+
   '<div class="card-head"><h2>핵심 3조건 & 실적 · 컨센서스 <span class="pill tone-green" style="font-size:.7rem">자동 수치</span></h2><span class="pill pill-md tone-score">핵심 '+f.count+' / 3 충족</span></div>'+
   '<div class="conditions-grid">'+
    '<div class="cond-card"><div class="cond-head"><b>성장 가속</b><span class="pill tone-'+(f.accel?'green':b.y<p.y?'red':'gray')+'">'+(f.accel?'가속':b.y<p.y?'둔화':b.y<=0?'역성장':'유지')+'</span></div><div class="cond-sub">매출 YoY · 최근 3분기</div><div class="cond-trail">'+flow('y')+'</div></div>'+
    '<div class="cond-card"><div class="cond-head"><b>수익성 개선</b><span class="pill tone-'+(f.improve?'green':b.m<p.m?'red':'gray')+'">'+(f.improve?'개선':b.m<p.m?'하락':'유지')+'</span></div><div class="cond-sub">영업이익률 · 최근 3분기</div><div class="cond-trail">'+flow('m')+'</div></div>'+
    '<div class="cond-card"><div class="cond-head"><b>컨센서스 상향</b><span class="pill tone-'+(rev.pass?'green':rev.name==='하향'?'red':'gray')+'">'+rev.name+'</span></div><div class="cond-sub">'+(kr?'2027 EPS · 3M→1M→현재':'FY27 EPS · 60D→30D→현재')+'</div><div class="cond-trail">'+e.est.map(v=>v==null?'—':kr?fmt(v,0)+'원':'$'+fmt(v,2)).join(' → ')+'</div></div>'+
   '</div>'+
   '<div class="outlook-strip"><div>향후 12M 예상 EPS 성장 <b>'+(typeof f.expected==='string'?f.expected:pct(f.expected))+'</b></div><div>'+(kr?'1개월':'30일')+' 전망 변화 <b>'+pct(rev.d30)+'</b></div><div>'+(kr?'3개월':'60일')+' 전망 변화 <b>'+pct(rev.d60)+'</b></div></div>'+
   liveConsensusStripHTML(t)+
   outlookHTML+
  '</section>';
 }else if(autoData.get(t)?.assessment){
  quantCard=resultsHTML(t);
 }else{
  const fd=liveFundamentals.get(t);
  const autoQ=fd?.quarters?.length?fd.quarters:(autoData.get(t)?.quarters||[]);
  const latestRev=autoQ.at(-1)?.r,prevRev=autoQ.at(-2)?.r,yoyRev=autoQ.length>=5&&autoQ[0]?.r>0?100*(latestRev/autoQ[0].r-1):null;
  const latestM=autoQ.at(-1)?.m,prevM=autoQ.at(-2)?.m;
  quantCard='<section class="card card-pad">'+
   '<div class="card-head"><h2>실적 · 컨센서스 요약 <span class="pill tone-green" style="font-size:.7rem">자동 조회</span></h2><button type="button" class="btn-ghost" style="padding:3px 8px;font-size:.76rem" onclick="fetchFundamentals(\''+t+'\',true)">수치 갱신 ↻</button></div>'+
   '<div class="outlook-strip">'+
    '<div>최신 실적 분기 <b>'+(latestQ?latestQ.replaceAll('-','.'):'확인 중')+'</b></div>'+
    '<div>최근 매출 '+(yoyRev!=null?'(YoY)':'')+' <b>'+(latestRev!=null?fmt(latestRev,kr?0:1)+(yoyRev!=null?' ('+pct(yoyRev)+')':''):'—')+'</b></div>'+
    '<div>영업이익률 변화 <b>'+(latestM!=null&&prevM!=null?fmt(prevM,1)+'% → '+fmt(latestM,1)+'%':'—')+'</b></div>'+
   '</div>'+
   liveConsensusStripHTML(t)+
  '</section>';
 }

 // 2) Managed Qualitative Analysis Card (D1-backed, editable directly or via GPT/Gemini JSON paste)
 const peVal=db[t]?ratings[t]?.[1]:liveFundamentals.get(t)?.consensus?.forwardPER;
 const statusPill=stale?'<span class="pill tone-warm">분석 갱신 필요</span>':a.status==='analyzed'?'<span class="pill tone-green">분석 완료</span>':'<span class="pill tone-gray">미분석</span>';
 const metaRow='<div class="analysis-meta-row">'+
  '<div class="analysis-meta-items">'+
   '<span>분석일 <b>'+(a.analysisDate?a.analysisDate.replaceAll('-','.'):'미기재')+'</b></span>'+
   '<span>실적 기준 <b>'+(a.basisQuarter?a.basisQuarter.replaceAll('-','.'):'미기재')+'</b></span>'+
   (a.rev?'<span>클라우드 D1 <b>v'+a.rev+'</b></span>':'<span>기본 데이터</span>')+
  '</div>'+
  '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
   '<button type="button" class="btn-ghost" style="padding:4px 9px;font-size:.78rem" onclick="openAnalysisEditor(\''+t+'\',\'ai\')">AI 반영</button>'+
   '<button type="button" class="btn-primary" style="padding:4px 11px;font-size:.78rem" onclick="openAnalysisEditor(\''+t+'\',\'form\')">분석 편집</button>'+
  '</div>'+
 '</div>';

 let qualBody='';
 if(a.status!=='analyzed'){
  qualBody='<div class="unanalyzed-box">'+
   '<h3>아직 정성 분석이 등록되지 않았습니다</h3>'+
   '<p>이 종목의 정성 분석 저장 공간이 준비되어 있습니다. 직접 투자 의견과 점수를 입력하거나, ChatGPT·Gemini에 분석을 요청해 결과 JSON을 바로 붙여넣어 D1에 저장할 수 있습니다.</p>'+
   '<div class="unanalyzed-actions">'+
    '<button type="button" class="btn-primary" onclick="openAnalysisEditor(\''+t+'\',\'form\')">직접 분석 작성</button>'+
    '<button type="button" onclick="openAnalysisEditor(\''+t+'\',\'ai\')">AI 분석 요청 · JSON 반영</button>'+
   '</div>'+
  '</div>';
 }else{
  const pts=Array.isArray(a.scores)&&a.scores.length===5?a.scores:null;
  const scoreSection=pts?'<div class="score-hero">'+
   '<div class="score-ring-wrap">'+scoreRingSVG(sc)+'<small>'+(a.analysisDate?a.analysisDate.replaceAll('-','.')+' 평가 기준':'평가 기준일 미기재')+'</small></div>'+
   '<div class="meter-list">'+keys.map((name,i)=>{
    const part=pts[i],ratio=part/max[i],col=ratio>=.85?'var(--pass)':ratio<.7?'var(--warn)':'var(--accent)';
    return '<div><div class="meter-row-head"><b>'+name+'</b><strong>'+part+' / '+max[i]+'</strong></div><div class="meter-bar"><div style="width:'+100*ratio+'%;background:'+col+'"></div></div></div>';
   }).join('')+'</div>'+
  '</div>':'';

  const thesisSection='<div class="thesis-callout">'+
   '<h3>'+esc(a.summary||'핵심 요약 미기재')+'</h3>'+
   (a.opinion?'<p>'+esc(a.opinion).replaceAll('\n','<br>')+'</p>':'')+
   (a.next?'<div class="thesis-next"><b>다음 실적 체크포인트</b>'+esc(a.next).replaceAll('\n','<br>')+'</div>':'')+
   (a.risks?'<div class="risk-callout"><b>핵심 리스크</b>'+esc(a.risks).replaceAll('\n','<br>')+'</div>':'')+
  '</div>';

  const notesArr=Array.isArray(a.notes)?a.notes:[];
  const hasNotes=notesArr.some(Boolean);
  const evidenceSection=hasNotes?'<div class="evidence-grid">'+keys.map((k,i)=>'<div class="evidence-item"><div class="evidence-item-head"><b>'+k+'</b>'+(pts?'<span class="pill tone-score">'+pts[i]+' / '+max[i]+'</span>':'')+'</div><p>'+(notesArr[i]?esc(notesArr[i]).replaceAll('\n','<br>'):'<span style="color:var(--text-muted)">근거 미기재</span>')+'</p></div>').join('')+'</div>':'';

  const kpiSection=(a.kpiSummary||a.kpis?.length)?'<div style="margin-top:16px">'+
   '<div class="card-head" style="margin-bottom:6px"><h3 style="margin:0;font-size:.9rem;font-weight:800">핵심 KPI 점검</h3>'+(a.sector?'<span class="card-sub">'+esc(a.sector)+'</span>':'')+'</div>'+
   (a.kpiSummary?'<p style="margin:0 0 8px;font-size:.84rem;color:var(--text-secondary);line-height:1.55">'+esc(a.kpiSummary)+'</p>':'')+
   (a.kpis?.length?'<div class="kpi-chips-grid">'+a.kpis.slice(0,9).map(x=>'<div class="kpi-chip-card"><span>'+esc(x.name)+'</span><b>'+esc(x.value||'—')+'</b>'+(x.note?'<small>'+esc(x.note)+'</small>':'')+'</div>').join('')+'</div>':'')+
  '</div>':'';

  const srcSection=a.sources?.length?'<div class="sources-strip"><span>출처 링크</span>'+a.sources.map(s=>'<a class="source-link-pill" href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.label||'출처')+' ↗</a>').join('')+'</div>':'';

  qualBody=scoreSection+thesisSection+evidenceSection+kpiSection+srcSection;
 }

 const qualCard='<section class="card card-pad">'+
  '<div class="card-head"><h2>종합 스코어카드 · 정성 분석 '+statusPill+'</h2><span class="card-sub">'+(peVal!=null?'선행 PER '+fmt(peVal,2)+'배':'선행 PER 미확인')+'</span></div>'+
  metaRow+
  qualBody+
 '</section>';

 return staleBanner+qualCard+quantCard;
}

function autoFinancial(t,preview=false){
 const d=autoData.get(t)||{},fd=liveFundamentals.get(t);
 const q=fd?.quarters?.length?fd.quarters:(d.quarters||[]);
 const isFund=d.securityType==='etf'||d.securityType==='etn';
 const when=d.loading?'조회 중…':d.stale&&q.length?'재조회 실패 · 이전 자료':d.error;
 const head='<div class="card-head"><h2>'+esc(autoHeading(t))+' · '+(isFund?'ETF 정보':'분기 실적')+'</h2><button type="button" class="btn-ghost" onclick="autoRetry(\''+t+'\');fetchFundamentals(\''+t+'\',true)">다시 조회</button></div>';
 if(!q.length)return head+'<p style="color:var(--text-secondary);margin:0">'+(isFund?'ETF/ETN은 실시간 시세·인터랙티브 차트·손익비 계산을 지원합니다.':(when||'재무 자료 없음'))+'</p>'+(preview?'<p style="margin:8px 0 0;font-weight:700">'+(d.b?'추세 '+d.b.ts+'점 · '+d.b.entry.label+' · 손익비 계산 가능':'일봉 확인 중')+'</p>':'');
 const labels=kr?{r:'매출',o:'영업이익',m:'영업이익률 (%)',n:'순이익',eps:'EPS (원)',roe:'ROE (%)',debt:'부채비율 (%)',per:'PER (배)',pbr:'PBR (배)'}:{r:'매출',ebit:'EBIT',ebitda:'EBITDA',n:'순이익',roa:'ROA (%)',pbr:'PBR (배)'};
 const tr=(key,title)=>'<tr><td>'+title+'</td>'+q.map((x,i)=>'<td'+(i===q.length-1?' class="latest"':'')+'>'+fmt(x[key],kr&&['r','o','n','eps'].includes(key)?0:2)+'</td>').join('')+'</tr>';
 return head+'<div class="table-scroll"><table class="data-table"><thead><tr><th>항목 ('+(kr?'억 원':'$M')+')</th>'+q.map(x=>'<th>'+esc(x.label||x.date)+'</th>').join('')+'</tr></thead><tbody>'+Object.entries(labels).filter(([k])=>q.some(x=>x[k]!=null)).map(([k,l])=>tr(k,l)).join('')+'</tbody></table></div>'+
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
 if(!db[t])return '<section class="card card-pad">'+autoFinancial(t)+liveConsensusStripHTML(t)+'</section>';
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

 let liveFinCard='';
 const fd=liveFundamentals.get(t);
 if(fd?.quarters?.length&&(normalizeQuarterKey(fd.latestQuarter)>normalizeQuarterKey(rows.at(-1).date)||fd.nextQuarterEst)){
  const qLabels=kr?{r:'매출',o:'영업이익',m:'영업이익률 (%)',n:'순이익',eps:'EPS (원)',roe:'ROE (%)'}:{r:'매출',ebit:'EBIT',ebitda:'EBITDA',n:'순이익',roa:'ROA (%)'};
  const qRows=fd.nextQuarterEst?[...fd.quarters,fd.nextQuarterEst]:fd.quarters;
  liveFinCard='<section class="card card-pad"><div class="card-head"><h2>최신 자동 갱신 실적 · 컨센서스 <span class="pill tone-green" style="font-size:.7rem">네이버 검증</span></h2><a style="font-size:.78rem" href="'+esc(fd.sourceUrl)+'" target="_blank" rel="noopener">원문 확인 ↗</a></div>'+
   '<div class="table-scroll"><table class="data-table"><thead><tr><th>항목 ('+(kr?'억 원':'$M')+')</th>'+qRows.map(x=>'<th>'+esc(x.label)+(x.isConsensus?' (E)':'')+'</th>').join('')+'</tr></thead><tbody>'+
   Object.entries(qLabels).filter(([k])=>qRows.some(x=>x[k]!=null)).map(([k,l])=>'<tr><td>'+l+'</td>'+qRows.map((x,i)=>'<td'+(i===qRows.length-1?' class="latest"':'')+'>'+fmt(x[k],kr&&['r','o','n','eps'].includes(k)?0:2)+'</td>').join('')+'</tr>').join('')+
   '</tbody></table></div></section>';
 }

 let kpiCard='';
 const k=business[t];
 if(k&&k.period===last(t).date){
  kpiCard='<section class="card"><div class="card-pad" style="padding-bottom:8px"><div class="card-head" style="margin-bottom:4px"><h2>사업 핵심 KPI</h2><span class="card-sub">'+esc(k.sector)+'</span></div><p style="margin:6px 0 0;font-size:.85rem;color:var(--text-secondary)">'+k.read+'</p></div>'+buildCompareTable(t,k.metrics,k.sources)+'</section>';
 }
 return trendCard+liveFinCard+finCard+kpiCard;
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
 if(db[t])extendWeeklyHistory(t);
 fetchFundamentals(t);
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
   refreshSignal(chosen);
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
 if($('rrTargetMeta'))$('rrTargetMeta').textContent=rrMeta(p);
 if($('rrSaveState'))$('rrSaveState').textContent=rrSaveText(p);
 if($('rrLevels'))$('rrLevels').innerHTML=rrLevels(p);
 for(const side of Object.keys(rrMultiples))rrUpdateReference(p,side);
 if($('rrBreak'))$('rrBreak').hidden=!p.breakout;
 if($('rrVisual'))$('rrVisual').innerHTML=rrVisualHTML(p);
 if($('rrSizingGrid'))$('rrSizingGrid').innerHTML=sizingStatsHTML(p);
 if($('rrScale'))$('rrScale').innerHTML=scaleGridHTML(p);
 if($('readinessStrip'))$('readinessStrip').outerHTML=readinessHTML(chosen,last(chosen));
 if(showPlanLines)refreshChartCard();
}
function rrUpdateReference(p,side){
 for(const n of rrMultiples[side])$('rr-'+side+'-'+n)?.setAttribute('aria-pressed',String(p[side]===n));
 const el=$('rrPrice-'+side);
 if(el)el.textContent=rrReference(p,side);
}
function rrPreview(side,multiple){
 const p=rrPlans.get(chosen);
 if(!p||!rrMultiples[side]?.includes(multiple))return;
 p[side]=multiple;
 rrUpdateReference(p,side);
}
function rrEdit(key,value){
 const p=getPlan(chosen);
 p[key]=rrClean(value);
 if(key==='entry')p.autoEntry=false;
 rrSavePlan(chosen,p);rrRefresh();
}
function rrFollow(){
 const p=getPlan(chosen);
 p.autoEntry=true;p.entry=rrAutoPrice(chosen);
 rrSavePlan(chosen,p);rrRefresh();
}
function rrReset(){
 const p=rrDefaults(chosen);
 p.saveFailed=!rrClearSaved(chosen);
 rrPlans.set(chosen,p);
 if($('rr-entry'))$('rr-entry').value=p.entry;
 if($('rr-target'))$('rr-target').value=p.target;
 if($('rr-manual'))$('rr-manual').value=p.manual;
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
function pop(title,html,wide=false){
 if($('modalTitle'))$('modalTitle').textContent=title;
 if($('content'))$('content').innerHTML=html;
 const dlg=$('modal');
 if(dlg?.classList)dlg.classList.toggle('modal-wide',!!wide);
 dlg?.showModal?.();
}
function openGuideModal(){
 pop('지표 · 계산 가이드',
  '<div class="guide-section"><h3>자동 수치 vs 정성 분석 분리</h3><p>주가·추세·재무 실적·컨센서스는 검증 가능한 최신 데이터로 자동 갱신되며, 정성 평가 점수와 투자 의견은 Cloudflare D1에 별도 저장됩니다. 실적이 새로 바뀌어도 기존 투자 의견을 덮어쓰지 않고 ‘분석 갱신 필요’ 배지만 표시합니다.</p></div>'+
  '<div class="guide-section"><h3>매수 관심 강조 기준</h3><p>종합점수 70점 이상 + 추세점수 60점 이상 + 주가 위치가 ‘상승 중 눌림’ 또는 ‘눌림 후 반등’인 종목을 좌측 목록에서 에메랄드 강조선으로 표시합니다.</p></div>'+
  '<div class="guide-section"><h3>직접 추가한 주식의 실적 평가</h3><p>최근 5개 분기 실적으로 평가합니다. 핵심 조건은 전년 동기 대비 매출 증가, 직전 분기 대비 영업이익률(미국은 EBIT 마진) 개선, 전년 동기 대비 순이익 증가와 흑자입니다. 기존 분석 종목과 평가 기준이 다르며 두 방식 모두 점수 필터와 매수 관심 표시에 적용됩니다. 세부 배점은 기업 · 분석에서 확인하세요.</p></div>'+
  '<div class="guide-section"><h3>추세점수 (100점)</h3><p>'+rule+'</p></div>'+
  '<div class="guide-section"><h3>주가 위치 7단계</h3>'+Object.entries(positionRules).map(([k,v])=>'<p><b>'+k+'</b> — '+v+'</p>').join('')+'</div>'+
  '<div class="guide-section"><h3>눌림 거래량 점수 (10점)</h3><p>'+volumeRule+'</p></div>'+
  '<div class="guide-section"><h3>손익비 계산기</h3><p>예상 목표가와 손절가는 직접 입력한 값만 사용합니다. ATR 참고가는 진입가에 ATR(22) × 선택 배수를 더하거나 뺀 가격입니다. 진입가를 직접 입력하면 시세가 갱신돼도 고정됩니다.</p><p>손익비 = (목표가 − 진입가) ÷ (진입가 − 손절가). 3배 이상 상승 여력 충분, 2배 이상 매수 검토, 1.5배 이상 추가 눌림 대기, 1.5배 미만 손익비 부족으로 구분합니다.</p></div>');
}
function isListed(t){
 return !state.out.includes(t)&&(state.extra.includes(t)||(kr?listKR.includes(t):Object.hasOwn(db,t)));
}

function openAdminAuthModal(){
 const saved=typeof sfGetAdminToken==='function'?sfGetAdminToken():'';
 pop('관리자 인증 설정',
  '<p style="margin:0 0 12px;font-size:.85rem;color:var(--text-secondary);line-height:1.55">종목별 정성 분석을 D1에 저장·수정하려면 관리자 인증키(<code>ADMIN_TOKEN</code>)가 필요합니다. 한 번 인증하면 이 브라우저에 저장됩니다.</p>'+
  '<div id="authModalMsg" class="editor-msg"></div>'+
  '<form id="adminAuthForm" class="add-form">'+
   '<label>관리자 인증키<input id="adminTokenInput" type="password" autocomplete="current-password" value="'+esc(saved)+'" placeholder="ADMIN_TOKEN 입력"></label>'+
   '<div style="display:flex;gap:8px;margin-top:4px">'+
    (saved?'<button type="button" onclick="clearAdminAuth()">인증 해제</button>':'')+
    '<button class="btn-primary" style="flex:1">인증 확인 및 저장</button>'+
   '</div>'+
  '</form>');
 $('adminAuthForm').onsubmit=async ev=>{
  ev.preventDefault();
  const tok=($('adminTokenInput')?.value||'').trim();
  const msg=$('authModalMsg');
  if(!tok){if(msg){msg.className='editor-msg err';msg.textContent='인증키를 입력하세요.';}return;}
  if(msg){msg.className='editor-msg';msg.textContent='인증 확인 중…';}
  const r=await sfVerifyAdminToken(tok);
  if(r.ok){
   if(msg){msg.className='editor-msg ok';msg.textContent='인증이 완료되었습니다.';}
   setTimeout(()=>$('modal')?.close?.(),600);
  }else{
   if(msg){msg.className='editor-msg err';msg.textContent=r.error||'인증키가 올바르지 않습니다.';}
  }
 };
}
function clearAdminAuth(){
 sfSetAdminToken('');
 const msg=$('authModalMsg');
 if(msg){msg.className='editor-msg ok';msg.textContent='이 브라우저의 관리자 인증키를 삭제했습니다.';}
 if($('adminTokenInput'))$('adminTokenInput').value='';
}

// ==================== ANALYSIS EDITOR & AI-JSON WORKFLOW ====================
let editorTicker='',editorTab='form';

function parseKpiLines(text){
 return String(text||'').split('\n').map(l=>l.trim()).filter(Boolean).slice(0,15).map(line=>{
  const parts=line.split('|').map(x=>x.trim());
  return {name:parts[0]||'',value:parts[1]||'',note:parts.slice(2).join(' | ')};
 }).filter(x=>x.name);
}
function formatKpiLines(kpis){
 return (Array.isArray(kpis)?kpis:[]).map(x=>[x.name,x.value,x.note].filter((v,i)=>i<2||v).join(' | ')).join('\n');
}
function parseSourceLines(text){
 return String(text||'').split('\n').map(l=>l.trim()).filter(Boolean).slice(0,12).map(line=>{
  const parts=line.split('|').map(x=>x.trim());
  if(parts.length>=2&&/^https:\/\//.test(parts[1]))return {label:parts[0]||'출처 링크',url:parts[1]};
  if(/^https:\/\//.test(parts[0]))return {label:'출처 링크',url:parts[0]};
  return null;
 }).filter(Boolean);
}
function formatSourceLines(sources){
 return (Array.isArray(sources)?sources:[]).map(s=>(s.label||'출처 링크')+' | '+s.url).join('\n');
}

function buildAiPrompt(t){
 const a=getAnalysis(t),b=last(t),fd=liveFundamentals.get(t);
 const latestQ=getLatestQuarterDate(t);
 const qt=latestQuotes.get(t);
 const price=qt?.price??b?.price;
 const lines=[
  '다음 종목을 스탁폴리오(Stockfolio) 정성 분석 포맷에 맞춰 분석하고, 반드시 아래 JSON 형식만 코드블록으로 출력해줘.',
  '',
  '[종목 기본 정보]',
  '- 시장: '+(kr?'국내(KRX)':'미국(US)'),
  '- 종목명 / 티커: '+autoHeading(t)+' ('+t+')',
  '- 현재가/종가: '+(price!=null?rrPrice(price):'미확인')+(b?.ts!=null?' · 추세점수 '+b.ts+'점 · 주가 위치 '+b.entry?.label:''),
  '- 최신 실적 기준 분기: '+(latestQ||'확인 필요'),
  '- 오늘 날짜: '+new Date().toISOString().slice(0,10)
 ];
 if(db[t]){
  const recent=db[t].rows.slice(-3);
  lines.push('- 최근 3분기 실적: '+recent.map(r=>r.label+'(매출 '+fmt(r.r,1)+', 영업이익 '+fmt(r.o,1)+', OPM '+fmt(r.m,1)+'%)').join(' / '));
 }else if(fd?.quarters?.length){
  lines.push('- 최근 분기 실적: '+fd.quarters.slice(-3).map(r=>(r.label||r.date)+'(매출 '+fmt(r.r,1)+', 영업이익 '+fmt(r.o??r.ebit,1)+')').join(' / '));
 }
 if(fd?.consensus?.priceTargetMean!=null||fd?.consensus?.forwardPER!=null){
  lines.push('- 검증 컨센서스: '+(fd.consensus.forwardPER!=null?'추정 PER '+fmt(fd.consensus.forwardPER,2)+'배, ':'')+(fd.consensus.priceTargetMean!=null?'목표주가 평균 '+rrPrice(fd.consensus.priceTargetMean):''));
 }
 if(a.status==='analyzed'){
  lines.push('- 기존 분석 기준('+a.analysisDate+' / 실적 '+a.basisQuarter+'): '+a.summary);
 }
 lines.push(
  '',
  '[배점 규칙 (총 100점)]',
  '1) 향후 실적 전망 및 컨센서스 변화 (0~25)',
  '2) 사업 경쟁력·성장 지속성·사업 위험 (0~20)',
  '3) 재무 건전성 및 수익성 (0~25)',
  '4) 밸류에이션 및 시장 기대치 (0~20)',
  '5) 실적 발표 및 이벤트 위험 (0~10)',
  '',
  '[응답 JSON 스키마 — 이 키만 사용]',
  '```json',
  JSON.stringify({
   status:'analyzed',
   analysisDate:new Date().toISOString().slice(0,10),
   basisQuarter:latestQ||'2026-09-30',
   sector:a.sector||'업종명',
   scores:[20,16,20,14,7],
   summary:'핵심 한 줄 요약',
   opinion:'핵심 투자 의견 (3~5문장)',
   next:'다음 실적 체크포인트',
   risks:'핵심 리스크 요약',
   notes:['1) 실적전망 근거','2) 사업경쟁력 근거','3) 재무건전성 근거','4) 밸류에이션 근거','5) 이벤트·리스크 근거'],
   kpiSummary:'핵심 KPI 해석 요약',
   kpis:[{name:'핵심 KPI명',value:'최신 수치',note:'해석'}],
   sources:[{label:'공시 또는 IR 출처',url:'https://...'}]
  },null,2),
  '```'
 );
 return lines.join('\n');
}

function parseAiAnalysisJSON(raw){
 const txt=String(raw||'').trim();
 if(!txt)throw Error('JSON 내용을 붙여넣어 주세요.');
 const fenced=txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
 let body=fenced?fenced[1].trim():txt;
 if(!body.startsWith('{')){
  const s=body.indexOf('{'),e=body.lastIndexOf('}');
  if(s!==-1&&e>s)body=body.slice(s,e+1);
 }
 const obj=JSON.parse(body);
 if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('올바른 JSON 객체가 아닙니다.');
 const out=emptyAnalysisObj();
 if(Array.isArray(obj.scores)&&obj.scores.length===5){
  out.scores=obj.scores.map((v,i)=>Math.max(0,Math.min(max[i],Math.round(Number(v||0)*10)/10)));
 }
 out.status=obj.status==='unanalyzed'?'unanalyzed':'analyzed';
 out.analysisDate=normalizeIsoDate(obj.analysisDate||new Date().toISOString().slice(0,10));
 out.basisQuarter=normalizeIsoDate(obj.basisQuarter||'');
 out.sector=String(obj.sector||'').trim().slice(0,80);
 out.summary=String(obj.summary||'').trim();
 out.opinion=String(obj.opinion||'').trim();
 out.next=String(obj.next||'').trim();
 out.risks=String(obj.risks||obj.notes?.[4]||'').trim();
 out.notes=Array.from({length:5},(_,i)=>String(obj.notes?.[i]||'').trim());
 out.kpiSummary=String(obj.kpiSummary||'').trim();
 out.kpis=Array.isArray(obj.kpis)?obj.kpis.filter(x=>x&&x.name).slice(0,15).map(x=>({name:String(x.name),value:String(x.value??''),note:String(x.note??'')})):[];
 out.sources=Array.isArray(obj.sources)?obj.sources.map(s=>typeof s==='string'?{label:'출처 링크',url:s}:{label:String(s?.label||'출처 링크'),url:String(s?.url||'')}).filter(s=>/^https:\/\//.test(s.url)).slice(0,12):[];
 return out;
}

function editorUpdateScoreTotal(){
 const vals=Array.from({length:5},(_,i)=>Number($('edScore'+i)?.value));
 const filled=vals.some((_,i)=>($('edScore'+i)?.value||'').trim()!=='');
 const sum=filled?Math.round(vals.reduce((s,v)=>s+(Number.isFinite(v)?v:0),0)*10)/10:null;
 if($('edScoreTotal'))$('edScoreTotal').textContent=sum!=null?sum+' / 100점':'미입력';
}

function switchEditorTab(tab){
 editorTab=tab;
 if($('edPaneForm'))$('edPaneForm').hidden=tab!=='form';
 if($('edPaneAi'))$('edPaneAi').hidden=tab!=='ai';
 if($('edTabForm'))$('edTabForm').className=tab==='form'?'on':'';
 if($('edTabAi'))$('edTabAi').className=tab==='ai'?'on':'';
}

function populateEditorForm(a){
 if($('edStatus'))$('edStatus').value=a.status==='unanalyzed'?'unanalyzed':'analyzed';
 if($('edDate'))$('edDate').value=a.analysisDate||new Date().toISOString().slice(0,10);
 if($('edQuarter'))$('edQuarter').value=a.basisQuarter||getLatestQuarterDate(editorTicker)||'';
 if($('edSector'))$('edSector').value=a.sector||'';
 for(let i=0;i<5;i++){
  if($('edScore'+i))$('edScore'+i).value=Array.isArray(a.scores)&&a.scores[i]!=null?a.scores[i]:'';
  if($('edNote'+i))$('edNote'+i).value=a.notes?.[i]||'';
 }
 if($('edSummary'))$('edSummary').value=a.summary||'';
 if($('edOpinion'))$('edOpinion').value=a.opinion||'';
 if($('edNext'))$('edNext').value=a.next||'';
 if($('edRisks'))$('edRisks').value=a.risks||'';
 if($('edKpiSummary'))$('edKpiSummary').value=a.kpiSummary||'';
 if($('edKpis'))$('edKpis').value=formatKpiLines(a.kpis);
 if($('edSources'))$('edSources').value=formatSourceLines(a.sources);
 editorUpdateScoreTotal();
}

function readEditorForm(){
 const status=$('edStatus')?.value||'analyzed';
 const rawScores=Array.from({length:5},(_,i)=>($('edScore'+i)?.value||'').trim());
 const hasAnyScore=rawScores.some(Boolean);
 let scores=null;
 if(hasAnyScore){
  scores=rawScores.map((s,i)=>{
   const n=Number(s===''?0:s);
   if(!Number.isFinite(n)||n<0||n>max[i])throw Error(keys[i]+' 점수는 0~'+max[i]+' 사이로 입력하세요.');
   return Math.round(n*10)/10;
  });
 }
 return {
  status,
  analysisDate:normalizeIsoDate($('edDate')?.value||'')||'',
  basisQuarter:normalizeIsoDate($('edQuarter')?.value||'')||'',
  sector:($('edSector')?.value||'').trim(),
  scores,
  summary:($('edSummary')?.value||'').trim(),
  opinion:($('edOpinion')?.value||'').trim(),
  next:($('edNext')?.value||'').trim(),
  risks:($('edRisks')?.value||'').trim(),
  notes:Array.from({length:5},(_,i)=>($('edNote'+i)?.value||'').trim()),
  kpiSummary:($('edKpiSummary')?.value||'').trim(),
  kpis:parseKpiLines($('edKpis')?.value||''),
  sources:parseSourceLines($('edSources')?.value||'')
 };
}

function openAnalysisEditor(t,initialTab='form'){
 editorTicker=t;
 editorTab=initialTab;
 const a=getAnalysis(t);
 const latestQ=getLatestQuarterDate(t);
 const needAuth=typeof sfAuthRequired==='boolean'&&sfAuthRequired&&!(typeof sfGetAdminToken==='function'&&sfGetAdminToken());
 const shortKeys=['실적전망 (25)','사업경쟁 (20)','재무수익 (25)','밸류에이션 (20)','이벤트 (10)'];
 const authBar='<div id="edAuthBar" class="auth-inline-bar"'+(needAuth?'':' hidden')+'>'+
  '<span><b>관리자 인증</b> 저장하려면 인증키를 입력하세요:</span>'+
  '<input id="edAdminToken" type="password" placeholder="ADMIN_TOKEN" value="'+esc(typeof sfGetAdminToken==='function'?sfGetAdminToken():'')+'">'+
 '</div>';
 const html=
  '<div class="editor-tabs">'+
   '<button type="button" id="edTabForm" class="'+(initialTab==='form'?'on':'')+'" onclick="switchEditorTab(\'form\')">직접 편집</button>'+
   '<button type="button" id="edTabAi" class="'+(initialTab==='ai'?'on':'')+'" onclick="switchEditorTab(\'ai\')">AI 분석 요청 · JSON 반영</button>'+
  '</div>'+
  authBar+
  '<div id="edMsg" class="editor-msg" aria-live="polite"></div>'+
  '<div id="edPaneForm"'+(initialTab==='form'?'':' hidden')+'>'+
   '<div class="editor-grid-3">'+
    '<div class="editor-field"><label for="edStatus">분석 상태</label><select id="edStatus"><option value="analyzed">분석 완료</option><option value="unanalyzed">미분석</option></select></div>'+
    '<div class="editor-field"><label for="edDate">분석일</label><input id="edDate" type="date"></div>'+
    '<div class="editor-field"><label for="edQuarter">실적 기준 분기 '+(latestQ?'<button type="button" class="btn-ghost" style="padding:1px 6px;font-size:.7rem" onclick="$(\'edQuarter\').value=\''+latestQ+'\'">최신 적용</button>':'')+'</label><input id="edQuarter" type="text" placeholder="YYYY-MM-DD"></div>'+
   '</div>'+
   '<div class="editor-field"><label for="edSector">업종 / 섹터</label><input id="edSector" type="text" placeholder="예: 메모리 · HBM·서버 DRAM"></div>'+
   '<div style="display:flex;justify-content:space-between;align-items:center;font-size:.8rem;font-weight:700;color:var(--text-secondary)"><span>정성 평가 점수 (5개 항목)</span><b id="edScoreTotal" style="color:var(--accent);font-family:var(--font-mono)">—</b></div>'+
   '<div class="editor-scores-grid">'+shortKeys.map((lbl,i)=>'<div class="editor-score-box"><label for="edScore'+i+'">'+lbl+'</label><input id="edScore'+i+'" type="number" min="0" max="'+max[i]+'" step="0.5" oninput="editorUpdateScoreTotal()"></div>').join('')+'</div>'+
   '<div class="editor-field"><label for="edSummary">핵심 한 줄 요약</label><input id="edSummary" type="text" placeholder="종목의 투자 핵심을 한 문장으로 요약"></div>'+
   '<div class="editor-field"><label for="edOpinion">핵심 투자 의견</label><textarea id="edOpinion" rows="3" placeholder="실적 흐름, 경쟁력, 밸류에이션 종합 의견"></textarea></div>'+
   '<div class="editor-grid-2">'+
    '<div class="editor-field"><label for="edNext">다음 실적 체크포인트</label><textarea id="edNext" rows="3" placeholder="다음 분기 반드시 확인할 수치·이벤트"></textarea></div>'+
    '<div class="editor-field"><label for="edRisks">핵심 리스크</label><textarea id="edRisks" rows="3" placeholder="하방 위험 및 주의 변수"></textarea></div>'+
   '</div>'+
   '<details style="margin:6px 0 12px;border:1px solid var(--border);border-radius:10px;padding:10px 12px"><summary style="cursor:pointer;font-size:.82rem;font-weight:700;color:var(--text-secondary)">5개 항목별 평가 근거 상세 편집</summary><div style="margin-top:10px">'+
    keys.map((k,i)=>'<div class="editor-field"><label for="edNote'+i+'">'+(i+1)+'. '+k+'</label><textarea id="edNote'+i+'" rows="2"></textarea></div>').join('')+
   '</div></details>'+
   '<div class="editor-field"><label for="edKpiSummary">핵심 KPI 해석 요약</label><input id="edKpiSummary" type="text" placeholder="사업 핵심 KPI 추이 요약"></div>'+
   '<div class="editor-grid-2">'+
    '<div class="editor-field"><label for="edKpis">핵심 KPI 항목 <small style="font-weight:500">한 줄에 하나: 이름 | 값 | 메모</small></label><textarea id="edKpis" rows="3" placeholder="DRAM 매출 | 782,288 | 전사 매출의 74.8%"></textarea></div>'+
    '<div class="editor-field"><label for="edSources">출처 링크 <small style="font-weight:500">한 줄에 하나: 라벨 | https://...</small></label><textarea id="edSources" rows="3" placeholder="DART 공시 | https://dart.fss.or.kr/..."></textarea></div>'+
   '</div>'+
   '<div class="editor-actions">'+
    '<button type="button" class="btn-ghost" style="color:var(--danger)" onclick="resetAnalysisFromEditor()">미분석 초기화</button>'+
    '<div style="display:flex;gap:8px"><button type="button" onclick="modal.close()">취소</button><button type="button" id="edSaveBtn" class="btn-primary" onclick="saveAnalysisFromEditor()">D1에 저장</button></div>'+
   '</div>'+
  '</div>'+
  '<div id="edPaneAi"'+(initialTab==='ai'?'':' hidden')+'>'+
   '<div class="ai-step-card">'+
    '<h4>1단계 · GPT / Gemini용 분석 요청 프롬프트 복사</h4>'+
    '<p>최신 주가·재무·컨센서스 수치와 스탁폴리오 JSON 스키마가 포함된 프롬프트입니다. 복사해서 ChatGPT나 Gemini에 붙여넣으세요. (별도 AI API 호출 없음)</p>'+
    '<div class="editor-field" style="margin-bottom:8px"><textarea id="aiPromptArea" class="mono-area" readonly>'+esc(buildAiPrompt(t))+'</textarea></div>'+
    '<button type="button" class="btn-primary" onclick="copyTextField(\'aiPromptArea\',\'프롬프트를 복사했습니다. GPT나 Gemini에 붙여넣으세요.\')">프롬프트 복사</button>'+
   '</div>'+
   '<div class="ai-step-card">'+
    '<h4>2단계 · AI 응답 JSON 붙여넣기 → 편집 폼 자동 채우기</h4>'+
    '<p>GPT나 Gemini가 돌려준 JSON(코드블록 포함 가능)을 아래에 붙여넣으면 점수와 분석 항목이 자동으로 채워집니다. 검토 후 ‘D1에 저장’을 누르세요.</p>'+
    '<div class="editor-field" style="margin-bottom:8px"><textarea id="aiPasteArea" class="mono-area" placeholder="여기에 GPT/Gemini의 JSON 응답을 붙여넣으세요..."></textarea></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
     '<button type="button" class="btn-primary" onclick="applyAiJsonToEditor()">편집 폼에 반영하기</button>'+
     '<button type="button" onclick="copyCurrentAnalysisJson()">현재 분석 JSON 복사</button>'+
    '</div>'+
   '</div>'+
  '</div>';
 pop(autoHeading(t)+' ('+t+') 정성 분석 관리',html,true);
 populateEditorForm(a);
}

async function copyTextField(id,okText){
 const val=$(id)?.value||'';
 const msg=$('edMsg');
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(val);
  else{$(id)?.select?.();document.execCommand?.('copy');}
  if(msg){msg.className='editor-msg ok';msg.textContent=okText;}
 }catch{
  if(msg){msg.className='editor-msg err';msg.textContent='복사 권한이 없습니다. 텍스트를 직접 선택해 복사해 주세요.';}
 }
}
async function copyCurrentAnalysisJson(){
 const payload=JSON.stringify(getAnalysis(editorTicker),null,2);
 const msg=$('edMsg');
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(payload);
  if(msg){msg.className='editor-msg ok';msg.textContent='현재 분석 JSON을 복사했습니다.';}
 }catch{
  if($('aiPasteArea'))$('aiPasteArea').value=payload;
  if(msg){msg.className='editor-msg ok';msg.textContent='아래 입력창에 현재 JSON을 채워 넣었습니다.';}
 }
}
function applyAiJsonToEditor(){
 const msg=$('edMsg');
 try{
  const parsed=parseAiAnalysisJSON($('aiPasteArea')?.value||'');
  if(!parsed.basisQuarter)parsed.basisQuarter=getLatestQuarterDate(editorTicker)||'';
  populateEditorForm(parsed);
  switchEditorTab('form');
  if(msg){msg.className='editor-msg ok';msg.textContent='AI 분석 JSON을 폼에 반영했습니다. 내용을 확인한 뒤 ‘D1에 저장’을 눌러주세요.';}
 }catch(e){
  if(msg){msg.className='editor-msg err';msg.textContent='JSON 해석 실패: '+(e?.message||'형식을 확인해 주세요.');}
 }
}
async function saveAnalysisFromEditor(){
 const msg=$('edMsg'),btn=$('edSaveBtn');
 let payload;
 try{payload=readEditorForm();}
 catch(e){if(msg){msg.className='editor-msg err';msg.textContent=e.message;}return;}
 const cur=getAnalysis(editorTicker);
 const tokOverride=($('edAdminToken')?.value||'').trim()||undefined;
 if(btn)btn.disabled=true;
 if(msg){msg.className='editor-msg';msg.textContent='Cloudflare D1에 저장 중…';}
 const res=await sfSaveAnalysis(editorTicker,payload,cur.rev||undefined,tokOverride);
 if(btn)btn.disabled=false;
 if(res.ok){
  applyAnalysisScores(editorTicker);
  render();
  if(msg){msg.className='editor-msg ok';msg.textContent='D1에 저장되었습니다. PC·모바일에 동일하게 반영됩니다.';}
  setTimeout(()=>$('modal')?.close?.(),600);
 }else{
  if(res.code===401&&$('edAuthBar'))$('edAuthBar').hidden=false;
  if(msg){msg.className='editor-msg err';msg.textContent=res.error||'저장에 실패했습니다.';}
 }
}
async function resetAnalysisFromEditor(){
 if(!confirm('이 종목의 정성 분석과 점수를 미분석 상태로 초기화할까요?'))return;
 const msg=$('edMsg'),tokOverride=($('edAdminToken')?.value||'').trim()||undefined;
 const res=await sfResetAnalysis(editorTicker,tokOverride);
 if(res.ok){
  applyAnalysisScores(editorTicker);
  render();
  $('modal')?.close?.();
 }else{
  if(res.code===401&&$('edAuthBar'))$('edAuthBar').hidden=false;
  if(msg){msg.className='editor-msg err';msg.textContent=res.error||'초기화에 실패했습니다.';}
 }
}

function openAddModal(){
 searchVersion++;
 pop((kr?'국내':'미국')+' 관심종목 추가',
  '<p style="margin:0 0 10px;font-size:.86rem;color:var(--text-secondary)">종목명이나 티커로 검색해 추가하세요. 추가 시 D1 정성 분석 저장 공간이 자동 생성(미분석)되며, 시세·차트·실적은 자동 연동됩니다.</p>'+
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
  sfSaveWatch();
  if(typeof sfEnsureAnalysisSlot==='function')sfEnsureAnalysisSlot(t);
  chosen=t;$('modal').close();switchTab(false);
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
 const d=autoData.get(t),b=d?.b,a=getAnalysis(t);
 if(!d?.quarters?.length){data.push([t,autoMsg(t)]);return;}
 for(const r of d.quarters){
  const row=Array(data[0].length).fill('');
  row[0]=t;row[1]=r.date;
  for(const k of ['r','o','m',...(kr?['eps','roe']:[])])row[3+Object.keys(fields).indexOf(k)]=r[k]??'';
  if(r===d.quarters.at(-1)){
   const sc=getAnalysisScore(t);
   if(sc!=null){row[data[0].indexOf('현재 종합점수')]=sc;}
   else if(d.assessment){row[data[0].indexOf('현재 종합점수')]=d.assessment.score;}
   if(d.assessment){row[data[0].indexOf('핵심 조건 충족 수')]=d.assessment.focus.count;}
   if(a.status==='analyzed'){
    row[data[0].indexOf('기업 평가 의견')]=a.summary;
    row[data[0].indexOf('판단 근거')]=a.opinion;
    row[data[0].indexOf('다음 실적에서 볼 점')]=a.next;
   }else if(d.assessment){
    row[data[0].indexOf('판단 근거')]='실적 기반 · 매출 성장 / 수익성 개선 / 순이익 증가';
   }
   if(b){row[data[0].indexOf('추세점수')]=b.ts;row[data[0].indexOf('주가 위치')]=b.entry.label;row[data[0].findIndex(s=>s.startsWith('종가 '))]=b.price;}
  }
  row[data[0].indexOf('SEC 원문')]=autoSource(t);
  data.push(row);
 }
}
function downloadCSV(){
 const data=[['티커','회계분기','종료일',...Object.values(fields),'현재 종합점수',...keys,'최근 선행 PER','추세점수','방향','종가 '+Object.values(market).map(b=>b.at(-1).t).sort().at(-1),...trendNames,'주가 위치','눌림 거래량 점수(10)','최근 3일 평균 거래량(주)','직전 20일 평균 거래량(주)','직전 3일 평균 거래량(주)','20일선 대비(%)','60일선 대비(%)','기업 평가 의견','판단 근거','다음 실적에서 볼 점','SEC 원문','영업현금흐름 ($M)','KPI 1','값 1','KPI 2','값 2','KPI 3','값 3',...(kr?Array.from({length:6},(_,i)=>['KPI '+(i+4),'값 '+(i+4)]).flat():[]),'KPI 출처','핵심 조건 충족 수','성장 가속','수익성 개선','컨센서스','FY2027 EPS 60일 전','FY2027 EPS 30일 전','FY2027 EPS 현재','EPS 30일 변화율 (%)','EPS 60일 변화율 (%)','향후 12개월 예상 EPS 성장률 (%)']];
 for(const t of shown)if(db[t]){const a=getAnalysis(t);for(const r of db[t].rows)data.push([t,r.label,r.date,...Object.keys(fields).map(k=>typeof r[k]==='number'?+r[k].toFixed(4):r[k]),r.score??'',...(r.parts||Array(5).fill('')),r.pe??'',r.ts??'',r.direction??'',r.price??'',...(r.values?.map(v=>v.toFixed(2))||Array(trendNames.length).fill('')),r.entry?.label??'',r.dipVol?.score??'',...['recent','long','short'].map(k=>r.dipVol?.[k].toFixed(2)??''),r.entry?.gap.toFixed(2)??'',r.entry?.gap60.toFixed(2)??'',...(r.entry?[a.summary,a.opinion,a.next]:Array(3).fill('')),r.url,r.c,...exportMetrics(t,r),...(r.focus?[r.focus.count,r.focus.accel?'충족':'미충족',r.focus.improve?'충족':'미충족',r.focus.rev.name,...estimates[t].est,...[r.focus.rev.d30,r.focus.rev.d60,r.focus.expected].map(v=>typeof v==='number'?v.toFixed(2):v)]:Array(10).fill(''))]);}else autoCSV(data,t);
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
