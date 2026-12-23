'use strict';
const KEY='obrabi.v1';
const DEMO='https://docs.google.com/spreadsheets/d/e/2PACX-1vQFOqvey9uCBDTnI58Ix8cgrviWi-PanUJpNggbQd06RvUzALy4gZpriQCDT45urbCqkAYFDMBOTTJt/pubhtml?gid=446318495&single=true';
let store={fronts:[],cur:null};try{store=JSON.parse(localStorage.getItem(KEY))||store}catch{}
const S={admin:false,dirty:false,f:null,rows:[],page:0,edit:false,filt:{from:'',to:'',q:'',v:{}},loaded:null};
const senha=()=>sessionStorage.getItem('obrabi.senha');
function save(){
  if(!S.admin)return;localStorage.setItem(KEY,JSON.stringify(store));
  if(!API)return;clearTimeout(S.pub);S.dirty=true;S.pub=setTimeout(publish,900);
}
async function publish(){if(S.offline)return toast('NÃO publicado: recarregue a página para ler a configuração atual antes de editar.');try{await apiPost({action:'save',senha:senha(),fronts:store.fronts});S.dirty=false;toast('Alterações publicadas')}catch(e){toast('NÃO publicado: '+e.message)}}
window.addEventListener('beforeunload',e=>{if(S.dirty){e.preventDefault();e.returnValue=''}});
function toast(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',4500)}
function modal(html){const m=$('#modal');m.innerHTML=`<div class="box"><button class="btn sm" style="float:right" id="mx">✕</button>${html}</div>`;m.classList.add('on');$('#mx').onclick=closeModal}
const closeModal=()=>$('#modal').classList.remove('on');

function filtered(o={}){const f={...S.filt,...o},q=f.q.toLowerCase();
  return S.rows.filter(r=>{
    if(f.from||f.to){const d=iso(toDate(r[S.f.dateCol]));if(!d||(f.from&&d<f.from)||(f.to&&d>f.to))return false}
    for(const[c,set]of Object.entries(f.v)){if(!set.length)continue;const col=colOf(S.f,c);const vals=col?.type==='multi'&&r[c]?r[c].split(/\s+,\s+/):[r[c]||'(vazio)'];if(!vals.some(v=>set.includes(v)))return false}
    return !q||Object.values(r).some(v=>v.toLowerCase().includes(q))})}
function crossFilter(col,v){const a=S.filt.v[col]||[];S.filt.v[col]=a.length===1&&a[0]===v?[]:[v];renderFilters();renderGrid()}

async function open(id){
  const f=store.fronts.find(x=>x.id===id)||store.fronts[0];S.f=f;store.cur=f?.id;S.page=0;S.filt={from:'',to:'',q:'',v:{}};S.rows=[];
  renderSide();renderTop();$('#filters').innerHTML=$('#tabs').innerHTML='';
  if(!f){$('#grid').innerHTML='<div class="empty">Nenhuma frente de serviço cadastrada.</div>';return}
  $('#grid').innerHTML='<div class="empty">Lendo a planilha…</div>';await reload();
}
async function reload(){
  const f=S.f;try{const{head,rows}=await fetchSheet(f.url);if(f!==S.f)return;S.rows=rows;S.loaded=new Date();
    if(!f.cols){Object.assign(f,makeFront(f.name,f.url,head,rows),{id:f.id});for(const c of f.cols)if(/^(zona rural|travessão \/ ramal|encarregado|atividades)$/i.test(c.name))c.filter=true;f.pages=defaultPages(f);save()}
    const missing=head.filter(h=>!colOf(f,h));if(missing.length){f.cols.push(...autoColumns(missing,rows));save()}
    renderTop();renderFilters();renderTabs();renderGrid();
  }catch(e){$('#grid').innerHTML=`<div class="empty">${esc(e.message)}<p><br><button class="btn" id="retry">Tentar de novo</button> <button class="btn" id="cfg">Configurar</button></p></div>`;$('#retry').onclick=reload;$('#cfg').onclick=()=>frontModal(f);if(!S.admin)$('#cfg').remove()}
}
function renderSide(){$('#fronts').innerHTML=store.fronts.map(f=>`<div class="front ${f.id===store.cur?'on':''}" data-id="${esc(f.id)}">${esc(f.name)}</div>`).join('');$$('.front').forEach(e=>e.onclick=()=>open(e.dataset.id))}
function renderTop(){const f=S.f;
  $('#top').innerHTML=f?`<h1>${esc(f.name)}<small>${S.loaded&&S.rows.length?`${fmt(S.rows.length)} registros · atualizado ${S.loaded.toLocaleTimeString('pt-BR').slice(0,5)}`:''}</small></h1>
   <button class="btn" data-a="reload">⟳ Atualizar</button><button class="btn edbtn" data-a="cfg">⚙ Configurar frente</button><button class="btn" data-a="csv">⬇ CSV</button><button class="btn" data-a="print">🖨 PDF</button><button class="btn" data-a="present">⛶ Apresentar</button>`:'<h1>Painel de obras</h1>';
  const acts={reload,cfg:()=>frontModal(f),csv:exportCSV,print:()=>window.print(),present:()=>{const on=document.body.classList.toggle('present');on?document.documentElement.requestFullscreen?.().catch(()=>{}):document.fullscreenElement&&document.exitFullscreen();setTimeout(renderGrid,300)}};
  $$('#top [data-a]').forEach(b=>b.onclick=()=>acts[b.dataset.a]())}
function exportCSV(){const cols=S.f.cols.filter(c=>c.type!=='ignore').map(c=>c.name);
  const safe=v=>/^[=+@]|^-(?![\d])/.test(v)?"'"+v:v;
  download(S.f.name+'.csv','\ufeff'+Papa.unparse({fields:cols,data:filtered().map(r=>cols.map(c=>safe(r[c]||'')))},{delimiter:';'}),'text/csv')}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click()}

function renderFilters(){const f=S.f,el=$('#filters'),x=S.filt,openSet=$$('details.ms[open]',el).map(d=>d.dataset.c);
  const fc=f.cols.filter(c=>c.filter&&c.type!=='date');
  el.innerHTML=(f.dateCol?`<select id="preset"><option value="">Período…</option><option value="all">Tudo</option><option value="30">Últimos 30 dias</option><option value="m">Este mês</option><option value="pm">Mês passado</option><option value="y">Este ano</option><option value="py">Ano passado</option></select><input type="date" id="from" value="${x.from}" title="De"><input type="date" id="to" value="${x.to}" title="Até">`:'')+
   fc.map(c=>{const sel=x.v[c.name]||[];const vals=[...groupBy(S.rows,c.name,c.type==='multi').keys()].sort((a,b)=>a.localeCompare(b,'pt',{numeric:true}));
    return `<details class="ms" data-c="${esc(c.name)}" ${openSet.includes(c.name)?'open':''}><summary class="btn ${sel.length?'active-f':''}">${esc(c.name)}${sel.length?` (${sel.length})`:''} ▾</summary><div><input type="search" placeholder="Buscar…">${vals.map(v=>`<label><input type="checkbox" value="${esc(v)}" ${sel.includes(v)?'checked':''}>${esc(v)}</label>`).join('')}</div></details>`}).join('')+
   `<input type="search" id="q" placeholder="🔍 Pesquisar em tudo" value="${esc(x.q)}"><button class="btn" id="clear">Limpar</button>`;
  const upd=()=>{renderFilters();renderGrid()};
  if(f.dateCol){$('#from').onchange=e=>{x.from=e.target.value;upd()};$('#to').onchange=e=>{x.to=e.target.value;upd()};
    $('#preset').onchange=e=>{const v=e.target.value,n=new Date(),y=n.getFullYear(),m=n.getMonth();const r={all:['',''],30:[new Date(y,m,n.getDate()-29),n],m:[new Date(y,m,1),n],pm:[new Date(y,m-1,1),new Date(y,m,0)],y:[new Date(y,0,1),n],py:[new Date(y-1,0,1),new Date(y-1,11,31)]}[v];if(!r)return;[x.from,x.to]=r.map(d=>d?iso(d):'');upd()}}
  $$('details.ms',el).forEach(d=>{$('input[type=search]',d).oninput=e=>$$('label',d).forEach(l=>l.style.display=l.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'':'none');
    d.onchange=e=>{if(e.target.type!=='checkbox')return;x.v[d.dataset.c]=$$('input:checked',d).map(i=>i.value);$('summary',d).classList.toggle('active-f',!!x.v[d.dataset.c].length);renderGrid()}});
  $('#q').oninput=e=>{clearTimeout(S.qt);S.qt=setTimeout(()=>{x.q=e.target.value;renderGrid()},250)};
  $('#clear').onclick=()=>{S.filt={from:'',to:'',q:'',v:{}};renderFilters();renderGrid()};
}
document.addEventListener('click',e=>$$('details.ms[open]').forEach(d=>{if(!d.contains(e.target)&&e.target.isConnected)d.open=false}));

function renderTabs(){const f=S.f;S.page=Math.min(S.page,f.pages.length-1);
  $('#tabs').innerHTML=f.pages.map((p,i)=>`<div class="tab ${i===S.page?'on':''}">${esc(S.admin?p.name:p.name.replace(' e qualidade',''))}</div>`).join('')+`<button class="btn sm edbtn" id="newP">＋ Aba</button><button class="btn sm edbtn" id="edP">✎ Aba</button><button class="btn sm edbtn" id="newW">＋ Painel</button>`;
  $$('.tab').forEach((t,i)=>t.onclick=()=>{S.page=i;renderTabs();renderGrid()});
  $('#newP').onclick=()=>{const n=prompt('Nome da nova aba:');if(n){f.pages.push({id:uid(),name:n,widgets:[]});S.page=f.pages.length-1;save();renderTabs();renderGrid()}};
  $('#edP').onclick=()=>{const p=f.pages[S.page];modal(`<h2>Editar aba</h2><div class="row"><label>Nome<input id="pn" value="${esc(p.name)}"></label></div><div class="row"><button class="btn primary" id="ps">Salvar</button><button class="btn danger" id="pd">Excluir aba</button></div>`);
    $('#ps').onclick=()=>{p.name=$('#pn').value||p.name;save();closeModal();renderTabs()};
    $('#pd').onclick=()=>{if(f.pages.length>1&&confirm('Excluir a aba e seus painéis?')){f.pages.splice(S.page,1);S.page=0;save();closeModal();renderTabs();renderGrid()}}};
  $('#newW').onclick=()=>widgetModal();
}
function renderGrid(){
  if(!S.f?.pages||!S.rows.length)return;charts.forEach(c=>c.dispose());charts=[];maps.forEach(m=>m.remove());maps=[];
  const g=$('#grid'),rows=filtered(),all=S.f.pages[S.page].widgets,ws=S.admin?all:all.filter(w=>w.type!=='quality');g.innerHTML='';
  if(!ws.length)g.innerHTML='<div class="empty">Aba vazia. Clique em <b>＋ Painel</b>.</div>';
  ws.forEach((w,i)=>{const c=document.createElement('article');c.className='card '+(w.type==='kpi'?'kpi':'');c.style.gridColumn=`span ${w.w||6}`;
    c.innerHTML=`<div class="ch" draggable="${S.admin}"><h3>${esc(w.title)}</h3><span class="tools"><button class="btn sm" title="Mover para antes">◀</button><button class="btn sm" title="Mover para depois">▶</button><button class="btn sm" title="Editar">✎</button><button class="btn sm danger" title="Excluir">✕</button></span></div><div class="body"></div>`;
    g.append(c);
    const[l,r,e,d]=$$('.tools button',c),move=(a,b)=>{if(b<0||b>=ws.length)return;ws.splice(b,0,...ws.splice(a,1));save();renderGrid()};
    l.onclick=()=>move(i,i-1);r.onclick=()=>move(i,i+1);e.onclick=()=>widgetModal(w);d.onclick=()=>{if(confirm('Excluir este painel?')){ws.splice(i,1);save();renderGrid()}};
    const h=$('.ch',c);h.ondragstart=ev=>{ev.dataTransfer.setData('text',i);c.classList.add('drag')};h.ondragend=()=>c.classList.remove('drag');
    if(!S.admin)return;
    c.ondragover=ev=>ev.preventDefault();c.ondrop=ev=>{ev.preventDefault();const a=ev.dataTransfer.getData('text');if(a!=='')move(+a,i)};
  });
  // renderiza depois do layout para os gráficos medirem a largura correta
  $$('.card',g).forEach((c,i)=>{try{R[ws[i].type]($('.body',c),ws[i],rows)}catch(err){console.error(err);$('.body',c).textContent='Erro neste painel: '+err.message}});
}
new ResizeObserver(()=>charts.forEach(c=>c.resize())).observe($('main'));

function widgetModal(w){
  const f=S.f,isNew=!w;w=w||{id:uid(),type:'bar',title:'',w:6,measures:[]};
  const opt=(o,s)=>Object.entries(o).map(([k,v])=>`<option value="${esc(k)}" ${String(k)===String(s)?'selected':''}>${esc(v)}</option>`).join('');
  const dims=Object.fromEntries(colsOf(f,'category','multi','text').map(c=>[c.name,c.name]));
  const nums=colsOf(f,'number'),uni=Object.fromEntries(f.cols.filter(c=>!['ignore','photo','file'].includes(c.type)).map(c=>[c.name,c.name]));
  const pref=w.measures?.[0]||Object.keys(uni).find(n=>/^rua|travess|ramal|logradouro/i.test(n));
  modal(`<h2>${isNew?'Novo':'Editar'} painel</h2><div class="row"><label>Tipo<select id="wt">${opt(WTYPES,w.type)}</select></label><label>Título<input id="wn" value="${esc(w.title)}"></label><label>Largura<select id="ww">${opt({3:'1/4',4:'1/3',6:'Metade',8:'2/3',12:'Inteira'},w.w)}</select></label></div>
  <div class="row"><label data-for="bar donut table matrix">Agrupar por<select id="wd">${opt(dims,w.dim)}</select></label><label data-for="kpi time bar donut table matrix">Cálculo<select id="wa">${opt(AGGS,w.agg||'sum')}</select></label><label id="ubox">Contar sem repetições a coluna<select id="wu">${opt(uni,pref)}</select></label><label data-for="time matrix">Período<select id="wg">${opt({day:'Dia',week:'Semana',month:'Mês',quarter:'Trimestre',year:'Ano'},w.gran||'month')}</select></label></div>
  <div class="row"><label data-for="time">Estilo temporal<select id="ws">${opt({bar:'Colunas',line:'Linhas',area:'Área'},w.style||'bar')}</select></label><label data-for="bar">Máx. de itens<input type="number" id="wl" min="1" value="${+w.limit||12}"></label><span data-for="bar"><input type="checkbox" id="wk" ${w.stack?'checked':''}> Empilhar</span><span data-for="time"><input type="checkbox" id="wc" ${w.cumul?'checked':''}> Acumulado</span></div>
  <div id="mbox"><p class="sub">Colunas medidas (nenhuma marcada = contagem de registros).</p>
  <div class="row">${nums.map(c=>`<span><input type="checkbox" class="wm" value="${esc(c.name)}" ${w.measures?.includes(c.name)?'checked':''}> ${esc(c.name)}</span>`).join('')}</div></div>
  <div class="row"><button class="btn primary" id="wsave">Salvar painel</button></div>`);
  const uses=t=>['kpi','time','bar','donut','table','matrix'].includes(t);
  const vis=()=>{const t=$('#wt').value,d=uses(t)&&$('#wa').value==='distinct';$$('#modal [data-for]').forEach(e=>e.style.display=e.dataset.for.split(' ').includes(t)?'':'none');
    $('#ubox').style.display=d?'':'none';$('#mbox').style.display=uses(t)&&!d?'':'none'};$('#wt').onchange=$('#wa').onchange=vis;vis();
  $('#wsave').onclick=()=>{const t=$('#wt').value,a=$('#wa').value;
    Object.assign(w,{type:t,title:$('#wn').value||(a==='distinct'&&uses(t)?$('#wu').value+' (sem repetir)':WTYPES[t]),w:+$('#ww').value,dim:$('#wd').value,agg:a,gran:$('#wg').value,style:$('#ws').value,limit:+$('#wl').value,stack:$('#wk').checked,cumul:$('#wc').checked,
      measures:a==='distinct'?[$('#wu').value]:$$('.wm:checked').map(i=>i.value)});
    if(isNew)f.pages[S.page].widgets.push(w);save();closeModal();renderGrid()};
}

function frontModal(front){
  let head=null,rows=null,cols=null;
  modal(`<h2>${front?'Configurar':'Nova'} frente de serviço</h2>
   <div class="row"><label>Nome da frente<input id="fn" value="${esc(front?.name||'')}" placeholder="Ex.: Drenagem urbana"></label></div>
   <div class="row"><label style="flex:4">Link do Google Planilhas (publicado ou "qualquer pessoa com o link"; abra a aba desejada antes de copiar)<input id="fu" value="${esc(front?.url||'')}" placeholder="https://docs.google.com/spreadsheets/…"></label><button class="btn" id="fl">Ler colunas</button></div>
   <div class="row"><label>Pasta de fotos no Google Drive desta frente (link da pasta que contém a pasta de imagens)<input id="fp" value="${esc(front?.folder||'')}" placeholder="https://drive.google.com/drive/folders/…"></label></div><div id="fc"></div>`);
  const load=async()=>{const url=$('#fu').value.trim();if(!url)return toast('Cole o link da planilha.');$('#fc').innerHTML='<p>Lendo…</p>';
    try{({head,rows}=await fetchSheet(url));
      cols=autoColumns(head,rows).map(c=>({...c,...front?.cols?.find(o=>o.name===c.name)}));
      const base=makeFront('', url, head, rows, cols),o=(list,s)=>list.map(h=>`<option ${h===s?'selected':''}>${esc(h)}</option>`).join('');
      $('#fc').innerHTML=`<div class="row"><label>Coluna principal de data<select id="fd"><option value="">(nenhuma)</option></select></label><label>Coluna de título do registro<select id="ft">${o(head,front?.titleCol||base.titleCol)}</select></label></div>
       <div class="scroll"><table><thead><tr><th>Coluna</th><th>Exemplo</th><th>Tipo</th><th>Unidade</th><th>Filtro</th></tr></thead><tbody>${cols.map((c,i)=>`<tr data-i="${i}"><td title="${esc(c.name)}">${esc(c.name)}</td><td style="max-width:170px">${esc(rows.find(r=>r[c.name])?.[c.name]||'—')}</td><td><select class="ty">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}" ${k===c.type?'selected':''}>${v}</option>`).join('')}</select></td><td><input class="un" style="width:70px" value="${esc(c.unit)}"></td><td><input type="checkbox" class="fi" ${c.filter?'checked':''}></td></tr>`).join('')}</tbody></table></div>
       ${front?'<p class="row"><span><input type="checkbox" id="regen"> Recriar painéis automaticamente (substitui os atuais)</span></p>':''}
       <div class="row"><button class="btn primary" id="fs">Salvar frente</button>${front?'<button class="btn" id="fdup">Duplicar</button><button class="btn danger" id="fx">Excluir frente</button>':''}</div>`;
      const dates=()=>{const cur=$('#fd').value||front?.dateCol||base.dateCol;$('#fd').innerHTML='<option value="">(nenhuma)</option>'+o($$('#fc tbody tr').filter(t=>$('.ty',t).value==='date').map(t=>cols[t.dataset.i].name),cur)};
      dates();$$('.ty').forEach(s=>s.onchange=dates);
      $('#fs').onclick=()=>{$$('#fc tbody tr').forEach(t=>Object.assign(cols[t.dataset.i],{type:$('.ty',t).value,unit:$('.un',t).value,filter:$('.fi',t).checked}));
        const raw=$('#fp').value.trim(),folder=(raw.match(/folders\/([\w-]+)/)||raw.match(/[?&]id=([\w-]+)/)||raw.match(/^([\w-]{15,})$/)||[])[1]||'';
        if(raw&&!folder)return toast('Link da pasta não reconhecido.');
        const f=front||{id:uid()};f.folder=folder;Drive.cache.clear();Object.assign(f,{name:$('#fn').value.trim()||'Nova frente',url:$('#fu').value.trim(),cols,dateCol:$('#fd').value,titleCol:$('#ft').value});
        if(!front||$('#regen').checked||!f.pages)f.pages=defaultPages(f);if(!front)store.fronts.push(f);save();closeModal();open(f.id)};
      if(front){$('#fdup').onclick=()=>{const c=structuredClone(front);c.id=uid();c.name+=' (cópia)';store.fronts.push(c);save();closeModal();open(c.id)};
        $('#fx').onclick=()=>{if(confirm('Excluir esta frente? A planilha não é alterada.')){store.fronts=store.fronts.filter(x=>x!==front);save();closeModal();open()}}}
    }catch(e){$('#fc').innerHTML=`<p class="down">${esc(e.message)}</p>`}};
  $('#fl').onclick=load;if(front)load();
}

function openRecord(list,i){
  const r=list[i],f=S.f,d=$('#drawer');const ph=colsOf(f,'photo').filter(c=>r[c.name]),files=colsOf(f,'file').filter(c=>r[c.name]);
  const cc=colsOf(f,'coords')[0],ll=cc&&toCoord(r[cc.name]);
  d.innerHTML=`<div class="row" style="margin-top:0"><button class="btn" id="rp">‹</button><button class="btn" id="rn">›</button><span class="sub" style="flex:1">${i+1} de ${list.length}</span><button class="btn" id="rx">✕ Fechar</button></div>
   <h2>${esc(r[f.titleCol])}</h2><p class="sub">${esc(r[f.dateCol]||'')}</p>
   <div class="fields">${f.cols.filter(c=>!['ignore','photo','file'].includes(c.type)&&r[c.name]).map(c=>`<div><span>${esc(c.name)}</span>${esc(r[c.name])} ${c.type==='number'?esc(c.unit):''}</div>`).join('')}</div>
   ${ll?`<p><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${ll[0]},${ll[1]}">📍 Ver no Google Maps</a></p><br>`:''}
   ${files.map(c=>`<button class="btn doc" data-p="${esc(r[c.name])}">📄 ${esc(c.name)}</button> `).join('')}
   <h3 style="margin:12px 0 8px">Fotos (${ph.length})</h3>${!Drive.ready&&ph.length?'<p class="sub">Fotos ainda não ativadas.</p>':''}<div class="gallery">${ph.map(c=>phHTML(r[c.name],c.name)).join('')}</div>`;
  d.classList.add('on');d.scrollTop=0;hydrate(d);
  $('#rx').onclick=()=>d.classList.remove('on');$('#rp').onclick=()=>i>0&&openRecord(list,i-1);$('#rn').onclick=()=>i<list.length-1&&openRecord(list,i+1);
  $$('.doc',d).forEach(b=>b.onclick=async()=>{if(!Drive.ready)return toast('Os documentos ainda não foram ativados.');const w=window.open('');if(!w)return toast('Permita pop-ups.');w.opener=null;
    try{const x=await Drive.file(b.dataset.p);if(!x)throw Error('PDF não encontrado.');w.location=x.view}catch(e){w.close();toast(e.message)}});
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#modal').classList.contains('on')?closeModal():$('#drawer').classList.remove('on')}});

function driveModal(){
  modal(`<h2>Fotos e PDFs (Google Drive)</h2><p>Status: <b class="${API?'up':'down'}">${API?'Apps Script configurado':'Não configurado'}</b></p>
  <p class="sub">${API?'Informe a pasta em ⚙ Configurar frente e salve. Se as fotos mostrarem "sem acesso público", compartilhe a pasta de imagens como "Qualquer pessoa com o link — Leitor". "Não encontrada" indica pasta errada nessa frente.':'Implante o Apps Script (arquivo Code.gs) e cole a URL /exec no config.js. Passo a passo no LEIA-ME.'}</p>`);
}
function cleanFronts(list){if(!Array.isArray(list)||!list.length)throw Error('Arquivo inválido');
  return list.map(f=>{if(!f?.url||!f.name)throw Error('Arquivo inválido');f.id=String(f.id||uid()).replace(/\W/g,'');
    for(const p of f.pages||[])p.widgets=p.widgets.filter(w=>R[w.type]).map(w=>({...w,w:+w.w||6}));
    f.cols?.forEach(c=>{if(!TYPES[c.type])c.type='text'});return f})}
function importFronts(list){const fs=cleanFronts(list);for(const f of fs){const i=store.fronts.findIndex(x=>x.id===f.id);i<0?store.fronts.push(f):store.fronts[i]=f}save();return fs[0].id}
function backupModal(){
  modal(`<h2>Backup das configurações</h2><p class="sub">${API?'As alterações são publicadas automaticamente para todos os visitantes.':'<b class="down">Sem Apps Script, as alterações ficam somente neste navegador.</b>'}</p>
  <div class="row"><button class="btn primary" id="be">⬇ Exportar tudo (.json)</button></div><div class="row"><label>Importar .json<input type="file" id="bi" accept=".json"></label></div>`);
  $('#be').onclick=()=>download('obrabi-config.json',JSON.stringify(store.fronts,null,1),'application/json');
  $('#bi').onchange=async e=>{try{const id=importFronts(JSON.parse(await e.target.files[0].text()));closeModal();open(id)}catch(x){toast(x.message)}};
}
const sha=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function checkPassword(p){
  if(API){await apiPost({action:'login',senha:p});return}
  if(await sha(p)!==window.OBRABI.senhaHash)throw Error('Senha incorreta');
}
function setAdmin(on){S.admin=on;document.body.classList.toggle('public',!on);if(!on){sessionStorage.removeItem('obrabi.senha');document.body.classList.remove('present')}}
function gearClick(){
  if(S.admin){modal(`<h2>Administração</h2><p>Modo de edição ativo.</p><div class="row"><button class="btn primary" id="out">Sair e voltar ao modo público</button></div>`);
    $('#out').onclick=async()=>{if(S.dirty){clearTimeout(S.pub);await publish();if(S.dirty)return}setAdmin(false);closeModal();open(store.cur)};return}
  modal(`<h2>Acesso restrito</h2><form id="lf"><div class="row"><label>Senha<input type="password" id="pw" autocomplete="current-password"></label></div><p class="down" id="le"></p><div class="row"><button class="btn primary">Entrar</button></div></form>`);
  $('#pw').focus();
  $('#lf').onsubmit=async e=>{e.preventDefault();const p=$('#pw').value;$('#le').textContent='';
    try{await checkPassword(p);sessionStorage.setItem('obrabi.senha',p);setAdmin(true);closeModal();open(store.cur)}catch(x){$('#le').textContent=x.message}};
}
$('#gear').onclick=gearClick;
$('#newFront').onclick=()=>frontModal();$('#driveBtn').onclick=driveModal;$('#backupBtn').onclick=backupModal;
const setTheme=t=>{document.documentElement.dataset.theme=t;localStorage.setItem('obrabi.theme',t)};
setTheme(localStorage.getItem('obrabi.theme')||'dark');
$('#themeBtn').onclick=()=>{setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');renderGrid()};
(async()=>{
  if(senha())setAdmin(true);
  const inicial=()=>[{id:'rdo-rural',name:'Terraplenagem — Zona Rural',url:DEMO}];
  let remote=null;
  if(API)try{const r=await fetch(API);remote=(await r.json()).fronts;if(remote)remote=cleanFronts(remote)}catch(e){S.offline=true;toast('Não foi possível ler a configuração publicada.')}
  // visitantes veem apenas a configuração publicada; o rascunho local vale só para o administrador
  if(remote)store.fronts=remote;else if(!store.fronts.length||(API&&!S.admin))store.fronts=inicial();
  open(store.cur);
})();
