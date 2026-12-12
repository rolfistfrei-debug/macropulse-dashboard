const $ = id => document.getElementById(id);
const API = {
  paprika: "https://api.coinpaprika.com/v1",
  llama: "https://stablecoins.llama.fi",
  fred: "https://fred.stlouisfed.org/graph/fredgraph.csv",
  proxy: "https://api.allorigins.win/raw?url="
};
const series = ["WALCL","WTREGEN","RRPONTSYD","SOFR"];
let lastSignal = null, lastAlt = false, currentData = {};
const fmtUSD = n => n == null || !Number.isFinite(Number(n)) ? "—" : new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:Number(n)<1?5:0}).format(Number(n));
const compact = n => n == null || !Number.isFinite(Number(n)) ? "—" : new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2}).format(Number(n));
const pct = n => n == null || !Number.isFinite(Number(n)) ? "—" : `${Number(n)>0?"+":""}${Number(n).toFixed(2)}%`;
const set = (id, value) => { if($(id)) $(id).textContent = value; };
const cls = (el, c) => { el.classList.remove("up","down","good","warn","bad","neutral"); el.classList.add(c); };
async function json(url, timeout=15000) {
  const c = new AbortController(), t=setTimeout(()=>c.abort(),timeout);
  try { const r=await fetch(url,{signal:c.signal,cache:"no-store"}); if(!r.ok) throw Error(`${r.status} ${r.statusText}`); return await r.json(); }
  finally { clearTimeout(t); }
}
async function paprika(path){ return json(`${API.paprika}${path}`); }
async function fred(id){
  const u=`${API.fred}?id=${id}&cosd=${new Date(Date.now()-1000*60*60*24*150).toISOString().slice(0,10)}`;
  const r=await fetch(API.proxy+encodeURIComponent(u),{cache:"no-store"});
  if(!r.ok) throw Error(`FRED ${id}: ${r.status}`);
  const txt=await r.text();
  return txt.trim().split(/\r?\n/).slice(1).map(line=>{
    const p=line.split(","); return {date:p[0],value:Number(p[1])};
  }).filter(x=>x.date && Number.isFinite(x.value));
}
function latest(a){return a?.length?a[a.length-1]:null}
function oldByDays(a,days=28){
  if(!a?.length)return null; const target=Date.parse(latest(a).date)-days*86400000;
  return [...a].reverse().find(x=>Date.parse(x.date)<=target)||a[0];
}
function delta(a,b){return a!=null&&b!=null&&b!==0?(a-b)/Math.abs(b)*100:null}
function showMetric(id,arr,divisor=1,suffix=""){
  const x=latest(arr); if(!x){set(id,"Unavailable");return null}
  set(id,`${compact(x.value/divisor)}${suffix}`); set(id+"Date",`Observation: ${x.date}`);
  const prev=oldByDays(arr,28), d=prev?delta(x.value,prev.value):null;
  const el=$(id+"Trend"); if(el){el.textContent=d==null?"Change: insufficient history":`${d>0?"▲":"▼"} ${Math.abs(d).toFixed(2)}% over ~4 weeks`; cls(el,d==null?"neutral":(d>0?"up":"down"))}
  return x.value/divisor;
}
function drawLine(id,values){
  const el=$(id); if(!el||!values?.length){if(el)el.innerHTML="";return}
  const vals=values.map(x=>x.value), min=Math.min(...vals), max=Math.max(...vals), span=max-min||1;
  const pts=vals.map((v,i)=>`${(i/(vals.length-1||1))*100},${90-((v-min)/span)*78}`).join(" ");
  el.innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Trend chart"><polyline points="${pts}" fill="none" stroke="#41d69a" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function setSignal(prefix,label,text,kind){
  const b=$(prefix+"Badge"); b.textContent=label; cls(b,kind); set(prefix+"Text",text);
}
function notify(title,body){
  if("Notification" in window && Notification.permission==="granted") new Notification(title,{body,icon:"./icon.svg",tag:"macropulse"});
}
async function maybeNotify(score,alt){
  if(lastSignal!==null){
    if(score>=65 && lastSignal<65 && $("bullAlerts").checked) notify("MacroPulse: bullish conditions",`Composite score crossed ${score}/100.`);
    if(score<40 && lastSignal>=40 && $("bearAlerts").checked) notify("MacroPulse: risk-off warning",`Composite score fell to ${score}/100.`);
    if(alt && !lastAlt && $("altAlerts").checked) notify("MacroPulse: altcoin rotation signal","BTC dominance is falling while estimated altcoin market cap is rising.");
  }
  lastSignal=score; lastAlt=alt;
}
async function refresh(){
  $("connection").textContent="Updating"; cls($("connection"),"muted");
  $("refreshBtn").textContent="…";
  const errors=[];
  const tasks=await Promise.allSettled([
    paprika("/global"),
    paprika("/tickers/btc-bitcoin"),
    paprika("/tickers/eth-ethereum"),
    Promise.all(["vet-vechain","zil-zilliqa","rndr-render","apt-aptos"].map(id=>paprika(`/tickers/${id}`))),
    ...series.map(id=>fred(id)),
    json(`${API.llama}/stablecoins?includePrices=false`).catch(()=>null)
  ]);
  const val=i=>tasks[i].status==="fulfilled"?tasks[i].value:(errors.push(String(tasks[i].reason)),null);
  const global=val(0), btc=val(1), eth=val(2), alts=val(3);
  const walcl=val(4),tga=val(5),rrp=val(6),sofr=val(7),stable=val(8);
  currentData={global,btc,eth,alts,walcl,tga,rrp,sofr,stable};
  const bq=btc?.quotes?.USD,eq=eth?.quotes?.USD;
  if(bq){
    set("btcPrice",fmtUSD(bq.price)); set("btcChange",pct(bq.percent_change_24h)); cls($("btcChange"),Number(bq.percent_change_24h)>=0?"up":"down");
    set("btcVolume",compact(bq.volume_24h));set("btcCap",compact(bq.market_cap));
  } else errors.push("BTC quote unavailable");
  if(eq){set("ethPrice",fmtUSD(eq.price));set("ethChange",`24h ${pct(eq.percent_change_24h)}`)}
  let marketCap=null, dominanceNow=null, altCapNow=null;
  if(global){
    marketCap=global.market_cap_usd??global.market_cap??null;
    dominanceNow=global.bitcoin_dominance_percentage??global.bitcoin_dominance??null;
    set("totalCap",compact(marketCap)); set("dominance",dominanceNow==null?"—":`${Number(dominanceNow).toFixed(2)}%`);
    if(marketCap!=null&&dominanceNow!=null){altCapNow=marketCap*(1-Number(dominanceNow)/100);set("altCap",compact(altCapNow))}
    if(marketCap!=null&&dominanceNow!=null){
      const key="macropulse_market_history", hist=JSON.parse(localStorage.getItem(key)||"[]");
      const today=new Date().toISOString().slice(0,10);
      const entry={date:today,marketCap:Number(marketCap),dominance:Number(dominanceNow),altCap:Number(altCapNow)};
      const idx=hist.findIndex(x=>x.date===today);
      if(idx>=0)hist[idx]=entry;else hist.push(entry);
      localStorage.setItem(key,JSON.stringify(hist.slice(-120)));
    }
  } else errors.push("Global market stats unavailable");
  let altRotation=false, dominanceDelta=null, altCapDelta=null;
  const history=JSON.parse(localStorage.getItem("macropulse_market_history")||"[]");
  if(history.length>=2 && dominanceNow!=null && altCapNow!=null){
    const cutoff=Date.now()-6*86400000;
    const old=[...history].reverse().find(x=>Date.parse(x.date+"T00:00:00Z")<=cutoff);
    if(old){dominanceDelta=Number(dominanceNow)-old.dominance;altCapDelta=delta(altCapNow,old.altCap);altRotation=dominanceDelta<=-1 && altCapDelta>=5;}
  }
  if(dominanceDelta!=null){
    set("dominanceTrend",`${dominanceDelta>0?"+":""}${dominanceDelta.toFixed(2)} pp over ~7 days`);
  }
  if(alts){
    const names=["VET","ZIL","RENDER","APT"];
    $("watchlist").innerHTML=alts.map((a,i)=>{
      const q=a?.quotes?.USD, ch=q?.percent_change_24h;
      return `<div class="watch-item"><span>${names[i]}</span><b>${q?fmtUSD(q.price):"—"}</b><small class="${Number(ch)>=0?"up":"down"}">${q?`${pct(ch)} · 24h`:"Unavailable"}</small></div>`;
    }).join("");
  } else errors.push("Altcoin watchlist unavailable");
  const w=showMetric("walcl",walcl,1000,"B"),t=showMetric("tga",tga,1000,"B"),r=showMetric("rrp",rrp,1,"B");
  const s=latest(sofr); if(s){set("sofr",`${s.value.toFixed(2)}%`);set("sofrDate",`Observation: ${s.date}`);set("sofrTrend","Overnight secured funding rate")} else set("sofr","Unavailable");
  const aligned=[walcl,tga,rrp].every(x=>x);
  let net=null,netSeries=[];
  if(aligned){
    // Use same-date latest points only for headline. Historical chart aligns by observation date.
    net=w-t-r; set("netLiquidity",`${net.toFixed(2)}B`);
    const map=new Map();
    walcl.forEach(x=>map.set(x.date,{...(map.get(x.date)||{}),w:x.value/1000}));
    tga.forEach(x=>map.set(x.date,{...(map.get(x.date)||{}),t:x.value/1000}));
    rrp.forEach(x=>map.set(x.date,{...(map.get(x.date)||{}),r:x.value}));
    netSeries=[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])).filter(x=>x[1].w!=null&&x[1].t!=null&&x[1].r!=null).map(([date,x])=>({date,value:x.w-x.t-x.r}));
    drawLine("netChart",netSeries);
    const prev=oldByDays(netSeries,28),d=prev?delta(net,prev.value):null;
    set("netChange",d==null?"Insufficient aligned history":`${d>=0?"▲":"▼"} ${Math.abs(d).toFixed(2)}% vs ~4 weeks ago`);
    cls($("netChange"),d==null?"neutral":d>=0?"up":"down");
  } else {set("netLiquidity","Unavailable");set("netChange","Waiting for all three series");}
  if(stable){
    const total=(stable.peggedAssets||[]).reduce((sum,a)=>{
      const v=a.totalCirculatingUSD;
      if(typeof v==="number") return sum+v;
      if(v && typeof v==="object") return sum+Number(v.peggedUSD||0);
      return sum;
    },0);
    if(total>0)set("stableSupply",compact(total));else set("stableSupply","Unavailable");
    set("stableDate",`DeFiLlama · ${new Date().toLocaleDateString()}`);
  } else set("stableSupply","Unavailable");
  const bchg=Number(bq?.percent_change_7d), ethchg=Number(eq?.percent_change_7d);
  const fedChange=walcl?.length>1?delta(latest(walcl).value,oldByDays(walcl,28)?.value):null;
  const tgaChange=tga?.length>1?delta(latest(tga).value,oldByDays(tga,28)?.value):null;
  const rrpChange=rrp?.length>1?delta(latest(rrp).value,oldByDays(rrp,28)?.value):null;
  const liqScore=[fedChange!=null? (fedChange>0?1:0):null,tgaChange!=null?(tgaChange<0?1:0):null,rrpChange!=null?(rrpChange<0?1:0):null].filter(x=>x!==null);
  const liquidityBull=liqScore.length>=2?liqScore.reduce((a,b)=>a+b,0)/liqScore.length:null;
  const btcBull=Number.isFinite(bchg)?(bchg>0?1:0):null;
  const dom=global?.bitcoin_dominance_percentage??global?.bitcoin_dominance;
  // No reliable multi-week dominance history is assumed in this v1; current BTC dominance is context only.
  const altBull=altRotation?1:((Number.isFinite(ethchg)&&Number.isFinite(bchg)&&ethchg>bchg)?0.5:null);
  const parts=[liquidityBull,btcBull,altBull].filter(x=>x!==null);
  const score=parts.length?Math.round((parts.reduce((a,b)=>a+b,0)/parts.length)*100):null;
  if(score!==null){
    set("score",score); set("scoreFill", ""); $("scoreFill").style.width=score+"%";
    const regime=score>=67?"EXPANSION BIAS":score>=34?"MIXED / TRANSITION":"RISK-OFF BIAS";
    set("regime",regime); set("scoreCaption",`${parts.length} of 3 signal groups available · heuristic`);
    set("scoreExplanation",`The available signal groups currently lean ${regime.toLowerCase()}. This is a coarse directional reading, not a bull-market probability. More history and independent confirmation are needed.`);
    cls($("regime"),score>=67?"up":score<34?"down":"");
    await maybeNotify(score, altRotation);
  } else {set("score","—");set("regime","INSUFFICIENT DATA");set("scoreCaption","Not enough independent inputs");}
  setSignal("liquidity",liquidityBull==null?"INSUFFICIENT DATA":liquidityBull>=.66?"IMPROVING":liquidityBull<=.33?"DETERIORATING":"MIXED",
    liquidityBull==null?"Need at least two comparable Fed/Treasury series.":`Based on recent directions of Fed assets, TGA and reverse repo. ${liqScore.length} inputs available; this is a simplified liquidity proxy.`,
    liquidityBull==null?"neutral":liquidityBull>=.66?"good":liquidityBull<=.33?"bad":"warn");
  setSignal("btc",btcBull==null?"INSUFFICIENT DATA":btcBull?"POSITIVE 7D":"NEGATIVE 7D",
    Number.isFinite(bchg)?`Bitcoin's reported 7-day change is ${pct(bchg)}. A single weekly return is not enough to confirm a trend.`:"Bitcoin quote unavailable.",
    btcBull==null?"neutral":btcBull?"good":"bad");
  setSignal("alt",altRotation?"ROTATION SIGNAL":altBull==null?"INSUFFICIENT DATA":altBull===0.5?"ETH OUTPERFORMING":"NO ROTATION CONFIRMATION",
    altRotation?`BTC dominance has fallen ${Math.abs(dominanceDelta).toFixed(2)} percentage points and estimated altcoin market cap has risen ${altCapDelta.toFixed(1)}% over at least 7 days.`:
    (dominanceDelta!=null?`No broad altseason trigger. Over ~7 days BTC dominance changed ${dominanceDelta.toFixed(2)} pp and altcoin cap changed ${altCapDelta.toFixed(1)}%.`:
    `ETH 7-day return ${pct(ethchg)} vs BTC ${pct(bchg)}. A true rotation alert requires at least 7 days of locally collected market history.`),
    altRotation?"good":altBull==null?"neutral":"warn");
  const now=new Date();set("lastUpdated",`Updated ${now.toLocaleString()}`);
  $("connection").textContent=errors.length?`Partial data · ${errors.length} source issue(s)`:"Data sources responding";
  cls($("connection"),errors.length?"bad":"ok"); $("refreshBtn").textContent="↻";
  localStorage.setItem("macropulse_last",JSON.stringify({time:now.toISOString(),score,net,global,bq}));
}
$("refreshBtn").addEventListener("click",refresh);
$("notifyBtn").addEventListener("click",async()=>{
  if(!("Notification" in window)){set("alertStatus","Notifications are not supported by this browser.");return}
  const p=await Notification.requestPermission();
  set("alertStatus",p==="granted"?"Notifications enabled. Alerts are checked while the dashboard is open.":`Notification permission: ${p}`);
  $("notifyBtn").textContent=p==="granted"?"Notifications enabled":"Try notifications again";
});
["bullAlerts","bearAlerts","altAlerts"].forEach(id=>$(id).addEventListener("change",()=>localStorage.setItem(id,$(id).checked)));
["bullAlerts","bearAlerts","altAlerts"].forEach(id=>{const v=localStorage.getItem(id);if(v!==null)$(id).checked=v==="true"});
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(()=>{});
refresh();
setInterval(()=>{if(document.visibilityState==="visible")refresh()},15*60*1000);
