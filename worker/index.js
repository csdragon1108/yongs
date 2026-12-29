const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const markets=['kr','us'], approved=Object.keys(BASE);
const own=(o,k)=>Object.hasOwn(o,k);
const symbol=(m,x)=>typeof x==='string' && (m==='kr'?/^[0-9][A-Z0-9]{5}$/:/^[A-Z][A-Z0-9.\-]{0,9}$/).test(x);
const day=x=>typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
const num=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e16;
const plain=x=>typeof x==='string'&&!/[<>"'&]/.test(x);
const goodUrl=x=>typeof x==='string'&&x.length<800&&/^https:\/\/[A-Za-z0-9._~:/?#[\]@!$()*+,;=%&-]+$/.test(x);
const SCORE_MAX=[25,20,25,20,10];

function safeEqual(a,b){
 if(typeof a!=='string'||typeof b!=='string'||!a.length||a.length!==b.length)return false;
 let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}

function extractToken(req){
 const auth=req.headers.get('Authorization')||'';
 if(auth.startsWith('Bearer '))return auth.slice(7).trim();
 return (req.headers.get('X-Admin-Token')||'').trim();
}

function isAuthorizedAdmin(req,url,env,privateUser){
 const token=extractToken(req);
 const secrets=[env?.ADMIN_TOKEN,env?.AUTH_TOKEN,env?.AUTOMATION_TOKEN].filter(s=>typeof s==='string'&&s.length>0);
 if(token&&secrets.some(s=>safeEqual(token,s)))return true;
 if(env?.ADMIN_TOKEN)return false;
 return privateUser&&req.headers.get('Origin')===url.origin;
}

function cleanText(v,maxLen=2000){
 if(typeof v!=='string')return '';
 return v.replace(/[<>]/g,'').replace(/\r\n/g,'\n').trim().slice(0,maxLen);
}

function normalizeDate(v){
 if(typeof v!=='string')return '';
 const s=v.trim().replaceAll('.','-').replaceAll('/','-');
 if(!s)return '';
 if(day(s))return s;
 const ym=s.match(/^(\d{4})-(\d{2})$/);
 if(ym){
  const y=+ym[1],m=+ym[2];
  if(m>=1&&m<=12)return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
 }
 return '';
}

function emptyAnalysis(){
 return {
  status:'unanalyzed',
  analysisDate:'',
  basisQuarter:'',
  sector:'',
  scores:null,
  summary:'',
  opinion:'',
  next:'',
  risks:'',
  notes:['','','','',''],
  kpiSummary:'',
  kpis:[],
  sources:[]
 };
}

function cleanAnalysis(x){
 if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid analysis payload');
 let scores=null;
 if(Array.isArray(x.scores)){
  if(x.scores.length!==5)throw Error('scores must contain 5 numbers');
  const parsed=x.scores.map((v,i)=>{
   const n=Number(v);
   if(!Number.isFinite(n)||n<0||n>SCORE_MAX[i])throw Error('Invalid score at index '+i);
   return Math.round(n*10)/10;
  });
  scores=parsed;
 }else if(x.scores!=null){
  throw Error('Invalid scores field');
 }
 const rawNotes=Array.isArray(x.notes)?x.notes:[];
 const notes=Array.from({length:5},(_,i)=>cleanText(rawNotes[i]??'',1500));
 const summary=cleanText(x.summary??'',300);
 const opinion=cleanText(x.opinion??'',4000);
 const next=cleanText(x.next??'',2000);
 const risks=cleanText(x.risks??'',2000);
 const sector=cleanText(x.sector??'',80);
 const kpiSummary=cleanText(x.kpiSummary??'',1500);
 const kpis=[];
 if(Array.isArray(x.kpis)){
  for(const item of x.kpis.slice(0,15)){
   if(!item||typeof item!=='object')continue;
   const name=cleanText(item.name??'',80);
   if(!name)continue;
   kpis.push({name,value:cleanText(String(item.value??''),60),note:cleanText(item.note??'',300)});
  }
 }
 const sources=[];
 if(Array.isArray(x.sources)){
  for(const item of x.sources.slice(0,12)){
   if(typeof item==='string'){
    const u=item.trim();
    if(goodUrl(u))sources.push({label:'출처 링크',url:u});
    continue;
   }
   if(!item||typeof item!=='object')continue;
   const u=String(item.url??'').trim();
   if(!goodUrl(u))continue;
   sources.push({label:cleanText(item.label??'출처 링크',80)||'출처 링크',url:u});
  }
 }
 const analysisDate=normalizeDate(x.analysisDate??'');
 if(x.analysisDate&&String(x.analysisDate).trim()&&!analysisDate)throw Error('Invalid analysisDate');
 const basisQuarter=normalizeDate(x.basisQuarter??'');
 if(x.basisQuarter&&String(x.basisQuarter).trim()&&!basisQuarter)throw Error('Invalid basisQuarter');
 const hasContent=Boolean(scores||summary||opinion||next||risks||notes.some(Boolean)||kpis.length);
 const status=x.status==='unanalyzed'?'unanalyzed':(x.status==='analyzed'||hasContent?'analyzed':'unanalyzed');
 return {status,analysisDate,basisQuarter,sector,scores,summary,opinion,next,risks,notes,kpiSummary,kpis,sources};
}

function watch(m,x) {
 if(!x||!Array.isArray(x.extra)||!Array.isArray(x.out)||x.extra.length>120||x.out.length>200||![...x.extra,...x.out].every(t=>symbol(m,t)))throw Error('Invalid watchlist');
 const labels=Object.create(null);
 if(x.labels&&typeof x.labels==='object'&&!Array.isArray(x.labels))for(const t of x.extra)if(own(x.labels,t)&&typeof x.labels[t]==='string')labels[t]=x.labels[t].replace(/[^가-힣ㄱ-ㅎa-zA-Z0-9 .()_-]/g,'').trim().slice(0,60);
 return {extra:[...new Set(x.extra)],out:[...new Set(x.out)],labels};
}
async function list(db){
 const {results}=await db.prepare('SELECT market,data,rev FROM watchlists').all();
 return Object.fromEntries(results.map(r=>[r.market,{...JSON.parse(r.data),rev:r.rev}]));
}
async function loadAnalyses(db,m,strict=false){
 try{
  const {results}=await db.prepare('SELECT ticker,status,analysis_date,basis_quarter,data,rev,updated_at FROM analyses WHERE market=?').bind(m).all();
  return Object.fromEntries(results.map(r=>{
   const parsed=JSON.parse(r.data||'{}');
   return [r.ticker,{...emptyAnalysis(),...parsed,status:r.status||parsed.status||'unanalyzed',analysisDate:r.analysis_date??parsed.analysisDate??'',basisQuarter:r.basis_quarter??parsed.basisQuarter??'',rev:r.rev,updatedAt:r.updated_at||''}];
  }));
 }catch(e){if(strict)throw e;return {};}
}
async function ensureAnalysisSlots(db,m,tickers){
 if(!tickers.length)return;
 const now=new Date().toISOString();
 const blank=JSON.stringify(emptyAnalysis());
 try{
  await db.batch(tickers.map(t=>db.prepare('INSERT OR IGNORE INTO analyses (market,ticker,status,analysis_date,basis_quarter,data,rev,updated_at) VALUES (?,?,?,?,?,?,1,?)').bind(m,t,'unanalyzed','','',blank,now)));
 }catch{}
}
const active=(m,w)=>[...new Set([...BASE[m].list,...(w?.extra||[])])].filter(t=>!(w?.out||[]).includes(t));
async function overview(db,w){
 const {results}=await db.prepare('SELECT market,ticker,kind,MAX(date) AS latest FROM snapshots GROUP BY market,ticker,kind').all();
 return Object.fromEntries(markets.map(m=>[m,{listSynced:!!w[m],tickers:active(m,w[m]).map(t=>{
  const base=BASE[m].known[t], ownRows=results.filter(r=>r.market===m&&r.ticker===t);
  return {ticker:t,hasAnalysis:!!base,lastBar:[base?.t,ownRows.find(x=>x.kind==='bar')?.latest].filter(Boolean).sort().at(-1)||null,lastQuarter:[base?.q,ownRows.find(x=>x.kind==='quarter')?.latest].filter(Boolean).sort().at(-1)||null};
 })}]));
}
async function body(req){
 const r=req.body?.getReader(); if(!r)throw Error('Missing body');
 let len=0,part=[];while(true){const {value,done}=await r.read();if(done)break;len+=value.byteLength;if(len>96000){await r.cancel();throw Error('Request is too large');}part.push(value);}
 const bytes=new Uint8Array(len);let p=0;for(const v of part){bytes.set(v,p);p+=v.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
function rows(m,t,x){
 const keys=BASE[m].known[t]?.keys; if(!keys||!Array.isArray(x.rows)||x.rows.length!==5)throw Error('Provide 5 verified quarters for an analyzed ticker');
 const clean=x.rows.map(r=>{
   const row={};for(const k of keys){
    const v=r[k];
    if(k==='date'){if(!day(v))throw Error('Invalid quarter date');}
    else if(k==='label'){if(!plain(v)||v.length>30)throw Error('Invalid quarter label');}
    else if(k==='url'){if(!goodUrl(v))throw Error('Invalid official filing link');}
    else if(v!==null&&!num(v))throw Error('Invalid field: '+k);
    row[k]=v;
   }
   for(const k of ['r','p','g','o','c','eps'])if(!num(row[k]))throw Error('Missing core quarter field');
   return row;
 });
 if(clean.at(-1).date!==x.date||clean.some((v,i)=>i&&v.date<=clean[i-1].date))throw Error('Quarter dates must ascend');
 const rel=String(x.released||'');if(!day(rel)||rel<x.date)throw Error('Invalid release date');
 const out={rows:clean,released:rel,source:x.source};
 if(x.metrics!=null){
   if(!Array.isArray(x.metrics)||x.metrics.length>15)throw Error('Invalid KPI');
   out.metrics=x.metrics.map(k=>{
     if(!Array.isArray(k)||k.length!==3||!plain(k[0])||k[0].length>70||!['usd','pct','count','pp','ratio','krw','num'].includes(k[1])||!Array.isArray(k[2])||k[2].length!==5||!k[2].every(y=>y===null||num(y)))throw Error('Invalid KPI');
     return k;
   });
 }
 return out;
}
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname==='/'?'/index.html':url.pathname;
 const openAccess=env?.ALLOW_OPEN_ACCESS==='1'||env?.ALLOW_OPEN_ACCESS===true;
 const tokenMatch=!!(env?.AUTH_TOKEN&&safeEqual(extractToken(request),env.AUTH_TOKEN));
 const adminTokenMatch=!!(env?.ADMIN_TOKEN&&safeEqual(extractToken(request),env.ADMIN_TOKEN));
 const privateUser=openAccess||!!request.headers.get('oai-authenticated-user-id')||tokenMatch||adminTokenMatch;
 // Browser mutations require exact same-origin; management API mutations require admin auth.
 const userWrite=privateUser&&request.headers.get('Origin')===url.origin;
 try{
  if(path==='/api/company'&&request.method==='GET')return privateUser?companyData(url):json({},401);
  if(path==='/api/fundamentals'&&request.method==='GET')return privateUser?fundamentalsData(url):json({},401);
  if(path==='/api/quotes'&&request.method==='GET')return privateUser?quotes(url):json({},401);
  if(path==='/api/bars'&&request.method==='GET')return privateUser?barsData(url):json({},401);
  if(path==='/api/search'&&request.method==='GET')return privateUser?searchStocks(url):json({},401);
  if(path==='/api/snapshot'&&request.method==='GET'){
   if(!privateUser)return json({error:'Sign in to view the synchronized list'},401);
   const m=url.searchParams.get('market');if(!markets.includes(m))return json({error:'Invalid market'},400);
   const w=await list(env.DB);
   const analyses=await loadAnalyses(env.DB,m,true);
   const base={lists:w,analyses,authRequired:Boolean(env?.ADMIN_TOKEN)};
   // Lightweight cross-device check: no history-table read on idle tabs.
   if(url.searchParams.get('scope')==='lists')return json(base);
   const {results}=await env.DB.prepare('SELECT ticker,kind,date,data FROM snapshots WHERE market=? AND (kind=\'quarter\' OR date>=?) ORDER BY date').bind(m,new Date(Date.now()-370*86400000).toISOString().slice(0,10)).all();
   return json({...base,snapshots:results.map(r=>({...r,data:JSON.parse(r.data)}))});
  }
  if(path==='/api/analysis/verify'&&request.method==='POST'){
   if(!isAuthorizedAdmin(request,url,env,privateUser))return json({ok:false,error:'인증키가 올바르지 않습니다.',authRequired:Boolean(env?.ADMIN_TOKEN)},401);
   return json({ok:true,authRequired:Boolean(env?.ADMIN_TOKEN)});
  }
  if(path==='/api/analysis/ensure'&&request.method==='POST'){
   if(!userWrite&&!isAuthorizedAdmin(request,url,env,privateUser))return json({error:'Unauthorized'},401);
   if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid content type'},400);
   const x=await body(request);
   const m=x.market,t=String(x.ticker||'').trim().toUpperCase();
   if(!markets.includes(m)||!symbol(m,t))return json({error:'Invalid symbol'},400);
   await ensureAnalysisSlots(env.DB,m,[t]);
   const all=await loadAnalyses(env.DB,m);
   return json({ok:true,market:m,ticker:t,analysis:all[t]||emptyAnalysis()});
  }
  if(path==='/api/analysis'){
   if(request.method==='GET'){
    if(!privateUser)return json({error:'Unauthorized'},401);
    const m=url.searchParams.get('market');
    if(!markets.includes(m))return json({error:'Invalid market'},400);
    const all=await loadAnalyses(env.DB,m);
    const t=(url.searchParams.get('ticker')||'').trim().toUpperCase();
    if(t){
     if(!symbol(m,t))return json({error:'Invalid ticker'},400);
     return json({market:m,ticker:t,analysis:all[t]||null,authRequired:Boolean(env?.ADMIN_TOKEN)});
    }
    return json({market:m,analyses:all,authRequired:Boolean(env?.ADMIN_TOKEN)});
   }
   if(request.method==='PUT'||request.method==='POST'){
    if(!isAuthorizedAdmin(request,url,env,privateUser))return json({error:'관리자 인증이 필요합니다.',authRequired:Boolean(env?.ADMIN_TOKEN)},401);
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON body required'},400);
    const x=await body(request);
    const m=x.market,t=String(x.ticker||'').trim().toUpperCase();
    if(!markets.includes(m)||!symbol(m,t))return json({error:'Invalid market or ticker'},400);
    const payload=cleanAnalysis(x.analysis&&typeof x.analysis==='object'?x.analysis:x);
    const now=new Date().toISOString();
    const dataStr=JSON.stringify(payload);
    if(Number.isSafeInteger(x.expectedRev)&&x.expectedRev>=1){
     const upd=await env.DB.prepare('UPDATE analyses SET status=?,analysis_date=?,basis_quarter=?,data=?,rev=rev+1,updated_at=? WHERE market=? AND ticker=? AND rev=?').bind(payload.status,payload.analysisDate,payload.basisQuarter,dataStr,now,m,t,x.expectedRev).run();
     if(!upd.meta.changes){
      const existing=await loadAnalyses(env.DB,m);
      if(existing[t])return json({error:'다른 기기에서 먼저 수정되었습니다. 최신 내용을 확인해 주세요.',analysis:existing[t]},409);
      await env.DB.prepare('INSERT INTO analyses (market,ticker,status,analysis_date,basis_quarter,data,rev,updated_at) VALUES (?,?,?,?,?,?,1,?)').bind(m,t,payload.status,payload.analysisDate,payload.basisQuarter,dataStr,now).run();
     }
    }else{
     await env.DB.prepare('INSERT INTO analyses (market,ticker,status,analysis_date,basis_quarter,data,rev,updated_at) VALUES (?,?,?,?,?,?,1,?) ON CONFLICT(market,ticker) DO UPDATE SET status=excluded.status,analysis_date=excluded.analysis_date,basis_quarter=excluded.basis_quarter,data=excluded.data,rev=analyses.rev+1,updated_at=excluded.updated_at').bind(m,t,payload.status,payload.analysisDate,payload.basisQuarter,dataStr,now).run();
    }
    const latest=(await loadAnalyses(env.DB,m))[t];
    return json({ok:true,market:m,ticker:t,analysis:latest});
   }
   if(request.method==='DELETE'){
    if(!isAuthorizedAdmin(request,url,env,privateUser))return json({error:'관리자 인증이 필요합니다.',authRequired:Boolean(env?.ADMIN_TOKEN)},401);
    const m=url.searchParams.get('market'),t=(url.searchParams.get('ticker')||'').trim().toUpperCase();
    if(!markets.includes(m)||!symbol(m,t))return json({error:'Invalid market or ticker'},400);
    if(url.searchParams.get('mode')==='reset'){
     const blank=emptyAnalysis(),now=new Date().toISOString();
     await env.DB.prepare('INSERT INTO analyses (market,ticker,status,analysis_date,basis_quarter,data,rev,updated_at) VALUES (?,?,?,?,?,?,1,?) ON CONFLICT(market,ticker) DO UPDATE SET status=excluded.status,analysis_date=excluded.analysis_date,basis_quarter=excluded.basis_quarter,data=excluded.data,rev=analyses.rev+1,updated_at=excluded.updated_at').bind(m,t,'unanalyzed','','',JSON.stringify(blank),now).run();
     const latest=(await loadAnalyses(env.DB,m))[t];
     return json({ok:true,market:m,ticker:t,analysis:latest});
    }
    await env.DB.prepare('DELETE FROM analyses WHERE market=? AND ticker=?').bind(m,t).run();
    return json({ok:true,market:m,ticker:t,deleted:true});
   }
   return json({error:'Method not allowed'},405);
  }
  if(path==='/api/watch'&&request.method==='POST'){
    if(!userWrite||!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Sign in to update the list'},403);
    const x=await body(request);
    if(x.mode==='import'){
     const cleaned={};
     const stmts=markets.filter(m=>own(x.lists||{},m)).map(m=>{cleaned[m]=watch(m,x.lists[m]);return env.DB.prepare('INSERT OR IGNORE INTO watchlists (market,data,rev) VALUES (?,?,1)').bind(m,JSON.stringify(cleaned[m]));});
     if(stmts.length)await env.DB.batch(stmts);
     for(const [m,w] of Object.entries(cleaned))if(w.extra.length)await ensureAnalysisSlots(env.DB,m,w.extra);
     return json({lists:await list(env.DB)});
    }
    if(x.mode==='save'&&markets.includes(x.market)&&Number.isSafeInteger(x.rev)&&x.rev>=1){
     const cleaned=watch(x.market,x.list);
     const result=await env.DB.prepare('UPDATE watchlists SET data=?,rev=rev+1 WHERE market=? AND rev=?').bind(JSON.stringify(cleaned),x.market,x.rev).run();
     if(result.meta.changes&&cleaned.extra.length)await ensureAnalysisSlots(env.DB,x.market,cleaned.extra);
     return json({lists:await list(env.DB),analyses:await loadAnalyses(env.DB,x.market)},result.meta.changes?200:409);
    }
    return json({error:'Invalid watchlist request'},400);
  }
  if(path==='/api/automation'){
   if(env?.AUTOMATION_TOKEN){
    if(!safeEqual(extractToken(request),env.AUTOMATION_TOKEN))return json({error:'Unauthorized'},401);
   }else if(request.headers.has('Origin')||request.headers.has('Sec-Fetch-Site'))return json({error:'Service requests only'},403);
   const w=await list(env.DB);
   if(request.method==='GET')return json({markets:await overview(env.DB,w)});
   if(request.method==='POST'&&request.headers.get('Content-Type')?.startsWith('application/json')){
    const x=await body(request);
    if(!Array.isArray(x.records)||x.records.length>100)return json({error:'Invalid records'},400);
    const pending=[];
    for(const k of x.records){
     const m=k.market,t=k.ticker,d=k.date,kind=k.kind;
     const base=markets.includes(m)&&symbol(m,t)?BASE[m].known[t]:null;
     if(!base||!active(m,w[m]).includes(t)||!day(d)||d>new Date().toISOString().slice(0,10)||!goodUrl(k.source))throw Error('Ticker is not active/analyzed, or date/source is invalid');
     let data;
     if(kind==='bar'){
      if(d<=base.t)continue;
      if(![k.c,k.h,k.l,k.v].every(num)||!(k.h>=k.c&&k.c>=k.l&&k.l>0&&k.v>=0))throw Error('Invalid daily bar');
      data={t:d,c:k.c,h:k.h,l:k.l,v:k.v,source:k.source};
     }else if(kind==='quarter'){if(d<=base.q)continue;data=rows(m,t,k);}
     else throw Error('Unknown record kind');
     pending.push([m,t,kind,d,JSON.stringify(data)]);
    }
    if(x.dryRun===true)return json({validated:pending.length,written:0});
    if(pending.length)await env.DB.batch(pending.map(a=>env.DB.prepare('INSERT INTO snapshots(market,ticker,kind,date,data) VALUES(?,?,?,?,?) ON CONFLICT(market,ticker,kind,date) DO UPDATE SET data=excluded.data').bind(...a)));
    return json({accepted:pending.length,markets:await overview(env.DB,w)});
   }
   return json({error:'Method not allowed'},405);
  }
  if(request.method==='GET'||request.method==='HEAD'){
   const png=path.endsWith('.png'),manifest=path.endsWith('.webmanifest');
   const contentType=png?'image/png':manifest?'application/manifest+json; charset=utf-8':path.endsWith('.js')?'text/javascript; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8';
   if(own(ASSETS,path)){
    return new Response(request.method==='HEAD'?null:png?Uint8Array.from(atob(ASSETS[path]),c=>c.charCodeAt(0)):ASSETS[path],{headers:{'Content-Type':contentType,'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff'}});
   }
   if(env?.ASSETS?.fetch){
    const assetReq=new Request(new URL(path,url.origin),request);
    const res=await env.ASSETS.fetch(assetReq);
    if(res.status!==404)return res;
   }
   if(env?.STATIC_BASE_URL&&/^\/(index|pullback|indices|backtest-kr|backtest-us)\.html$|^\/styles\.css$|^\/(app|data|business|heat-data|research|sync)\.js$|^\/manifest\.webmanifest$|^\/stockfolio-icon-(48|180|192|512)\.png$/.test(path)){
    const upstream=await fetch(env.STATIC_BASE_URL.replace(/\/+$/,'')+path,{cf:{cacheTtl:120,cacheEverything:true}});
    if(upstream.ok){
     return new Response(request.method==='HEAD'?null:upstream.body,{status:200,headers:{'Content-Type':contentType,'Cache-Control':'public, max-age=120','X-Content-Type-Options':'nosniff'}});
    }
   }
  }
  return json({error:'Not found'},404);
 }catch(e){return json({error:e instanceof Error && !/D1_|SQLITE|binding|undefined/.test(e.message) ? e.message : 'Storage unavailable'},400);}
}};
const usCandidates=t=>[t+'.O',t+'.K',t+'.N',t+'.A',t];
const parseNum=x=>{const n=Number(String(x??'').replaceAll(',',''));return num(n)?n:null;};
const parseFormattedNum=x=>{const s=String(x??'').replace(/[,%배원$\s]/g,'');if(!s||s==='N/A'||s==='-')return null;const n=Number(s);return num(n)?n:null;};
function parseOverMarket(q){
 const om=q?.overMarketPriceInfo;
 if(!om)return null;
 const price=parseNum(om.overPrice);
 if(!price||price<=0)return null;
 const change=parseFloat(om.fluctuationsRatio);
 return {
  price,
  change:num(change)?change:null,
  at:typeof om.localTradedAt==='string'?om.localTradedAt:null,
  session:typeof om.tradingSessionType==='string'?om.tradingSessionType:null,
  status:typeof om.overMarketStatus==='string'?om.overMarketStatus:null
 };
}
async function fetchNaverQuotes(domestic,tickers){
 const datas=[];
 const step=domestic?20:10;
 for(let i=0;i<tickers.length;i+=step){
  const part=tickers.slice(i,i+step);
  const codes=domestic?part:part.flatMap(usCandidates);
  const endpoint='https://polling.finance.naver.com/api/realtime/'+(domestic?'domestic':'worldstock')+'/stock/'+codes.join(',');
  const response=await fetch(endpoint,{signal:AbortSignal.timeout(8500)});
  if(!response.ok)throw Error('quotes '+response.status);
  const data=await response.json();
  if(Array.isArray(data?.datas))datas.push(...data.datas);
 }
 return datas;
}
async function quotes(url){
 const m=url.searchParams.get('market'), tickers=[...new Set((url.searchParams.get('symbols')||'').split(',').filter(Boolean))];
 if(!markets.includes(m)||!tickers.length||tickers.length>20||!tickers.every(t=>symbol(m,t)))return json({error:'Invalid symbols'},400);
 const domestic=m==='kr';
 try{
  const datas=await fetchNaverQuotes(domestic,tickers),seen=new Set(),rows=[];
  for(const q of datas){
   const t=domestic?q.itemCode:q.symbolCode;
   if(!tickers.includes(t)||seen.has(t))continue;
   const price=parseNum(q.closePrice), change=parseFloat(q.fluctuationsRatio);
   if(!price||price<=0||!Number.isFinite(Date.parse(q.localTradedAt)))continue;
   seen.add(t);
   const high=parseNum(q.highPrice),low=parseNum(q.lowPrice),volume=parseNum(q.accumulatedTradingVolume);
   const over=parseOverMarket(q);
   rows.push({t,reuters:q.reutersCode||t,price,change:num(change)?change:null,at:q.localTradedAt,status:q.marketStatus,high,low,volume,...(over?{over}:{})});
  }
  return json({rows});
 }catch{return json({error:'Quotes unavailable'},502)}
}

// On-demand recent daily bars sync so built-in and added tickers never drift past live quotes.
const barsCache=new Map();
async function barsData(url){
 const m=url.searchParams.get('market'), tickers=[...new Set((url.searchParams.get('symbols')||'').split(',').filter(Boolean))];
 const sinceParam=url.searchParams.get('since')||'';
 if(!markets.includes(m)||!tickers.length||tickers.length>20||!tickers.every(t=>symbol(m,t)))return json({error:'Invalid symbols'},400);
 if(sinceParam&&!day(sinceParam))return json({error:'Invalid since date'},400);
 const kr=m==='kr';
 const dt=ms=>new Date(ms).toISOString().slice(0,10).replaceAll('-','');
 const now=Date.now(),from=sinceParam?sinceParam.replaceAll('-',''):dt(now-45*86400000),to=dt(now+86400000);
 const out={};
 const missing=[];
 for(const t of tickers){
  const key=m+':'+t+':'+from;
  const cached=barsCache.get(key);
  if(cached&&now-cached.ts<300000)out[t]=cached.bars;
  else missing.push(t);
 }
 if(!missing.length)return json({bars:out});
 try{
  const meta=new Map();
  const qDatas=await fetchNaverQuotes(kr,missing).catch(()=>[]);
  for(const q of qDatas){
   const t=kr?q.itemCode:q.symbolCode;
   if(missing.includes(t)&&!meta.has(t))meta.set(t,{id:kr?t:q.reutersCode,at:(q.localTradedAt||'').slice(0,10),status:q.marketStatus});
  }
  await Promise.all(missing.map(async t=>{
   const info=meta.get(t);
   const id=kr?t:info?.id;
   if(!id){out[t]=[];return;}
   const chart='https://api.stock.naver.com/chart/'+(kr?'domestic':'foreign')+'/item/'+id+'/day?startDateTime='+from+'&endDateTime='+to;
   try{
    const r=await fetch(chart,{signal:AbortSignal.timeout(8500)});
    if(!r.ok){out[t]=[];return;}
    const daily=await r.json(),bars=[];
    const maxDate=info?.at||new Date(now+86400000).toISOString().slice(0,10);
    for(const x of Array.isArray(daily)?daily:[]){
     const d=String(x.localDate).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
     if(!day(d)||d>maxDate||(d===info?.at&&info?.status==='OPEN'))continue;
     const c=x.closePrice,h=x.highPrice,l=x.lowPrice,v=x.accumulatedTradingVolume;
     if([c,h,l,v].every(n=>num(n)&&n>0)&&l<=c&&c<=h)bars.push({t:d,c,h,l,v});
    }
    bars.sort((a,b)=>a.t.localeCompare(b.t));
    out[t]=bars;
    barsCache.set(m+':'+t+':'+from,{ts:now,bars});
   }catch{out[t]=[];}
  }));
  return json({bars:out});
 }catch{return json({error:'Bars unavailable'},502);}
}

// Verifiable latest financials & consensus sync (separate from qualitative analysis; never overwrites opinions)
const fundamentalsCache=new Map();
function keyToQuarterDate(raw){
 const s=String(raw||'').replaceAll('.','').replaceAll('-','');
 if(/^\d{8}$/.test(s)){
  const d=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8);
  return day(d)?d:'';
 }
 if(/^\d{6}$/.test(s)){
  const y=+s.slice(0,4),m=+s.slice(4,6);
  if(m>=1&&m<=12)return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
 }
 return '';
}
function extractFinanceTable(fi,fields,isConsensusFlag){
 const out=[];
 if(!fi||!Array.isArray(fi.trTitleList)||!Array.isArray(fi.rowList))return out;
 for(const p of fi.trTitleList){
  if(p.isConsensus!==isConsensusFlag)continue;
  const date=keyToQuarterDate(p.key);
  if(!date)continue;
  const row={date,label:date.slice(0,7).replace('-','.'),isConsensus:isConsensusFlag==='Y'};
  for(const [k,title] of Object.entries(fields)){
   const v=fi.rowList.find(r=>r.title===title)?.columns?.[p.key]?.value;
   row[k]=parseFormattedNum(v);
  }
  if(Object.keys(fields).some(k=>row[k]!=null))out.push(row);
 }
 out.sort((a,b)=>a.date.localeCompare(b.date));
 return out;
}
async function fundamentalsData(url){
 const m=url.searchParams.get('market'),t=(url.searchParams.get('ticker')||'').trim().toUpperCase(),kr=m==='kr';
 if(!markets.includes(m)||!symbol(m,t))return json({error:'Invalid symbol'},400);
 const cacheKey=m+':'+t,now=Date.now();
 const cached=fundamentalsCache.get(cacheKey);
 if(cached&&now-cached.ts<300000)return json(cached.payload);
 const getJson=async u=>{
  const r=await fetch(u,{signal:AbortSignal.timeout(7500)});
  if(!r.ok)return null;
  return r.json().catch(()=>null);
 };
 try{
  let id=t;
  if(!kr){
   const q=await getJson('https://polling.finance.naver.com/api/realtime/worldstock/stock/'+usCandidates(t).join(','));
   id=q?.datas?.find(x=>x.symbolCode===t)?.reutersCode||'';
   if(!id)return json({error:'Unknown ticker'},404);
  }
  const base=(kr?'https://m.stock.naver.com/api/stock/':'https://api.stock.naver.com/stock/')+id;
  const [qRes,aRes,intRes,basicRes]=await Promise.all([
   getJson(base+'/finance/quarter'),
   getJson(base+'/finance/annual'),
   getJson(base+'/integration'),
   kr?Promise.resolve(null):getJson(base+'/basic')
  ]);
  const qFi=kr?qRes?.financeInfo:qRes;
  const aFi=kr?aRes?.financeInfo:aRes;
  const qFields=kr?{r:'매출액',o:'영업이익',m:'영업이익률',n:'당기순이익',eps:'EPS',roe:'ROE',debt:'부채비율',per:'PER',pbr:'PBR'}:{r:'매출액',ebit:'EBIT',ebitda:'EBITDA',n:'당기순이익',roa:'ROA',pbr:'PBR'};
  const aFields=kr?{r:'매출액',o:'영업이익',m:'영업이익률',eps:'EPS',per:'PER'}:{r:'매출액',ebit:'EBIT',n:'당기순이익',per:'PER'};
  const quarters=extractFinanceTable(qFi,qFields,'N').slice(-5);
  const nextQuarterEst=extractFinanceTable(qFi,qFields,'Y')[0]||null;
  const annualActual=extractFinanceTable(aFi,aFields,'N').slice(-2);
  const annualEst=extractFinanceTable(aFi,aFields,'Y').slice(0,2);
  const infoList=kr?(intRes?.totalInfos||[]):(basicRes?.stockItemTotalInfos||[]);
  const pickInfo=code=>parseFormattedNum(infoList.find(x=>x.code===code)?.value);
  const ci=intRes?.consensusInfo||null;
  const consensus={
   updatedAt:typeof ci?.createDate==='string'?normalizeDate(ci.createDate):'',
   recommMean:parseFormattedNum(ci?.recommMean),
   priceTargetMean:parseFormattedNum(ci?.priceTargetMean),
   priceTargetHigh:parseFormattedNum(ci?.priceTargetHigh),
   priceTargetLow:parseFormattedNum(ci?.priceTargetLow),
   forwardPER:kr?pickInfo('cnsPer'):null,
   forwardEPS:kr?pickInfo('cnsEps'):null,
   trailingPER:pickInfo('per'),
   trailingEPS:pickInfo('eps'),
   pbr:pickInfo('pbr')
  };
  const payload={
   market:m,
   ticker:t,
   fetchedAt:new Date(now).toISOString(),
   latestQuarter:quarters.at(-1)?.date||'',
   quarters,
   nextQuarterEst,
   annual:[...annualActual,...annualEst],
   consensus,
   sourceUrl:kr?'https://m.stock.naver.com/domestic/stock/'+t+'/finance/quarter':'https://m.stock.naver.com/worldstock/stock/'+id+'/finance/quarter'
  };
  fundamentalsCache.set(cacheKey,{ts:now,payload});
  return json(payload);
 }catch{return json({error:'Fundamentals unavailable'},502);}
}

async function searchStocks(url){
 const m=url.searchParams.get('market'), q=(url.searchParams.get('q')||'').trim();
 if(!markets.includes(m)||!q||q.length>40)return json({items:[]});
 try{
  const r=await fetch('https://ac.stock.naver.com/ac?q='+encodeURIComponent(q)+'&target=stock',{signal:AbortSignal.timeout(6000)});
  if(!r.ok)return json({items:[]});
  const data=await r.json();
  const nation=m==='kr'?'KOR':'USA';
  const items=(Array.isArray(data?.items)?data.items:[])
   .filter(x=>x.nationCode===nation&&symbol(m,x.code))
   .slice(0,12)
   .map(x=>({code:x.code,name:String(x.name||'').slice(0,60),exchange:String(x.typeName||x.typeCode||'').slice(0,24),reutersCode:x.reutersCode||x.code}));
  return json({items});
 }catch{return json({items:[]});}
}

// On-demand company data. Keep analyst ratings and stored filing snapshots separate.
async function companyData(url){
 const m=url.searchParams.get('market'),t=url.searchParams.get('ticker'),kr=m==='kr'
 if(!markets.includes(m)||!symbol(m,t))return json({error:'Invalid symbol'},400)
 const request=async url=>{
  const r=await fetch(url,{signal:AbortSignal.timeout(8500)})
  if(!r.ok){console.warn('Company data response',new URL(url).hostname,r.status);throw Error('source')}
  return r.json()
 }
 try{
  let id=t
  if(!kr){
   const codes=usCandidates(t)
   const info=await request('https://polling.finance.naver.com/api/realtime/worldstock/stock/'+codes.join(','))
   id=info.datas.find(x=>x.symbolCode===t&&codes.includes(x.reutersCode))?.reutersCode
   if(!id)return json({error:'Unknown ticker'},404)
  }
  const base=(kr?'https://m.stock.naver.com/api/stock/':'https://api.stock.naver.com/stock/')+id
  let info=await request(base+'/basic').catch(()=>null)
  if(!info&&kr){const quote=await request('https://polling.finance.naver.com/api/realtime/domestic/stock/'+t);info=quote.datas.find(x=>x.itemCode===t);if(info)info.stockEndType??='stock'}
  if(!info)return json({error:'Company data unavailable'},502)
  const securityType=info.stockEndType||'stock'
  if((kr?info.itemCode:info.symbolCode)!==t||!['stock','etf','etn'].includes(securityType))return json({error:'Unsupported security'},404)
  const dt=ms=>new Date(ms).toISOString().slice(0,10).replaceAll('-','')
  const now=Date.now(),from=dt(now-2192*86400000),to=dt(now+86400000)
  const chart='https://api.stock.naver.com/chart/'+(kr?'domestic':'foreign')+'/item/'+id+'/day?startDateTime='+from+'&endDateTime='+to
  const [f,daily]=await Promise.all([securityType==='stock'?request(base+'/finance/quarter').catch(()=>null):Promise.resolve(null),request(chart).catch(()=>null)])
  const data=kr?f?.financeInfo:f
  const fields=kr?{r:'매출액',o:'영업이익',m:'영업이익률',n:'당기순이익',eps:'EPS',roe:'ROE',debt:'부채비율',per:'PER',pbr:'PBR'}:{r:'매출액',ebit:'EBIT',ebitda:'EBITDA',n:'당기순이익',roa:'ROA',pbr:'PBR'}
  const quarters=[]
  if((kr?data?.itemCode===t:data?.unit?.startsWith('USD'))&&Array.isArray(data.trTitleList)&&Array.isArray(data.rowList)){
   for(const p of data.trTitleList){
    const date=String(p.key).replaceAll('.','')
    if(p.isConsensus!=='N'||!/^\d{6}(\d{2})?$/.test(date)||date>to)continue
    const row={date:date.slice(0,4)+'.'+date.slice(4,6)}
    for(const [key,title] of Object.entries(fields)){
     const v=data.rowList.find(r=>r.title===title)?.columns?.[p.key]?.value
     const s=String(v??'').replace(/[,%\s]/g,'')
     row[key]=s&&num(Number(s))?Number(s):null
    }
    if(Object.keys(fields).some(k=>num(row[k])))quarters.push(row)
   }
  }
  quarters.sort((a,b)=>a.date.localeCompare(b.date))
  const bars=[]
  for(const x of Array.isArray(daily)?daily:[]){
   const d=String(x.localDate).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')
   if(!day(d)||d>(info.localTradedAt||'').slice(0,10)||d===info.localTradedAt.slice(0,10)&&info.marketStatus==='OPEN')continue
   const c=x.closePrice,h=x.highPrice,l=x.lowPrice,v=x.accumulatedTradingVolume
   if([c,h,l,v].every(n=>num(n)&&n>0)&&l<=c&&c<=h)bars.push({t:d,c,h,l,v})
  }
  bars.sort((a,b)=>a.t.localeCompare(b.t))
  const name=String((kr?info.stockName:info.stockNameEng)||info.stockName||t).replace(/[<>"'&]/g,x=>x==='&'?'＆':'').slice(0,80)
  return json({t,id,name,securityType,quarters:quarters.slice(-5),bars})
 }catch(e){console.warn('Company fetch failed',e.name,e.message.slice(0,110));return json({error:'Company data unavailable'},502)}
}
