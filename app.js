'use strict';
const KEY='laundrylog.v1';
const DEF=["Shirts","T-shirts","Trousers","Jeans","Shorts","Innerwear","Socks (pairs)","Towels","Bedsheets","Pillow covers","Others"];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const num=(v,max)=>{v=Number(v);return Number.isFinite(v)?Math.max(0,Math.min(max,v)):0};
const str=(v,n=200)=>typeof v==='string'?v.slice(0,n):'';
// Validates and cleans ANY data (stored or imported) so nothing unexpected can reach the page.
function norm(s){
 if(!s||!Array.isArray(s.cats)||!Array.isArray(s.handovers))return null;
 return{su:'su' in s?num(s.su,9e15):1,cur:str(s.cur,4)||'₹',last:str(s.last),
  cats:s.cats.map(c=>typeof c==='string'?{name:str(c,60),rate:0}:{name:str(c&&c.name,60),rate:num(c&&c.rate,100000)}).filter(c=>c.name),
  handovers:s.handovers.filter(Boolean).map(h=>({id:str(h.id,40).replace(/[^a-z0-9]/gi,'')||uid(),u:'u' in h?num(h.u,9e15):1,x:!!h.x,date:str(h.date,30),provider:str(h.provider),notes:str(h.notes,2000),returned:h.returned?str(h.returned,30):null,
   lines:Array.isArray(h.lines)?h.lines.filter(Boolean).map(l=>({name:str(l.name,60),out:num(l.out,999),back:num(l.back,999),rate:num(l.rate,100000)})):[]}))};
}
function load(){try{const s=norm(JSON.parse(localStorage.getItem(KEY)));if(s)return s}catch(e){}return{su:0,cur:'₹',last:'',cats:DEF.map(n=>({name:n,rate:0})),handovers:[]}}
function localSave(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){alert('Could not save data on this device.')}}
function save(t){if(t==='s')S.su=Date.now();else if(t&&t.id)t.u=Date.now();localSave();sched()}
let S=load(),view={n:'list'},draft=null;
const $=id=>document.getElementById(id);
const PK='laundrylog.pass';
const pass=()=>{try{return localStorage.getItem(PK)||''}catch(e){return''}};
let syncMsg='',st=null,busy=false;
function sched(){if(!pass())return;clearTimeout(st);st=setTimeout(sync,1500)}
// Merge rule: each handover is kept from whichever side changed it last; settings (categories, rates, currency) likewise as one unit.
function mergeS(a,b){const base=b.su>a.su?b:a,m=new Map();
 [...a.handovers,...b.handovers].forEach(h=>{const o=m.get(h.id);if(!o||h.u>o.u)m.set(h.id,h)});
 return{su:Math.max(a.su,b.su),cur:base.cur,last:a.last,cats:base.cats,handovers:[...m.values()]}}
async function sync(){
 if(busy||!pass())return;busy=true;syncMsg='Syncing…';ui();
 try{const r=await fetch('api/sync',{method:'POST',headers:{'Content-Type':'application/json','X-Pass':pass()},body:JSON.stringify(S)});
  if(r.status===401)syncMsg='Wrong passcode';
  else if(r.status===429)syncMsg='Too many attempts – wait a minute';
  else if(!r.ok)syncMsg='Server not reachable here';
  else{const s=norm(await r.json());if(s){S=mergeS(S,s);localSave();syncMsg='Synced '+new Date().toLocaleTimeString([],{timeStyle:'short'})}}
 }catch(e){syncMsg='Offline – will retry'}
 busy=false;ui()}
function ui(){if(view.n==='list'||view.n==='detail')render();else{const el=$('f-sync');if(el)el.textContent=syncMsg}}

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleString([],{dateStyle:'medium',timeStyle:'short'})};
const nowLocal=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
const mny=n=>S.cur+(Math.round(n*100)/100).toLocaleString(undefined,{maximumFractionDigits:2});
const $m=n=>esc(mny(n));
const out=h=>h.lines.reduce((a,l)=>a+l.out,0), back=h=>h.lines.reduce((a,l)=>a+l.back,0);
const amt=h=>h.lines.reduce((a,l)=>a+l.out*l.rate,0), amtBack=h=>h.lines.reduce((a,l)=>a+l.back*l.rate,0);
const mism=h=>!!h.returned&&h.lines.some(l=>l.out!==l.back);
const get=id=>S.handovers.find(h=>h.id===id&&!h.x);
function summary(h){let t='Laundry handover – '+fmt(h.date)+'\n';if(h.provider)t+='Provider: '+h.provider+'\n';t+='\n';
 h.lines.forEach(l=>{t+='• '+l.name+': '+l.out+(l.rate?' × '+mny(l.rate)+' = '+mny(l.out*l.rate):'')+(h.returned?'  (received '+l.back+')':'')+'\n'});
 t+='\nTotal items given: '+out(h);if(amt(h))t+='\nTotal amount: '+mny(amt(h));
 if(h.returned){t+='\nTotal items received: '+back(h);if(mism(h)&&amt(h))t+='\nValue of items received: '+mny(amtBack(h))}
 if(h.notes)t+='\n\nNotes: '+h.notes;return t}
async function share(text){try{if(navigator.share){await navigator.share({text});return}}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text);alert('Copied to clipboard.')}catch(e){prompt('Copy this:',text)}}
const stp=(act,i,v)=>`<div class="stp"><button data-a="${act}-" data-i="${i}">−</button><input class="num" type="number" inputmode="numeric" min="0" max="999" step="1" data-n="${act}" data-i="${i}" value="${v}"><button data-a="${act}+" data-i="${i}">+</button></div>`;
const rateLine=(c,n)=>c.rate?$m(c.rate)+' each'+(n?' · '+$m(n*c.rate):''):'no rate set';
// Update totals in place while typing (a full redraw would close the keyboard).
function refreshNew(){let tot=0,sum=0;
 S.cats.forEach((c,i)=>{const n=draft.counts[c.name]||0;tot+=n;sum+=n*c.rate;const el=$('r-'+i);if(el)el.innerHTML=rateLine(c,n)});
 const t=tot+' items'+(sum?' · '+mny(sum):'');
 $('h-title').textContent=t;$('t-tot').textContent=t;$('h-save').disabled=!tot}
function refreshDetail(){const x=get(view.id);if(!x)return;
 x.lines.forEach((l,i)=>{const el=$('d-'+i);if(el){el.textContent=l.out+' → '+l.back;el.className='mute'+(l.out!==l.back?' bad':'')}});
 $('d-tot').textContent=out(x)+' → '+back(x);
 const r=$('d-valrow');if(r){r.style.display=mism(x)?'':'none';$('d-val').textContent=mny(amtBack(x))}}
function go(v){view=v;render();window.scrollTo(0,0)}
function render(){
 const h=$('hd'),m=$('app');
 if(view.n==='list'){
  h.innerHTML=`<h1>Laundry</h1><button data-a="cats">Settings</button><button data-a="backup">Backup</button><button class="pri" data-a="new">+ New</button>`;
  const L=S.handovers.filter(h=>!h.x).sort((a,b)=>b.date.localeCompare(a.date));
  m.innerHTML=L.length?`<div class="card">`+L.map(x=>`<div class="row item" data-a="open" data-id="${esc(x.id)}"><div class="grow"><b>${esc(x.provider||'Laundry')}</b><div class="mute">${esc(fmt(x.date))}</div></div><div style="text-align:right"><div>${out(x)} items${amt(x)?' · '+$m(amt(x)):''}</div>${mism(x)?'<div class="st bad">⚠ Mismatch</div>':x.returned?'<div class="st ok">✓ Returned</div>':'<div class="st warn">● With provider</div>'}</div></div>`).join('')+`</div>`
   :`<div class="empty">No handovers yet.<br>Tap <b>+ New</b> to record the items you hand over.</div>`;
 if(pass())m.innerHTML+=`<div class="mute" style="text-align:center;margin-top:10px">${esc(syncMsg)}</div>`;
 }else if(view.n==='new'){
  const d=draft;let tot=0,sum=0;S.cats.forEach(c=>{const n=d.counts[c.name]||0;tot+=n;sum+=n*c.rate});
  h.innerHTML=`<button data-a="back">Cancel</button><h1 id="h-title">${tot} items${sum?' · '+$m(sum):''}</h1><button class="pri" id="h-save" data-a="save" ${tot?'':'disabled'}>Save</button>`;
  m.innerHTML=`<div class="card"><div class="row"><input id="f-prov" placeholder="Service provider (optional)" maxlength="200" value="${esc(d.provider)}"></div><div class="row"><input id="f-date" type="datetime-local" value="${esc(d.date)}"></div></div>
  <h3>Items given</h3><div class="card">${S.cats.map((c,i)=>{const n=d.counts[c.name]||0;return`<div class="row"><div class="grow">${esc(c.name)}<div class="mute" id="r-${i}">${rateLine(c,n)}</div></div>${stp('c',i,n)}</div>`}).join('')}</div>
  <h3>Notes</h3><div class="card"><div class="row"><textarea id="f-notes" rows="2" maxlength="2000" placeholder="e.g. stain on blue shirt">${esc(d.notes)}</textarea></div></div>
  <div class="card"><div class="row tot"><div class="grow">Total</div><span id="t-tot">${tot} items${sum?' · '+$m(sum):''}</span></div></div>`;
 }else if(view.n==='detail'){
  const x=get(view.id);if(!x)return go({n:'list'});
  h.innerHTML=`<button data-a="back">‹ Back</button><h1>${esc(x.provider||'Handover')}</h1><button data-a="share">Share</button>`;
  m.innerHTML=`<div class="card"><div class="row"><div class="grow">Given</div>${esc(fmt(x.date))}</div>${x.returned?`<div class="row"><div class="grow">Received</div>${esc(fmt(x.returned))}</div>`:''}</div>
  <h3>${x.returned?'Given vs received':'Items given'}</h3><div class="card">${x.lines.map((l,i)=>{const r=l.rate?`<div class="mute">${l.out} × ${$m(l.rate)} = ${$m(l.out*l.rate)}</div>`:'';
   return x.returned?`<div class="row"><div class="grow">${esc(l.name)}<div id="d-${i}" class="mute${l.out!==l.back?' bad':''}">${l.out} → ${l.back}</div>${r}</div>${stp('b',i,l.back)}</div>`:`<div class="row"><div class="grow">${esc(l.name)}${r}</div><b>${l.out}</b></div>`}).join('')}
  <div class="row tot"><div class="grow">Total</div><span id="d-tot">${x.returned?out(x)+' → '+back(x):out(x)+' items'}</span></div>
  ${amt(x)?`<div class="row tot"><div class="grow">Amount</div>${$m(amt(x))}</div>`:''}
  ${x.returned&&amt(x)?`<div class="row" id="d-valrow" style="${mism(x)?'':'display:none'}"><div class="grow mute">Value of items received</div><span id="d-val">${$m(amtBack(x))}</span></div>`:''}</div>
  ${x.notes?`<h3>Notes</h3><div class="card"><div class="row">${esc(x.notes)}</div></div>`:''}
  <div class="card">${x.returned?`<div class="row"><button data-a="unret">Mark as not returned</button></div><div class="row mute">Adjust received counts above if anything is missing.</div>`:`<div class="row"><button class="pri" data-a="ret">Laundry received – check counts</button></div>`}
  <div class="row"><button class="bad" data-a="del">Delete this handover</button></div></div>`;
 }else if(view.n==='cats'){
  h.innerHTML=`<button data-a="back">‹ Back</button><h1>Settings</h1><span></span>`;
  m.innerHTML=`<h3>Sync with other phones</h3><div class="card"><div class="row"><input id="f-pass" type="password" autocomplete="off" placeholder="Household passcode" value="${esc(pass())}"></div><div class="row"><div class="grow mute" id="f-sync">${esc(pass()?syncMsg:'Not syncing – enter the passcode from your server')}</div><button data-a="syncnow">Sync now</button></div></div>
  <h3>Currency symbol</h3><div class="card"><div class="row"><div class="grow">Symbol shown with amounts</div><input class="cur" id="f-cur" maxlength="4" value="${esc(S.cur)}"></div></div>
  <h3>Categories &amp; rate per item</h3><div class="card">${S.cats.map((c,i)=>`<div class="row"><div class="grow">${esc(c.name)}</div><input class="rate" type="number" inputmode="decimal" min="0" step="any" placeholder="Rate" data-rate="${i}" value="${c.rate||''}"><button data-a="up" data-i="${i}">↑</button><button data-a="dn" data-i="${i}">↓</button><button class="bad" data-a="rmcat" data-i="${i}">✕</button></div>`).join('')}</div>
  <h3>Add category</h3><div class="card"><div class="row"><input id="f-newcat" placeholder="Name" maxlength="60"><input class="rate" id="f-newrate" type="number" inputmode="decimal" min="0" step="any" placeholder="Rate"><button class="pri" data-a="addcat">Add</button></div></div>
  <p class="mute">Rates apply to new handovers. Past handovers keep the rate they were saved with.</p>`;
 }else if(view.n==='backup'){
  h.innerHTML=`<button data-a="back">‹ Back</button><h1>Backup</h1><span></span>`;
  m.innerHTML=`<p class="mute">Data lives only on this device. Use backup to keep a copy or move records to another device.</p>
  <div class="card"><div class="row"><button data-a="export">Share / copy backup</button></div></div>
  <h3>Restore (newer records win)</h3><div class="card"><div class="row"><textarea id="f-imp" rows="5" placeholder="Paste backup text here"></textarea></div><div class="row"><button data-a="import" class="bad">Merge this backup into my data</button></div></div>`;
 }
}
document.addEventListener('focusin',e=>{if(e.target.classList&&e.target.classList.contains('num'))e.target.select()});
document.addEventListener('input',e=>{const t=e.target;
 if(t.dataset.n){const i=+t.dataset.i,v=Math.floor(num(t.value,999));
  if(t.dataset.n==='c'){draft.counts[S.cats[i].name]=v;refreshNew()}
  else if(t.dataset.n==='b'){const x=get(view.id);x.lines[i].back=v;save(x);refreshDetail()}
  return}
 if(t.dataset.rate!==undefined){S.cats[+t.dataset.rate].rate=num(t.value,100000);save('s');return}
 if(t.id==='f-cur'){S.cur=str(t.value,4)||'₹';save('s');return}
 if(t.id==='f-pass'){try{localStorage.setItem(PK,t.value.trim())}catch(x){}sched();return}
 if(!draft)return;
 if(t.id==='f-prov')draft.provider=t.value;else if(t.id==='f-date')draft.date=t.value;else if(t.id==='f-notes')draft.notes=t.value});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,i=+b.dataset.i;
 if(a==='new'){draft={provider:S.last||'',date:nowLocal(),notes:'',counts:{}};go({n:'new'})}
 else if(a==='back')go({n:'list'});
 else if(a==='cats')go({n:'cats'});
 else if(a==='backup')go({n:'backup'});
 else if(a==='open')go({n:'detail',id:b.dataset.id});
 else if(a==='syncnow')sync();
 else if(a==='c+'||a==='c-'){const c=S.cats[i].name;draft.counts[c]=Math.max(0,Math.min(999,(draft.counts[c]||0)+(a==='c+'?1:-1)));render()}
 else if(a==='save'){const lines=S.cats.filter(c=>draft.counts[c.name]>0).map(c=>({name:c.name,out:draft.counts[c.name],back:0,rate:c.rate}));
  S.handovers.push({id:uid(),u:Date.now(),x:false,date:draft.date||nowLocal(),provider:draft.provider.trim(),notes:draft.notes.trim(),returned:null,lines});
  S.last=draft.provider.trim();save();draft=null;go({n:'list'})}
 else if(a==='b+'||a==='b-'){const x=get(view.id),l=x.lines[i];l.back=Math.max(0,Math.min(999,l.back+(a==='b+'?1:-1)));save(x);render()}
 else if(a==='ret'){const x=get(view.id);x.lines.forEach(l=>l.back=l.out);x.returned=nowLocal();save(x);render()}
 else if(a==='unret'){const x=get(view.id);x.returned=null;save(x);render()}
 else if(a==='share')share(summary(get(view.id)));
 else if(a==='del'){if(confirm('Delete this handover on all synced phones?')){const d=get(view.id);d.x=true;d.lines=[];d.notes='';d.provider='';save(d);go({n:'list'})}}
 else if(a==='addcat'){const v=$('f-newcat').value.trim();if(v&&!S.cats.some(c=>c.name===v)){S.cats.push({name:v,rate:num($('f-newrate').value,100000)});save('s');render()}}
 else if(a==='rmcat'){S.cats.splice(i,1);save('s');render()}
 else if(a==='up'&&i>0){[S.cats[i-1],S.cats[i]]=[S.cats[i],S.cats[i-1]];save('s');render()}
 else if(a==='dn'&&i<S.cats.length-1){[S.cats[i+1],S.cats[i]]=[S.cats[i],S.cats[i+1]];save('s');render()}
 else if(a==='export')share(JSON.stringify(S));
 else if(a==='import'){let s=null;try{s=norm(JSON.parse($('f-imp').value))}catch(x){}
  if(!s)return alert('That does not look like a valid backup.');
  if(confirm('Merge this backup into your data? For each record the newer version wins.')){S=mergeS(S,s);localSave();sched();go({n:'list'})}}
});
render();sync();
setInterval(()=>{if(!document.hidden)sync()},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
addEventListener('online',sync);
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
