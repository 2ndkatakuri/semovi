'use strict';
// Fotos e PDFs públicos: o Apps Script converte o caminho gravado na planilha em ID do arquivo no Drive.
const API=(window.OBRABI?.api||'').trim();
async function apiPost(body){const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});
  if(!r.ok)throw Error('Servidor respondeu HTTP '+r.status);const j=await r.json();if(j.error)throw Error(j.error);return j}
const Drive={ready:!!API,cache:new Map(),pending:new Map(),timer:0,
  // cada frente tem sua própria pasta: a chave inclui a frente
  file(path,front=S.f.id){const key=front+'|'+path;
    if(!this.cache.has(key)){const p=new Promise((ok,no)=>{this.pending.set(key,{front,path,ok,no});clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),60)});
      this.cache.set(key,p);p.catch(()=>this.cache.delete(key))}return this.cache.get(key)},
  async flush(){const all=[...this.pending.values()];this.pending.clear();
    for(const front of new Set(all.map(x=>x.front))){const list=all.filter(x=>x.front===front);
      for(let i=0;i<list.length;i+=24){const lote=list.slice(i,i+24);
        try{const{files}=await apiPost({action:'files',front,paths:lote.map(x=>x.path)});
          for(const h of lote){const id=files[h.path];if(!id)this.cache.delete(front+'|'+h.path);
            h.ok(id?{id,thumb:`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w500`,full:`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w2000`,view:`https://drive.google.com/file/d/${encodeURIComponent(id)}/view`}:null)}
        }catch(e){lote.forEach(x=>x.no(e))}}}},
  async paint(el){const msg=el.querySelector('span');
    try{const f=await this.file(el.dataset.path);if(!f){msg.textContent='não encontrada';return}
      const img=new Image();img.referrerPolicy='no-referrer';img.alt='foto';img.onload=()=>msg.textContent='';
      img.onerror=()=>{img.remove();msg.textContent='sem acesso público'};img.src=f.thumb;el.prepend(img);
    }catch(e){msg.textContent='erro ao carregar'}},
};
const lazy=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){lazy.unobserve(e.target);if(Drive.ready)Drive.paint(e.target)}}),{rootMargin:'150px'});
const phHTML=(path,cap='')=>`<div class="ph" data-path="${esc(path)}"><span>${Drive.ready?'carregando…':'🖼 foto indisponível'}</span>${cap?`<b>${esc(cap)}</b>`:''}</div>`;
function hydrate(root){$$('.ph',root).forEach(el=>{lazy.observe(el);el.onclick=ev=>{ev.stopPropagation();openPhoto(el.dataset.path)}})}
async function openPhoto(path){
  if(!Drive.ready)return toast('As fotos ainda não foram ativadas.');
  modal(`<h2>Foto</h2><p id="pv">Carregando…</p>`);
  try{const f=await Drive.file(path);if(!f)throw Error('Arquivo não encontrado.');
    $('#pv').innerHTML=`<img class="full" referrerpolicy="no-referrer" src="${f.full}" alt="foto"><p class="row"><a class="btn" target="_blank" rel="noopener" href="${f.view}">Abrir no Drive / baixar</a></p>`}
  catch(e){$('#pv').textContent=e.message}
}
