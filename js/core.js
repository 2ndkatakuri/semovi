'use strict';
const $=(s,e=document)=>e.querySelector(s), $$=(s,e=document)=>[...e.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,9);
const fmt=(n,d=1)=>n==null||!isFinite(n)?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:d});
const TYPES={date:'Data',number:'Quantitativo (número)',category:'Categoria',multi:'Lista (vários itens)',text:'Texto',photo:'Foto (Drive)',file:'Arquivo / PDF (Drive)',coords:'Coordenada',ignore:'Ignorar'};
const AGGS={sum:'Soma',avg:'Média',count:'Contagem',max:'Máximo',min:'Mínimo',distinct:'Contagem distinta (sem repetir)'};

function toNum(s){ s=String(s??'').trim().replace(/^R\$\s*/,''); if(!s)return null;
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.'); else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  const n=Number(s); return isFinite(n)?n:null }
function toDate(s){ s=String(s??'').trim(); let m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/), y,mo,d;
  if(m){d=+m[1];mo=+m[2];y=+m[3]} else if(m=s.match(/^(\d{4})-(\d\d)-(\d\d)/)){y=+m[1];mo=+m[2];d=+m[3]} else return null;
  const x=new Date(y,mo-1,d); return x.getMonth()===mo-1?x:null }
const iso=d=>d?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';
const br=d=>d?d.toLocaleDateString('pt-BR'):'';
function toCoord(s){const m=String(s??'').match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/); if(!m)return null; const a=+m[1],b=+m[2]; return (a||b)&&Math.abs(a)<=90&&Math.abs(b)<=180?[a,b]:null}

function csvUrls(url){
  url=url.trim(); const gid=(url.match(/[?&#]gid=(\d+)/)||[])[1]; let m;
  if(m=url.match(/spreadsheets\/d\/e\/([\w-]+)/)) return [`https://docs.google.com/spreadsheets/d/e/${m[1]}/pub?output=csv`+(gid?`&gid=${gid}&single=true`:'')];
  if(m=url.match(/spreadsheets\/d\/([\w-]+)/)){const b=`https://docs.google.com/spreadsheets/d/${m[1]}`,g=gid?`&gid=${gid}`:'';return [`${b}/export?format=csv${g}`,`${b}/gviz/tq?tqx=out:csv${g}`]}
  return [url];
}
async function fetchSheet(url){
  let err;
  for(const u of csvUrls(url)) try{
    const r=await fetch(u+(u.includes('?')?'&':'?')+'_='+Date.now()); if(!r.ok)throw Error('HTTP '+r.status);
    const t=await r.text(); if(/^\s*</.test(t))throw Error('a planilha não está aberta por link');
    const p=Papa.parse(t,{skipEmptyLines:'greedy'}).data; if(p.length<2)throw Error('planilha sem dados');
    const seen={}, head=p[0].map((h,i)=>{h=h.trim()||`Coluna ${i+1}`; seen[h]=(seen[h]||0)+1; return seen[h]>1?`${h} (${seen[h]})`:h});
    return {head,rows:p.slice(1).map(r=>Object.fromEntries(head.map((h,i)=>[h,(r[i]??'').trim()])))};
  }catch(e){err=e}
  throw Error('Não foi possível ler a planilha: '+err.message+'. Confira se está "Publicada na web" ou "Qualquer pessoa com o link".');
}
function detect(name,rows){
  const v=rows.map(r=>r[name]).filter(Boolean), n=name.toLowerCase(), share=f=>v.length?v.filter(f).length/v.length:0;
  if(/gatilho/.test(n))return'ignore';
  if(share(x=>/\.(jpe?g|png|webp|heic)$/i.test(x))>.6||(!v.length&&/^foto/.test(n)))return'photo';
  if(share(x=>/\.pdf$/i.test(x)||x.startsWith('/appsheet/'))>.5||(!v.length&&/pdf/.test(n)))return'file';
  if(share(x=>/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(x))>.8)return'coords';
  if(share(x=>toDate(x))>.9)return'date';
  if(/^id$|usu[áa]rio|e-?mail|código/.test(n))return'text';
  if(share(x=>x.includes(' , '))>.15)return'multi';
  if(share(x=>toNum(x)!=null)>.9)return'number';
  return new Set(v).size<=Math.max(30,v.length*.35)?'category':'text';
}
function autoColumns(head,rows){return head.map(name=>{const type=detect(name,rows);const u=(name.match(/\(([^)]*(?:KM|M³|M²|M|UNIDADES|H|R\$)[^)]*)\)\s*$/i)||[])[1];
  return {name,type,unit:type==='number'&&u?u.toLowerCase().replace('unidades','un'):'',filter:false}})}
const colsOf=(f,...t)=>f.cols.filter(c=>t.includes(c.type));
const colOf=(f,n)=>f.cols.find(c=>c.name===n);

function defaultPages(f){
  const nums=colsOf(f,'number'), cats=colsOf(f,'category','multi'), W=(type,title,w,o={})=>({id:uid(),type,title,w,...o});
  const pick=re=>cats.find(c=>re.test(c.name))?.name;
  const d1=pick(/travess|ramal|trecho|rua|local/i)||cats[0]?.name, d2=pick(/encarreg|equipe|respons/i)||cats[1]?.name, d3=pick(/zona|regi|setor|bairro/i)||cats[2]?.name, d4=pick(/atividade|servi/i);
  const m=nums.map(c=>c.name), main=m.slice(0,2), vol=m.filter(n=>/m³|m3/i.test(n)).slice(0,3), tubes=m.filter(n=>/manilha|tubo/i.test(n));
  const over=[W('kpi','Registros (RDOs)',4,{agg:'count'}),...m.slice(0,d1?4:5).map(n=>W('kpi',n,4,{agg:'sum',measures:[n]}))];
  if(d1)over.push(W('kpi',d1+' atendidos',4,{agg:'distinct',measures:[d1]}));
  if(f.dateCol)over.push(W('time',main.length?'Produção mensal':'Registros por mês',d3?8:12,{measures:main,gran:'month',style:'bar'}));
  if(d3)over.push(W('donut','Registros por '+d3,4,{dim:d3,measures:[]}));
  if(d1)over.push(W('bar',`Top 12 — ${d1}`,6,{dim:d1,measures:main,limit:12}));
  if(d2)over.push(W('bar','Desempenho por '+d2,6,{dim:d2,measures:main,limit:12}));
  const prod=[];
  if(vol.length){prod.push(W('time','Volumes por mês (m³)',8,{measures:vol,gran:'month',style:'line'}),W('time','Volume acumulado (m³)',4,{measures:vol,gran:'month',style:'area',cumul:true}))}
  if(tubes.length)prod.push(W('bar','Manilhas instaladas por '+(d1||''),6,{dim:d1,measures:tubes,limit:10,stack:true}));
  if(d4)prod.push(W('donut','Atividades executadas',6,{dim:d4,measures:[]}));
  if(d1)prod.push(W('table','Somatório por '+d1,12,{dim:d1,measures:m}));
  if(d2&&f.dateCol)prod.push(W('matrix',`Matriz ${d2} × mês`,12,{dim:d2,measures:m.slice(0,1),gran:'month'}));
  const pages=[{id:uid(),name:'Visão geral',widgets:over},{id:uid(),name:'Produção',widgets:prod},
    {id:uid(),name:'Registros',widgets:[W('records','Todos os registros',12)]}];
  if(colsOf(f,'photo').length)pages.push({id:uid(),name:'Fotos',widgets:[W('gallery','Registro fotográfico',12)]});
  pages.push({id:uid(),name:'Mapa e qualidade',widgets:[...(colsOf(f,'coords').length?[W('map','Localização dos registros',7)]:[]),W('quality','Qualidade dos dados',5)]});
  return pages;
}
function makeFront(name,url,head,rows,cols){
  const f={id:uid(),name,url,cols:cols||autoColumns(head,rows)};
  const dates=colsOf(f,'date'); f.dateCol=(dates.find(c=>/^data$/i.test(c.name))||dates[0])?.name||'';
  const t=colsOf(f,'category').find(c=>/travess|ramal|trecho|rua|local/i.test(c.name))||colsOf(f,'category','text')[0];
  f.titleCol=t?.name||head[0];
  return f;
}
function aggregate(rows,agg,col){
  if(agg==='count')return rows.length;
  if(agg==='distinct'){ // ignora repetições, inclusive diferenças de maiúsculas, acentos e espaços
    const multi=S.f&&colOf(S.f,col)?.type==='multi',set=new Set();
    for(const r of rows)for(const v of multi?String(r[col]||'').split(/\s+,\s+/):[r[col]||'']){const k=v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();if(k)set.add(k)}
    return set.size}
  let s=0,n=0,mx=-Infinity,mn=Infinity;
  for(const r of rows){const v=toNum(r[col]); if(v==null)continue; s+=v;n++; if(v>mx)mx=v; if(v<mn)mn=v}
  if(agg==='avg')return n?s/n:0; if(agg==='max')return n?mx:0; if(agg==='min')return n?mn:0; return s;
}
function groupBy(rows,col,multi){const m=new Map();for(const r of rows){const ks=multi&&r[col]?r[col].split(/\s+,\s+/):[r[col]||'(vazio)'];for(const k of ks){if(!m.has(k))m.set(k,[]);m.get(k).push(r)}}return m}
function period(d,g){const y=d.getFullYear(),m=d.getMonth();
  if(g==='day')return[iso(d),br(d)]; if(g==='week'){const x=new Date(y,m,d.getDate()-((d.getDay()+6)%7));return[iso(x),'sem. '+br(x).slice(0,5)+'/'+String(x.getFullYear()).slice(2)]}
  if(g==='year')return[''+y,''+y]; if(g==='quarter'){const q=Math.floor(m/3)+1;return[`${y}-${q}`,`${q}º tri/${y}`]}
  return[iso(d).slice(0,7),['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][m]+'/'+String(y).slice(2)]}
