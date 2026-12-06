"use strict";
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const LS={get(k,d){try{return JSON.parse(localStorage.getItem("nt."+k))??d}catch{return d}},set(k,v){try{localStorage.setItem("nt."+k,JSON.stringify(v))}catch{}}};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const txt=h=>new DOMParser().parseFromString(String(h||""),"text/html").body.textContent.trim();
const U=encodeURIComponent,day=d=>d?String(d).slice(0,10):"";
let cfg=LS.get("cfg",{gkey:"",gcx:"",ykey:"",proxy:""}),hist=LS.get("hist",[]),saved=LS.get("saved",[]),opened=LS.get("opened",[]);
let tl=0,cmp=[],res=[],st={},ftype="all",cur={q:"",depth:"standard"},seq=0;
const TYPES=["all","Documents","Images","Videos","News","Archives","Websites"];
const DOC=/\.(pdf|docx?|txt|pptx?|xlsx?)(\?|$)/i,IMG=/\.(jpe?g|png|gif|webp)(\?|$)/i;
const NOTE={standard:"One exact-name query per source.",deep:"Name variants, file types, Indonesian and international domains, and social platforms. Google runs the first 10 queries (API quota); the full plan is listed below with links.",historical:"Archive items sorted oldest first, plus Internet Archive snapshots when the input is a URL."};

/* ---------- query plan ---------- */
function variants(n,d){
  const Q=`"${n}"`,v=[{q:Q,l:"exact"}];
  const nt=n.replace(/\b(?:Dr|Drs|Dra|Ir|Prof|Hj?)\.?\s+|,?\s*\b[SM]\.[A-Za-z.]+/g,"").trim();
  if(nt&&nt!==n)v.push({q:`"${nt}"`,l:"without title"});
  const alt=n.toLowerCase().replace(/dj/g,"j").replace(/oe/g,"u").replace(/y/g,"i");
  if(alt!==n.toLowerCase())v.push({q:`"${alt}"`,l:"spelling"});
  v.forEach(x=>x.plain=1);
  if(d==="deep"){
    ["pdf","docx","xlsx","pptx","txt"].forEach(f=>v.push({q:`${Q} filetype:${f}`,l:"file "+f}));
    ["sch.id","ac.id","go.id","co.id","or.id","desa.id","web.id","my.id","gov.id","org","com"].forEach(s=>v.push({q:`${Q} site:${s}`,l:"site:"+s}));
    ["berita","dokumen","pengumuman","arsip","laporan","video","foto"].forEach(k=>v.push({q:`${Q} ${k}`,l:k}));
    ["instagram.com","facebook.com","tiktok.com","youtube.com","x.com","linkedin.com","reddit.com","pinterest.com","threads.net"].forEach(s=>v.push({q:`${Q} site:${s}`,l:"site:"+s}));
  }
  if(d==="historical")v.push({q:`${Q} arsip`,l:"arsip"},{q:`${Q} site:web.archive.org`,l:"site:web.archive.org"});
  return v;
}
const ext=q=>[["Google","https://www.google.com/search?q="+U(q)],["Bing","https://www.bing.com/search?q="+U(q)],["DuckDuckGo","https://duckduckgo.com/?q="+U(q)],["Google Images","https://www.google.com/search?tbm=isch&q="+U(q)],["YouTube","https://www.youtube.com/results?search_query="+U(q)],["Internet Archive","https://archive.org/search?query="+U(q)],["Reddit","https://www.reddit.com/search/?q="+U(q)],["X","https://x.com/search?q="+U(q)],["TikTok","https://www.tiktok.com/search?q="+U(q)],["Pinterest","https://www.pinterest.com/search/pins/?q="+U(q)],["Threads","https://www.threads.net/search?q="+U(q)]];

/* ---------- sources ---------- */
const j=async u=>{const r=await fetch(u);if(r.status===429)throw{rl:1,message:"HTTP 429"};if(!r.ok){let m="";try{m=(await r.json()).error.message}catch{}throw Error("HTTP "+r.status+(m?": "+m:""))}return r.json()};
const wiki=(id,name,host,ns,type)=>({id,name,url:host,hint:"No key needed",need:()=>1,async run(p){
  const x=await j(`https://${host}/w/api.php?action=query&list=search&srsearch=${U(p[0].q)}&srnamespace=${ns}&srlimit=20&format=json&origin=*`);
  return x.query.search.map(r=>({title:r.title,url:`https://${host}/wiki/${U(r.title.replace(/ /g,"_"))}`,type,idx:r.timestamp,snip:txt(r.snippet)}))}});
const SRC=[
 {id:"google",name:"Google Programmable Search",url:"programmablesearchengine.google.com",hint:"Closed to new users; shuts down 1 Jan 2027. Only works for engines created before 20 Jan 2026.",need:()=>cfg.gkey&&cfg.gcx,async run(p,d){
  const L=p.slice(0,{standard:1,deep:10,historical:3}[d]);
  const rs=await Promise.allSettled(L.map(async v=>{
   const x=await j(`https://www.googleapis.com/customsearch/v1?key=${U(cfg.gkey)}&cx=${U(cfg.gcx)}&q=${U(v.q)}&num=10`);
   return(x.items||[]).map(r=>({title:r.title,url:r.link,
    type:DOC.test(r.link)?"Documents":IMG.test(r.link)?"Images":/youtube\.com|tiktok\.com/.test(r.link)?"Videos":/archive\.org/.test(r.link)?"Archives":v.l==="berita"?"News":"Websites",
    pub:r.pagemap?.metatags?.[0]?.["article:published_time"],snip:r.snippet}))}));
  const ok=rs.filter(r=>r.status==="fulfilled");if(!ok.length)throw rs[0].reason;
  return ok.flatMap(r=>r.value)}},
 {id:"brave",name:"Brave Search (via your proxy)",url:"api.search.brave.com",hint:"Needs proxy.js running and its URL in Settings.",need:()=>cfg.proxy,async run(p,d){
  const L=p.slice(0,{standard:1,deep:10,historical:3}[d]);
  const rs=await Promise.allSettled(L.map(async v=>{const x=await j(`${cfg.proxy}?q=${U(v.q)}`);
   return(x.web?.results||[]).map(r=>({title:txt(r.title),url:r.url,type:DOC.test(r.url)?"Documents":IMG.test(r.url)?"Images":/youtube\.com|tiktok\.com/.test(r.url)?"Videos":/archive\.org/.test(r.url)?"Archives":v.l==="berita"?"News":"Websites",pub:r.page_age,snip:txt(r.description)}))}));
  const ok=rs.filter(r=>r.status==="fulfilled");if(!ok.length)throw rs[0].reason;
  return ok.flatMap(r=>r.value)}},
 {id:"youtube",name:"YouTube Data API",url:"developers.google.com/youtube",hint:"Needs API key (Settings).",need:()=>cfg.ykey,async run(p){
  const x=await j(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=15&q=${U(p[0].q)}&key=${U(cfg.ykey)}`);
  return x.items.map(i=>({title:txt(i.snippet.title),url:"https://www.youtube.com/watch?v="+i.id.videoId,type:"Videos",pub:i.snippet.publishedAt,snip:txt(i.snippet.description),thumb:i.snippet.thumbnails?.default?.url,plat:"YouTube"}))}},
 {id:"archive",name:"Internet Archive",url:"archive.org",hint:"No key needed. Snapshots need a URL as input.",need:()=>1,async run(p,d){
  const o=[];
  for(const v of p.filter(x=>x.plain).slice(0,3)){
   const x=await j(`https://archive.org/advancedsearch.php?q=${U(v.q)}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=date&fl[]=mediatype&rows=25&output=json${d==="historical"?"&sort[]=date+asc":""}`);
   x.response.docs.forEach(r=>o.push({title:r.title||r.identifier,url:"https://archive.org/details/"+r.identifier,type:{texts:"Documents",image:"Images",movies:"Videos"}[r.mediatype]||"Archives",pub:r.date,snip:txt([].concat(r.description||"").join(" ")).slice(0,280)}))}
  if(/^https?:\/\//i.test(cur.q)){
   const c=await j(`https://web.archive.org/cdx/search/cdx?url=${U(cur.q)}&output=json&limit=60&collapse=timestamp:6&fl=timestamp,original`);
   c.slice(1).forEach(([t,u])=>o.push({title:"Snapshot "+t.slice(0,4)+"-"+t.slice(4,6),url:`https://web.archive.org/web/${t}/${u}`,type:"Archives",ts:t,orig:u,snap:`${t.slice(0,4)}-${t.slice(4,6)}-${t.slice(6,8)}`,snip:u}))}
  return o}},
 wiki("commons","Wikimedia Commons","commons.wikimedia.org",6,"Images"),
 wiki("wpid","Wikipedia (id)","id.wikipedia.org",0,"Websites"),
 wiki("wpen","Wikipedia (en)","en.wikipedia.org",0,"Websites"),
 {id:"bing",name:"Bing",url:"bing.com",hint:"Bing Search API was retired by Microsoft; use the external link.",need:()=>0,off:1}
];
const LAB={ok:"Connected",unconfigured:"Not configured",err:"Unavailable",rl:"Rate limited",run:"Searching"};

/* ---------- search ---------- */
function norm(u){try{const x=new URL(u);x.hash="";return x.href.replace(/\/$/,"")}catch{return u}}
async function search(q,depth){
  cur={q,depth};res=[];seq=0;const p=variants(q,depth);
  hist.unshift({q,depth,t:new Date().toISOString(),inv:$("#inv").value});hist=hist.slice(0,50);LS.set("hist",hist);
  $("#plan").innerHTML=p.map(v=>`<div><span class="muted">${esc(v.l)}</span><a href="https://www.google.com/search?q=${U(v.q)}" target="_blank" rel="noopener noreferrer">${esc(v.q)}</a></div>`).join("");
  $("#planbox").hidden=false;$("#planbox").querySelector("summary").textContent=`Query plan (${p.length} queries)`;
  $("#ext").innerHTML='<span class="muted">Open externally:</span>'+ext(q).map(([n,u])=>`<a class="btn" href="${u}" target="_blank" rel="noopener noreferrer">${n}</a>`).join("");
  $("#bar").hidden=false;draw();
  const seen=new Set(),fetched=new Date().toISOString();
  await Promise.all(SRC.map(async s=>{
    if(!s.need()){st[s.id]={s:s.off?"err":"unconfigured",err:s.off?"API discontinued":""};srcDraw();return}
    st[s.id]={s:"run"};srcDraw();const t=performance.now();
    try{
      const r=await s.run(p,depth),add=[];
      r.forEach(x=>{const k=norm(x.url);if(!x.url||!/^https?:/i.test(x.url)||seen.has(k))return;seen.add(k);
        let dom="";try{dom=new URL(x.url).hostname}catch{}
        add.push({...x,k:++seq,src:s.name,dom,fetched})});
      res.push(...add);st[s.id]={s:"ok",n:add.length,ms:Math.round(performance.now()-t),at:new Date().toLocaleTimeString()};
    }catch(e){st[s.id]={s:e.rl?"rl":"err",err:e instanceof TypeError?"Network error or blocked by CORS":e.message,ms:Math.round(performance.now()-t)}}
    srcDraw();draw();
  }));
  if(!res.length)$("#results").innerHTML=`<p class="muted">No results returned. ${Object.values(st).some(x=>x.s==="unconfigured")?"Some sources are not configured (Settings). ":""}Use the external links above to search each service directly.</p>`;
  drawRecent();
}
const stamp=x=>[x.pub&&`<span>Published <b>${esc(day(x.pub))}</b></span>`,x.snap&&`<span>Snapshot <b>${esc(x.snap)}</b></span>`,x.idx&&`<span>Updated <b>${esc(day(x.idx))}</b></span>`,`<span>Retrieved <b>${esc(day(x.fetched||x.savedAt))}</b></span>`].filter(Boolean).join("");
function score(x){const t=(x.title+" "+(x.snip||"")).toLowerCase(),w=cur.q.toLowerCase().replace(/["']/g,"").split(/\s+/).filter(a=>a.length>2),h=w.filter(a=>t.includes(a));
  return{h,s:h.length+(t.includes(cur.q.toLowerCase())?3:0)}}
function hl(s,h){s=esc(s);return h.length?s.replace(new RegExp("("+h.map(a=>a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")","gi"),"<mark>$1</mark>"):s}
function draw(){
  const f=res.filter(x=>ftype==="all"||x.type===ftype);
  $("#chips").innerHTML=TYPES.map(t=>`<button data-t="${t}" class="${t===ftype?"on":""}">${t==="all"?"All":t} ${res.filter(x=>t==="all"||x.type===t).length}</button>`).join("");
  const so=tl?($("#sort").value==="old"?"old":"new"):$("#sort").value,dt=x=>x.pub||x.snap||x.idx||"";
  const L=f.map(x=>({x,...score(x)}));
  L.sort(so==="rel"?(a,b)=>b.s-a.s:(a,b)=>!dt(a.x)-!dt(b.x)||(so==="old"?dt(a.x).localeCompare(dt(b.x)):dt(b.x).localeCompare(dt(a.x))));
  if(!L.length&&res.length){$("#results").innerHTML='<p class="muted">No results in this category.</p>';return}
  let html="",y0;
  L.forEach(({x,h})=>{if(tl){const y=dt(x).slice(0,4)||"No date";if(y!==y0){html+=`<h2 class="yr">${y}</h2>`;y0=y}}
    html+=card(x,h,`<button class="ghost" data-save="${x.k}">${saved.some(s=>s.url===x.url)?"Saved":"Save Result"}</button>`)});
  $("#results").innerHTML=html;
  $("#tl").setAttribute("aria-pressed",tl?"true":"false");$("#tl").classList.toggle("on",!!tl);$("#cmpbtn").hidden=cmp.length!==2;
}
function card(x,h,btn){return `<article class="r">${x.thumb?`<img src="${esc(x.thumb)}" alt="" loading="lazy">`:""}<h3>${hl(x.title,h)}</h3><div class="url">${esc(x.url)}</div>
<div class="meta"><span>${esc(x.dom)}</span><span>${esc(x.type)}</span><span>via ${esc(x.src)}</span>${stamp(x)}</div>
${x.snip?`<p>${hl(x.snip,h)}</p>`:""}${h.length?`<div class="meta">Matched: <b>${esc(h.join(", "))}</b></div>`:""}
<div class="acts"><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" data-open="${esc(x.url)}">Open Source</a>${btn}${x.ts&&btn?`<label class="small"><input type="checkbox" data-cmp="${x.k}" ${cmp.includes(x.k)?"checked":""}> Compare</label>`:""}<span class="state">${opened.includes(x.url)?"opened, not verified":"found"}</span></div></article>`}

/* ---------- sources view ---------- */
function srcHTML(){return `<table><thead><tr><th>Source</th><th>Status</th><th>Results</th><th>Time</th><th>Notes</th></tr></thead><tbody>`+SRC.map(s=>{const z=st[s.id]||{s:s.need()?"idle":"unconfigured"};
 return `<tr><td>${esc(s.name)}<div class="url muted">${esc(s.url)}</div></td><td class="s-${z.s}">${z.s==="idle"?"Configured":LAB[z.s]}</td><td>${z.n??"-"}</td><td class="url">${z.ms!=null?z.ms+" ms":"-"}</td><td>${esc(z.err||s.hint)}</td></tr>`}).join("")+`</tbody></table>`}
function srcDraw(){$("#srcstatus").innerHTML=srcHTML();$("#srctable").innerHTML=srcHTML();
  const n=SRC.filter(s=>s.need()).length;$("#svc").textContent=`${n}/${SRC.length} sources configured`}

/* ---------- other views ---------- */
function drawRecent(){$("#recent").innerHTML=hist.length?'<span class="muted">Recent:</span>'+hist.slice(0,6).map((h,i)=>`<button data-re="${i}">${esc(h.q)}</button>`).join(""):""}
function drawHist(){$("#hist").innerHTML=hist.length?hist.map((h,i)=>`<div><b>${esc(h.q)}</b><span class="tag">${h.depth}</span><span class="muted small">${esc(h.t.slice(0,16).replace("T"," "))}</span><button class="ghost" data-re="${i}">Search again</button></div>`).join(""):'<p class="muted">No searches yet. Start one from Overview.</p>'}
const SL={found:"Found",opened:"Opened",verified:"Verified (manual)"};
function drawSaved(){$("#nsaved").textContent=saved.length||"";$("#inv2").value=$("#inv").value||LS.get("inv","");
  $("#saved").innerHTML=saved.length?saved.map((x,i)=>`<div class="r saved-item">${card(x,[],"")}<select data-st="${i}" aria-label="Verification status">${Object.entries(SL).map(([k,v])=>`<option value="${k}" ${x.status===k?"selected":""}>${v}</option>`).join("")}</select> <button class="ghost" data-del="${i}">Remove</button><textarea data-note="${i}" placeholder="Verification notes: how did you confirm this concerns the right person?">${esc(x.note)}</textarea></div>`).join(""):'<p class="muted">Nothing saved. Use Save Result on any search result.</p>'}
function fillCfg(){["gkey","gcx","ykey","proxy"].forEach(k=>$("#"+k).value=cfg[k]||"")}
function report(){
  if(!saved.length)return alert("Save at least one result first.");
  const t=$("#inv2").value||"Untitled investigation";LS.set("inv",t);
  const used=SRC.filter(s=>st[s.id]?.s==="ok").map(s=>s.name).join(", ")||"none in this session";
  $("#report").innerHTML=`<h1>${esc(t)}</h1><div>Search keyword: <b>${esc(cur.q||hist[0]?.q||"-")}</b> | Report date: ${new Date().toISOString().slice(0,10)}</div><div>Sources queried: ${esc(used)}</div>
<p>Findings below were located through public sources and are not confirmed facts. A name match does not establish identity. Status reflects the investigator's own verification.</p>`+
  saved.map(x=>`<div class="it"><h2>${esc(x.title)}</h2><div class="u">${esc(x.url)}</div><div>${esc(x.dom)} | ${esc(x.type)} | via ${esc(x.src)} | Status: ${SL[x.status]}</div><div>Published: ${esc(day(x.pub)||"not available")}${x.snap?" | Snapshot: "+esc(x.snap):""} | Retrieved: ${esc(day(x.fetched))}</div>${x.snip?`<div>${esc(x.snip)}</div>`:""}<div><i>Verification notes:</i> ${esc(x.note||"none")}</div></div>`).join("");
  window.print();
}

/* ---------- navigation & events ---------- */
function go(v){
  if(v==="new"){$("#q").value="";$("#inv").value="";res=[];st={};$("#results").innerHTML="";$("#bar").hidden=true;$("#planbox").hidden=true;$("#ext").innerHTML="";srcDraw();v="overview";$("#q").focus()}
  $$("main>section").forEach(s=>s.hidden=s.id!=="v-"+v);
  $$(".side button").forEach(b=>b.classList.toggle("on",b.dataset.go===v));
  $("#side").classList.remove("open");$("#scrim").classList.remove("open");
  ({history:drawHist,saved:drawSaved,sources:srcDraw,settings:fillCfg,overview:drawRecent}[v]||(()=>{}))();scrollTo(0,0)}
function run(q,d){q=q.trim();const m=$("#msg");
  if(q.length<2||!/[\p{L}\p{N}]/u.test(q)){m.textContent="Enter at least 2 characters containing letters or numbers.";m.hidden=false;return}
  m.hidden=true;$("#q").value=q;$(`input[name=depth][value=${d}]`).checked=true;$("#depthnote").textContent=NOTE[d];go("overview");search(q,d)}
document.addEventListener("click",e=>{const b=e.target.closest("button,a");if(!b)return;const d=b.dataset;
  if(d.go)go(d.go);
  else if(d.t){ftype=d.t;draw()}
  else if(d.re!=null){const h=hist[d.re];run(h.q,h.depth)}
  else if(d.save){const x=res.find(r=>r.k==d.save);if(x&&!saved.some(s=>s.url===x.url)){saved.push({...x,status:opened.includes(x.url)?"opened":"found",note:"",savedAt:new Date().toISOString()});LS.set("saved",saved);draw();$("#nsaved").textContent=saved.length}}
  else if(d.del!=null){saved.splice(d.del,1);LS.set("saved",saved);drawSaved()}
  else if(d.open!=null){if(!opened.includes(d.open)){opened.push(d.open);LS.set("opened",opened);const s=saved.find(x=>x.url===d.open);if(s&&s.status==="found"){s.status="opened";LS.set("saved",saved)}b.parentElement.querySelector(".state").textContent="opened, not verified"}}
  else if(b.id==="tl"){tl=tl?0:1;draw()}
  else if(b.id==="cmpbtn"){const [a,c]=cmp.map(k=>res.find(r=>r.k==k)).sort((p,q)=>p.ts.localeCompare(q.ts));
    if(a.orig!==c.orig)alert("Pick two snapshots of the same URL.");else window.open(`https://web.archive.org/web/diff/${a.ts}/${c.ts}/${a.orig}`,"_blank","noopener")}
  else if(b.id==="menu"){$("#side").classList.toggle("open");$("#scrim").classList.toggle("open")}
  else if(b.id==="clearhist"){hist=[];LS.set("hist",hist);drawHist()}
  else if(b.id==="export")report();
  else if(b.id==="wipe"&&confirm("Delete history, saved results, and API keys from this browser?")){["cfg","hist","saved","opened","inv"].forEach(k=>localStorage.removeItem("nt."+k));location.reload()}
});
$("#scrim").onclick=()=>{$("#side").classList.remove("open");$("#scrim").classList.remove("open")};
$("#sf").onsubmit=e=>{e.preventDefault();LS.set("inv",$("#inv").value);run($("#q").value,$("input[name=depth]:checked").value)};
$$("input[name=depth]").forEach(r=>r.onchange=()=>$("#depthnote").textContent=NOTE[r.value]);
$("#sort").onchange=draw;
document.addEventListener("change",e=>{const t=e.target;
  if(t.dataset.cmp!=null){const k=+t.dataset.cmp;cmp=t.checked?[...cmp,k].slice(-2):cmp.filter(x=>x!==k);draw()}
  if(t.dataset.st!=null){saved[t.dataset.st].status=t.value;LS.set("saved",saved)}});
document.addEventListener("input",e=>{const t=e.target;if(t.dataset.note!=null){saved[t.dataset.note].note=t.value;LS.set("saved",saved)}});
$("#cf").onsubmit=e=>{e.preventDefault();cfg={gkey:$("#gkey").value.trim(),gcx:$("#gcx").value.trim(),ykey:$("#ykey").value.trim(),proxy:$("#proxy").value.trim().replace(/\/$/,"")};LS.set("cfg",cfg);srcDraw();const m=$("#cmsg");m.textContent="Settings saved.";m.hidden=false};
$("#depthnote").textContent=NOTE.standard;$("#nsaved").textContent=saved.length||"";srcDraw();go("overview");
