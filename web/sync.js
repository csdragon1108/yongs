const sfMarket=kr?'kr':'us',sfKeys={kr:'stockfolio.kr.v1',us:'stockfolio1'},sfAdminKey='stockfolio.admin.token';
let sfSnapshot=null,sfAnalyses={},sfAuthRequired=false,sfSaving=false,sfError='';
// Separate saved-data synchronization from the live quote clock.
const SF_SAVED_POLL_MS=15*60*1000,SF_FOCUS_COOLDOWN_MS=30*1000;
let sfLastFull=0,sfLastLight=0,sfPendingRead=null,sfPendingLight=false,sfMutations=0,sfMutationEpoch=0;
const sfFetch=async(url,opts)=>{
 const write=!!opts?.method&&!['GET','HEAD'].includes(opts.method);
 if(write){sfMutations++;sfMutationEpoch++;}
 try{
  const r=await fetch(url,{...opts,cache:'no-store'});
  const txt=await r.text();let data={};try{data=txt?JSON.parse(txt):{};}catch{data={error:'HTTP '+r.status};}return {code:r.status,data};
 }finally{if(write){sfMutations--;sfMutationEpoch++;}}
};
const sfLoad=(light=false)=>sfFetch('/api/snapshot?market='+sfMarket+(light?'&scope=lists':''),{signal:AbortSignal.timeout(15000)});
const sfWrite=x=>sfFetch('/api/watch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)});
const sfSimple=x=>({extra:x.extra||[],out:x.out||[],labels:x.labels||{}});
function sfGetAdminToken(){try{return localStorage.getItem(sfAdminKey)||'';}catch{return '';}}
function sfSetAdminToken(tok){try{const v=String(tok||'').trim();if(v)localStorage.setItem(sfAdminKey,v);else localStorage.removeItem(sfAdminKey);}catch{}}
function sfAdminHeaders(extraToken){
 const tok=(extraToken!==undefined?String(extraToken):sfGetAdminToken()).trim();
 return {'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})};
}
function sfLocal(m){
 try{const raw=localStorage.getItem(sfKeys[m]);return raw?sfSimple(JSON.parse(raw)):null;}catch{return null;}
}
function sfHydrateAnalyses(data){
 if(data&&typeof data.analyses==='object'&&data.analyses)sfAnalyses={...data.analyses};
 if(data&&typeof data.authRequired==='boolean')sfAuthRequired=data.authRequired;
}
function sfInstallData(){
 sfHydrateAnalyses(sfSnapshot);
 const snap=sfSnapshot?.snapshots||[],changed=new Set();
 for(const row of snap){
  const t=row.ticker,d=row.data;if(!Object.hasOwn(db,t)||!market[t])continue;
  if(row.kind==='bar'&&row.date>market[t][0].t){
   const old=market[t].findIndex(x=>x.t===row.date);
   if(old!==-1){
    if(['t','c','h','l','v'].some(k=>market[t][old][k]!==d[k])){market[t][old]=d;changed.add(t);}
   }else{market[t].push(d);changed.add(t);}
  }
  if(row.kind==='quarter'&&row.date>db[t].rows.at(-1).date){
   db[t].rows=d.rows;db[t].officialRelease=d.source;db[t].releaseRecorded=d.released;changed.add(t);
   if(Object.hasOwn(business,t)){
    if(d.metrics&&d.metrics.length)business[t]={...business[t],metrics:d.metrics,note:'',url:d.source};
    else delete business[t];
   }
  }
 }
 for(const t of changed)market[t].sort((a,b)=>a.t.localeCompare(b.t));
 return changed;
}
function sfSyncState(){
 const w=sfSnapshot?.lists?.[sfMarket];
 if(w){state.extra=w.extra;state.out=w.out;state.labels=w.labels||{};}
 let el=document.getElementById('sfSync');
 if(el)el.textContent=sfError||(w?'관심종목 · 분석 D1 동기화 중':'이 시장의 관심종목은 현재 기기에만 저장');
 const button=document.getElementById('sfImport');
 if(button)button.hidden=!!w||!sfSnapshot;
}
async function sfImport(){
 if(!sfSnapshot||sfSaving||!confirm('이 기기에 저장된 관심종목과 제외 목록만 가져올까요? 이미 연결된 시장의 목록은 그대로 둡니다.'))return;
 sfSaving=true;
 try{
  const lists={};
  for(const m of ['kr','us'])if(!sfSnapshot.lists[m]){
   const local=m===sfMarket?sfSimple(state):sfLocal(m);
   if(local)lists[m]=local;
   else if(m===sfMarket)lists[m]={extra:[],out:[],labels:{}};
  }
  const r=await sfWrite({mode:'import',lists});
  if(r.code!==200)throw Error();
  sfSnapshot.lists=r.data.lists;sfError='';sfSyncState();render();
 }catch{sfError='가져오지 못했어요. 기존 목록은 그대로예요.';sfSyncState();}
 finally{sfSaving=false;}
}
async function sfSaveWatch(){
 const cur=sfSnapshot?.lists?.[sfMarket];
 if(!cur){save();return;}
 if(sfSaving){sfSyncState();render();return;}
 sfSaving=true;
 try{
  const r=await sfWrite({mode:'save',market:sfMarket,rev:cur.rev,list:sfSimple(state)});
  if(r.code!==200&&r.code!==409)throw Error();
  sfSnapshot.lists=r.data.lists;
  if(r.data.analyses)sfAnalyses=r.data.analyses;
  sfError=r.code===409?'다른 기기의 변경을 불러왔어요. 방금 변경은 다시 해주세요.':'';
 }catch{sfError='저장하지 못했어요. 연결을 확인한 뒤 다시 해주세요.';}
 finally{sfSaving=false;sfSyncState();render();}
}
async function sfEnsureAnalysisSlot(ticker){
 const t=String(ticker||'').trim().toUpperCase();
 if(!t)return null;
 try{
  const r=await sfFetch('/api/analysis/ensure',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({market:sfMarket,ticker:t})});
  if(r.code===200&&r.data?.analysis){
   sfAnalyses[t]=r.data.analysis;
   return r.data.analysis;
  }
 }catch{}
 return null;
}
async function sfVerifyAdminToken(token){
 try{
  const r=await sfFetch('/api/analysis/verify',{method:'POST',headers:sfAdminHeaders(token)});
  if(r.code===200&&r.data?.ok){
   sfSetAdminToken(token);
   return {ok:true};
  }
  return {ok:false,error:r.data?.error||'인증키가 올바르지 않습니다.'};
 }catch{return {ok:false,error:'서버 연결을 확인해 주세요.'};}
}
async function sfSaveAnalysis(ticker,analysis,expectedRev,tokenOverride){
 const t=String(ticker||'').trim().toUpperCase();
 try{
  const payload={market:sfMarket,ticker:t,analysis,...(Number.isSafeInteger(expectedRev)&&expectedRev>=1?{expectedRev}:{})};
  const r=await sfFetch('/api/analysis',{method:'PUT',headers:sfAdminHeaders(tokenOverride),body:JSON.stringify(payload)});
  if(r.code===200&&r.data?.analysis){
   if(tokenOverride)sfSetAdminToken(tokenOverride);
   sfAnalyses[t]=r.data.analysis;
   return {ok:true,code:200,analysis:r.data.analysis};
  }
  if(r.code===409&&r.data?.analysis)sfAnalyses[t]=r.data.analysis;
  return {ok:false,code:r.code,analysis:r.data?.analysis,error:r.data?.error||'저장에 실패했습니다.'};
 }catch{return {ok:false,code:0,error:'네트워크 오류로 저장하지 못했습니다.'};}
}
async function sfResetAnalysis(ticker,tokenOverride){
 const t=String(ticker||'').trim().toUpperCase();
 try{
  const r=await sfFetch('/api/analysis?market='+sfMarket+'&ticker='+encodeURIComponent(t)+'&mode=reset',{method:'DELETE',headers:sfAdminHeaders(tokenOverride)});
  if(r.code===200&&r.data?.analysis){
   if(tokenOverride)sfSetAdminToken(tokenOverride);
   sfAnalyses[t]=r.data.analysis;
   return {ok:true,code:200,analysis:r.data.analysis};
  }
  return {ok:false,code:r.code,error:r.data?.error||'초기화에 실패했습니다.'};
 }catch{return {ok:false,code:0,error:'네트워크 오류로 초기화하지 못했습니다.'};}
}
// Keep a full snapshot on initial connection, on returning to the page, or on
// explicit refresh. An idle visible tab only polls the small watchlist/analysis
// tables; the live quote/daily-bar endpoints are independent of these reads.
async function sfRefreshSaved(reason='focus'){
 if(typeof state==='undefined'||document.hidden||document.getElementById('modal')?.open||sfSaving||sfMutations)return;
 if(sfPendingRead){
  if(reason!=='timer'&&sfPendingLight){await sfPendingRead;return sfRefreshSaved(reason);}
  return sfPendingRead;
 }
 const now=Date.now(),light=reason==='timer'&&!!sfSnapshot;
 if(reason==='focus'&&sfLastFull&&now-sfLastFull<SF_FOCUS_COOLDOWN_MS)return;
 if(light&&sfLastLight&&now-sfLastLight<SF_SAVED_POLL_MS-SF_FOCUS_COOLDOWN_MS)return;
 const epoch=sfMutationEpoch;
 const request=(async function(){
  try{
   const s=await sfLoad(light);
   if(s.code!==200||sfSaving||sfMutations||epoch!==sfMutationEpoch||document.hidden
      ||document.getElementById('modal')?.open)return;
   const data=s.data;
   if(!data?.lists||!data?.analyses||(!light&&!Array.isArray(data.snapshots)))return;
   const listChanged=JSON.stringify(sfSnapshot?.lists||{})!==JSON.stringify(data.lists);
   const analysisChanged=JSON.stringify(sfAnalyses||{})!==JSON.stringify(data.analyses)||sfAuthRequired!==data.authRequired;
   const recovered=!sfSnapshot||!!sfError;
   sfSnapshot={...sfSnapshot,...data};
   sfHydrateAnalyses(data);
   let changed=new Set();
   if(!light){
    sfLastFull=Date.now();
    changed=sfInstallData();
    for(const t of changed){
     refreshBaseTicker(t);
     seedAnalysisCache.delete(t);
     weeklyCache.delete(t);
     liveHistory.set(t,market[t].slice());
     const q=latestQuotes.get(t),pos=q?quotePosition(t,q,market[t]):null;
     if(pos)currentPositions.set(t,pos);else currentPositions.delete(t);
    }
   }
   sfLastLight=Date.now();
   if(listChanged||analysisChanged||changed.size||recovered){
    sfError='';
    applyAnalysisScores();
    sfSyncState();
    render();
   }
  }catch{}
 })();
 sfPendingRead=request;sfPendingLight=light;
 try{await request;}finally{if(sfPendingRead===request){sfPendingRead=null;sfPendingLight=false;}}
}
(async()=>{
 try{
  const s=await sfLoad();
  if(s.code===200){sfSnapshot=s.data;sfHydrateAnalyses(s.data);sfLastFull=sfLastLight=Date.now();}
  else sfError='동기화를 확인하지 못했어요. 현재 기기 목록을 표시해요.';
 }catch{sfError='동기화를 확인하지 못했어요. 현재 기기 목록을 표시해요.';}
 const script=document.createElement('script');script.src='app.js';document.body.append(script);
})();
window.addEventListener('focus',()=>void sfRefreshSaved('focus'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sfRefreshSaved('focus');});
setInterval(()=>void sfRefreshSaved('timer'),SF_SAVED_POLL_MS);
