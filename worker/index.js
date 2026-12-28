const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const markets=['kr','us'], approved=Object.keys(BASE);
const own=(o,k)=>Object.hasOwn(o,k);
const symbol=(m,x)=>typeof x==='string' && (m==='kr'?/^[0-9][A-Z0-9]{5}$/:/^[A-Z][A-Z0-9.\-]{0,9}$/).test(x);
const day=x=>typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
const num=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e16;
const plain=x=>typeof x==='string'&&!/[<>"'&]/.test(x);
const goodUrl=x=>typeof x==='string'&&x.length<800&&/^https:\/\/[A-Za-z0-9._~:/?#[\]@!$()*+,;=%&-]+$/.test(x);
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
 const tokenMatch=!!(env?.AUTH_TOKEN&&request.headers.get('Authorization')==='Bearer '+env.AUTH_TOKEN);
 const privateUser=openAccess||!!request.headers.get('oai-authenticated-user-id')||tokenMatch;
 // The service route is reachable only through this owner-private Site's platform gate (or AUTOMATION_TOKEN).
 // A browser never receives the service token; browser mutations require exact same-origin.
 const userWrite=privateUser&&request.headers.get('Origin')===url.origin;
 try{
  if(path==='/api/company'&&request.method==='GET')return privateUser?companyData(url):json({},401);
  if(path==='/api/quotes'&&request.method==='GET')return privateUser?quotes(url):json({},401);
  if(path==='/api/bars'&&request.method==='GET')return privateUser?barsData(url):json({},401);
  if(path==='/api/search'&&request.method==='GET')return privateUser?searchStocks(url):json({},401);
  if(path==='/api/snapshot'&&request.method==='GET'){
   if(!privateUser)return json({error:'Sign in to view the synchronized list'},401);
   const m=url.searchParams.get('market');if(!markets.includes(m))return json({error:'Invalid market'},400);
   const w=await list(env.DB);
   const {results}=await env.DB.prepare('SELECT ticker,kind,date,data FROM snapshots WHERE market=? AND (kind=\'quarter\' OR date>=?) ORDER BY date').bind(m,new Date(Date.now()-370*86400000).toISOString().slice(0,10)).all();
   return json({lists:w,snapshots:results.map(r=>({...r,data:JSON.parse(r.data)}))});
  }
  if(path==='/api/watch'&&request.method==='POST'){
    if(!userWrite||!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Sign in to update the list'},403);
    const x=await body(request);
    if(x.mode==='import'){
     const stmts=markets.filter(m=>own(x.lists||{},m)).map(m=>env.DB.prepare('INSERT OR IGNORE INTO watchlists (market,data,rev) VALUES (?,?,1)').bind(m,JSON.stringify(watch(m,x.lists[m]))));
     if(stmts.length)await env.DB.batch(stmts);
     return json({lists:await list(env.DB)});
    }
    if(x.mode==='save'&&markets.includes(x.market)&&Number.isSafeInteger(x.rev)&&x.rev>=1){
     const result=await env.DB.prepare('UPDATE watchlists SET data=?,rev=rev+1 WHERE market=? AND rev=?').bind(JSON.stringify(watch(x.market,x.list)),x.market,x.rev).run();
     return json({lists:await list(env.DB)},result.meta.changes?200:409);
    }
    return json({error:'Invalid watchlist request'},400);
  }
  if(path==='/api/automation'){
   if(env?.AUTOMATION_TOKEN){
    if(request.headers.get('Authorization')!=='Bearer '+env.AUTOMATION_TOKEN)return json({error:'Unauthorized'},401);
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
