const sfMarket=kr?'kr':'us',sfKeys={kr:'stockfolio.kr.v1',us:'stockfolio1'};
let sfSnapshot=null,sfSaving=false,sfError='';
const sfFetch=async(url,opts)=>{const r=await fetch(url,{...opts,cache:'no-store'});return {code:r.status,data:await r.json()}};
const sfLoad=()=>sfFetch('/api/snapshot?market='+sfMarket);
const sfWrite=x=>sfFetch('/api/watch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)});
const sfSimple=x=>({extra:x.extra||[],out:x.out||[],labels:x.labels||{}});
function sfLocal(m){
 try{const raw=localStorage.getItem(sfKeys[m]);return raw?sfSimple(JSON.parse(raw)):null;}catch{return null;}
}
function sfInstallData(){
 const snap=sfSnapshot?.snapshots||[];
 for(const row of snap){
  const t=row.ticker,d=row.data;if(!Object.hasOwn(db,t)||!market[t])continue;
  if(row.kind==='bar'&&row.date>market[t][0].t){
   const old=market[t].findIndex(x=>x.t===row.date);
   if(old!==-1)market[t][old]=d;else market[t].push(d);
  }
  if(row.kind==='quarter'&&row.date>db[t].rows.at(-1).date){
   db[t].rows=d.rows;db[t].officialRelease=d.source;db[t].releaseRecorded=d.released;
   if(Object.hasOwn(business,t)){
    if(d.metrics&&d.metrics.length)business[t]={...business[t],metrics:d.metrics,note:'',url:d.source};
    else delete business[t];
   }
  }
 }
 for(const bars of Object.values(market))bars.sort((a,b)=>a.t.localeCompare(b.t));
}
function sfSyncState(){
 const w=sfSnapshot?.lists?.[sfMarket];
 if(w){state.extra=w.extra;state.out=w.out;state.labels=w.labels||{};}
 let el=document.getElementById('sfSync');
 if(el)el.textContent=sfError||(w?'이 시장의 관심종목 동기화 중':'이 시장의 관심종목은 현재 기기에만 저장');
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
  sfSnapshot.lists=r.data.lists;sfError=r.code===409?'다른 기기의 변경을 불러왔어요. 방금 변경은 다시 해주세요.':'';
 }catch{sfError='저장하지 못했어요. 연결을 확인한 뒤 다시 해주세요.';}
 finally{sfSaving=false;sfSyncState();render();}
}
(async()=>{
 try{const s=await sfLoad();if(s.code===200)sfSnapshot=s.data;else sfError='동기화를 확인하지 못했어요. 현재 기기 목록을 표시해요.';}
 catch{sfError='동기화를 확인하지 못했어요. 현재 기기 목록을 표시해요.';}
 const script=document.createElement('script');script.src='app.js';document.body.append(script);
})();
window.addEventListener('focus',async()=>{
 if(!sfSnapshot||!sfSnapshot.lists[sfMarket]||sfSaving||typeof state==='undefined')return;
 try{
  const s=await sfLoad();
  if(s.code===200&&s.data.lists[sfMarket]?.rev>sfSnapshot.lists[sfMarket].rev){sfSnapshot.lists=s.data.lists;sfError='';sfSyncState();render();}
 }catch{}
});
