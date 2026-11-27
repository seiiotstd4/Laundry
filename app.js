'use strict';
const KEY='laundrylog.v1';
const DEF=["Shirts","T-shirts","Trousers","Jeans","Shorts","Innerwear","Socks (pairs)","Towels","Bedsheets","Pillow covers","Others"];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const num=(v,max)=>{v=Number(v);return Number.isFinite(v)?Math.max(0,Math.min(max,v)):0};
const str=(v,n=200)=>typeof v==='string'?v.slice(0,n):'';
// Validates and cleans ANY data (stored or imported) so nothing unexpected can reach the page.
function norm(s){
 if(!s||!Array.isArray(s.cats)||!Array.isArray(s.handovers))return null;
 return{cur:str(s.cur,4)||'₹',last:str(s.last),
  cats:s.cats.map(c=>typeof c==='string'?{name:str(c,60),rate:0}:{name:str(c&&c.name,60),rate:num(c&&c.rate,100000)}).filter(c=>c.name),
  handovers:s.handovers.filter(Boolean).map(h=>({id:str(h.id,40).replace(/[^a-z0-9]/gi,'')||uid(),date:str(h.date,30),provider:str(h.provider),notes:str(h.notes,2000),returned:h.returned?str(h.returned,30):null,
   lines:Array.isArray(h.lines)?h.lines.filter(Boolean).map(l=>({name:str(l.name,60),out:num(l.out,999),back:num(l.back,999),rate:num(l.rate,100000)})):[]}))};
}
function load(){try{const s=norm(JSON.parse(localStorage.getItem(KEY)));if(s)return s}catch(e){}return{cur:'₹',last:'',cats:DEF.map(n=>({name:n,rate:0})),handovers:[]}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){alert('Could not save data on this device.')}}
let S=load(),view={n:'list'},draft=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleString([],{dateStyle:'medium',timeStyle:'short'})};
const nowLocal=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
const mny=n=>S.cur+(Math.round(n*100)/100).toLocaleString(undefined,{maximumFractionDigits:2});
const $m=n=>esc(mny(n));
const out=h=>h.lines.reduce((a,l)=>a+l.out,0), back=h=>h.lines.reduce((a,l)=>a+l.back,0);
const amt=h=>h.lines.reduce((a,l)=>a+l.out*l.rate,0), amtBack=h=>h.lines.reduce((a,l)=>a+l.back*l.rate,0);
const mism=h=>!!h.returned&&h.lines.some(l=>l.out!==l.back);
const get=id=>S.handovers.find(h=>h.id===id);
function summary(h){let t='Laundry handover – '+fmt(h.date)+'\n';if(h.provider)t+='Provider: '+h.provider+'\n';t+='\n';
 h.lines.forEach(l=>{t+='• '+l.name+': '+l.out+(l.rate?' × '+mny(l.rate)+' = '+mny(l.out*l.rate):'')+(h.returned?'  (received '+l.back+')':'')+'\n'});
 t+='\nTotal items given: '+out(h);if(amt(h))t+='\nTotal amount: '+mny(amt(h));
 if(h.returned){t+='\nTotal items received: '+back(h);if(mism(h)&&amt(h))t+='\nValue of items received: '+mny(amtBack(h))}
 if(h.notes)t+='\n\nNotes: '+h.notes;return t}
async function share(text){try{if(navigator.share){await navigator.share({text});return}}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(text);alert('Copied to clipboard.')}catch(e){prompt('Copy this:',text)}}
const stp=(act,i,v)=>`<div class="stp"><button data-a="${act}-" data-i="${i}">−</button><span>${v}</span><button data-a="${act}+" data-i="${i}">+</button></div>`;
function go(v){view=v;render();window.scrollTo(0,0)}
function render(){
 const h=$('hd'),m=$('app');
 if(view.n==='list'){
  h.innerHTML=`<h1>Laundry</h1><button data-a="cats">Settings</button><button data-a="backup">Backup</button><button class="pri" data-a="new">+ New</button>`;
  const L=[...S.handovers].sort((a,b)=>b.date.localeCompare(a.date));
  m.innerHTML=L.length?`<div class="card">`+L.map(x=>`<div class="row item" data-a="open" data-id="${esc(x.id)}"><div class="grow"><b>${esc(x.provider||'Laundry')}</b><div class="mute">${esc(fmt(x.date))}</div></div><div style="text-align:right"><div>${out(x)} items${amt(x)?' · '+$m(amt(x)):''}</div>${mism(x)?'<div class="st bad">⚠ Mismatch</div>':x.returned?'<div class="st ok">✓ Returned</div>':'<div class="st warn">● With provider</div>'}</div></div>`).join('')+`</div>`
   :`<div class="empty">No handovers yet.<br>Tap <b>+ New</b> to record the items you hand over.</div>`;
 }else if(view.n==='new'){
  const d=draft;let tot=0,sum=0;S.cats.forEach(c=>{const n=d.counts[c.name]||0;tot+=n;sum+=n*c.rate});
  h.innerHTML=`<button data-a="back">Cancel</button><h1>${tot} items${sum?' · '+$m(sum):''}</h1><button class="pri" data-a="save" ${tot?'':'disabled'}>Save</button>`;
  m.innerHTML=`<div class="card"><div class="row"><input id="f-prov" placeholder="Service provider (optional)" maxlength="200" value="${esc(d.provider)}"></div><div class="row"><input id="f-date" type="datetime-local" value="${esc(d.date)}"></div></div>
  <h3>Items given</h3><div class="card">${S.cats.map((c,i)=>{const n=d.counts[c.name]||0;return`<div class="row"><div class="grow">${esc(c.name)}<div class="mute">${c.rate?$m(c.rate)+' each'+(n?' · '+$m(n*c.rate):''):'no rate set'}</div></div>${stp('c',i,n)}</div>`}).join('')}</div>
  <h3>Notes</h3><div class="card"><div class="row"><textarea id="f-notes" rows="2" maxlength="2000" placeholder="e.g. stain on blue shirt">${esc(d.notes)}</textarea></div></div>
  <div class="card"><div class="row tot"><div class="grow">Total</div>${tot} items${sum?' · '+$m(sum):''}</div></div>`;
 }else if(view.n==='detail'){
  const x=get(view.id);if(!x)return go({n:'list'});
  h.innerHTML=`<button data-a="back">‹ Back</button><h1>${esc(x.provider||'Handover')}</h1><button data-a="share">Share</button>`;
  m.innerHTML=`<div class="card"><div class="row"><div class="grow">Given</div>${esc(fmt(x.date))}</div>${x.returned?`<div class="row"><div class="grow">Received</div>${esc(fmt(x.returned))}</div>`:''}</div>
  <h3>${x.returned?'Given vs received':'Items given'}</h3><div class="card">${x.lines.map((l,i)=>{const r=l.rate?`<div class="mute">${l.out} × ${$m(l.rate)} = ${$m(l.out*l.rate)}</div>`:'';
   return x.returned?`<div class="row"><div class="grow">${esc(l.name)}<div class="mute ${l.out!==l.back?'bad':''}">${l.out} → ${l.back}</div>${r}</div>${stp('b',i,l.back)}</div>`:`<div class="row"><div class="grow">${esc(l.name)}${r}</div><b>${l.out}</b></div>`}).join('')}
  <div class="row tot"><div class="grow">Total</div>${x.returned?out(x)+' → '+back(x):out(x)+' items'}</div>
  ${amt(x)?`<div class="row tot"><div class="grow">Amount</div>${$m(amt(x))}</div>`:''}
  ${x.returned&&mism(x)&&amt(x)?`<div class="row"><div class="grow mute">Value of items received</div>${$m(amtBack(x))}</div>`:''}</div>
  ${x.notes?`<h3>Notes</h3><div class="card"><div class="row">${esc(x.notes)}</div></div>`:''}
  <div class="card">${x.returned?`<div class="row"><button data-a="unret">Mark as not returned</button></div><div class="row mute">Adjust received counts above if anything is missing.</div>`:`<div class="row"><button class="pri" data-a="ret">Laundry received – check counts</button></div>`}
  <div class="row"><button class="bad" data-a="del">Delete this handover</button></div></div>`;
 }else if(view.n==='cats'){
  h.innerHTML=`<button data-a="back">‹ Back</button><h1>Settings</h1><span></span>`;
  m.innerHTML=`<h3>Currency symbol</h3><div class="card"><div class="row"><div class="grow">Symbol shown with amounts</div><input class="cur" id="f-cur" maxlength="4" value="${esc(S.cur)}"></div></div>
  <h3>Categories &amp; rate per item</h3><div class="card">${S.cats.map((c,i)=>`<div class="row"><div class="grow">${esc(c.name)}</div><input class="rate" type="number" inputmode="decimal" min="0" step="any" placeholder="Rate" data-rate="${i}" value="${c.rate||''}"><button data-a="up" data-i="${i}">↑</button><button data-a="dn" data-i="${i}">↓</button><button class="bad" data-a="rmcat" data-i="${i}">✕</button></div>`).join('')}</div>
  <h3>Add category</h3><div class="card"><div class="row"><input id="f-newcat" placeholder="Name" maxlength="60"><input class="rate" id="f-newrate" type="number" inputmode="decimal" min="0" step="any" placeholder="Rate"><button class="pri" data-a="addcat">Add</button></div></div>
  <p class="mute">Rates apply to new handovers. Past handovers keep the rate they were saved with.</p>`;
 }else if(view.n==='backup'){
  h.innerHTML=`<button data-a="back">‹ Back</button><h1>Backup</h1><span></span>`;
  m.innerHTML=`<p class="mute">Data lives only on this device. Use backup to keep a copy or move records to another device.</p>
  <div class="card"><div class="row"><button data-a="export">Share / copy backup</button></div></div>
  <h3>Restore</h3><div class="card"><div class="row"><textarea id="f-imp" rows="5" placeholder="Paste backup text here"></textarea></div><div class="row"><button data-a="import" class="bad">Replace my data with this backup</button></div></div>`;
 }
}
document.addEventListener('input',e=>{const t=e.target;
 if(t.dataset.rate!==undefined){S.cats[+t.dataset.rate].rate=num(t.value,100000);save();return}
 if(t.id==='f-cur'){S.cur=str(t.value,4)||'₹';save();return}
 if(!draft)return;
 if(t.id==='f-prov')draft.provider=t.value;else if(t.id==='f-date')draft.date=t.value;else if(t.id==='f-notes')draft.notes=t.value});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,i=+b.dataset.i;
 if(a==='new'){draft={provider:S.last||'',date:nowLocal(),notes:'',counts:{}};go({n:'new'})}
 else if(a==='back')go({n:'list'});
 else if(a==='cats')go({n:'cats'});
 else if(a==='backup')go({n:'backup'});
 else if(a==='open')go({n:'detail',id:b.dataset.id});
 else if(a==='c+'||a==='c-'){const c=S.cats[i].name;draft.counts[c]=Math.max(0,Math.min(999,(draft.counts[c]||0)+(a==='c+'?1:-1)));render()}
 else if(a==='save'){const lines=S.cats.filter(c=>draft.counts[c.name]>0).map(c=>({name:c.name,out:draft.counts[c.name],back:0,rate:c.rate}));
  S.handovers.push({id:uid(),date:draft.date||nowLocal(),provider:draft.provider.trim(),notes:draft.notes.trim(),returned:null,lines});
  S.last=draft.provider.trim();save();draft=null;go({n:'list'})}
 else if(a==='b+'||a==='b-'){const l=get(view.id).lines[i];l.back=Math.max(0,Math.min(999,l.back+(a==='b+'?1:-1)));save();render()}
 else if(a==='ret'){const x=get(view.id);x.lines.forEach(l=>l.back=l.out);x.returned=nowLocal();save();render()}
 else if(a==='unret'){get(view.id).returned=null;save();render()}
 else if(a==='share')share(summary(get(view.id)));
 else if(a==='del'){if(confirm('Delete this handover?')){S.handovers=S.handovers.filter(h=>h.id!==view.id);save();go({n:'list'})}}
 else if(a==='addcat'){const v=$('f-newcat').value.trim();if(v&&!S.cats.some(c=>c.name===v)){S.cats.push({name:v,rate:num($('f-newrate').value,100000)});save();render()}}
 else if(a==='rmcat'){S.cats.splice(i,1);save();render()}
 else if(a==='up'&&i>0){[S.cats[i-1],S.cats[i]]=[S.cats[i],S.cats[i-1]];save();render()}
 else if(a==='dn'&&i<S.cats.length-1){[S.cats[i+1],S.cats[i]]=[S.cats[i],S.cats[i+1]];save();render()}
 else if(a==='export')share(JSON.stringify(S));
 else if(a==='import'){let s=null;try{s=norm(JSON.parse($('f-imp').value))}catch(x){}
  if(!s)return alert('That does not look like a valid backup.');
  if(confirm('Replace all current data with this backup?')){S=s;save();go({n:'list'})}}
});
render();
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
