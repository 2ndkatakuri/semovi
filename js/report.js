'use strict';
const MESES=['JANEIRO','FEVEREIRO','MARÇO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'];
const getOrg=()=>({...ORG_PADRAO,...store.fronts.find(f=>f.org)?.org});

/* ---------- configuração de cada frente ---------- */
function repCfg(f,rows){
  const m=MODELOS.find(x=>x[0].test(f.name)), cols=f.cols||[], pick=(re,types)=>cols.find(c=>re.test(c.name)&&(!types||types.includes(c.type))&&rows.some(r=>r[c.name]))?.name||'';
  const sr=f.name.match(/\bSra?\.?\s+(.+)$/i), txt=['category','text','multi'];
  const base={order:m?m[1]:12,title:f.name.replace(/\s*-\s*Sra?\.?\s.*$/i,'').toUpperCase(),team:sr?'EQUIPE '+sr[1].toUpperCase():'',
    apresentacao:REG.trim()+' desta frente de serviço.',descricao:'',objetivo:'',
    bairro:pick(/^bairro/i,txt)||pick(/bairro|zona/i,txt),
    rua:pick(/^rua/i,txt)||pick(/ramal|travess|logradouro|endere/i,txt)||pick(/^local(?!iza)|local de/i,txt),
    activity:pick(/^atividade/i,txt)||pick(/atividade|servi[çc]o|interven/i,txt),
    quantities:cols.filter(c=>c.type==='number'&&!/^id$|lat|long|n[ºo°] |n[úu]mero/i.test(c.name)).map(c=>c.name),include:true};
  if(m)Object.assign(base,m[2]);
  return {...base,...f.report};
}

/* ---------- período ---------- */
function periodInfo(from,to,rows){
  const dates=rows.map(r=>r.date).filter(Boolean).sort((a,b)=>a-b);
  const a=toDate(from)||dates[0]||new Date(), b=toDate(to)||dates.at(-1)||new Date();
  const sameY=a.getFullYear()===b.getFullYear(), lastDay=new Date(b.getFullYear(),b.getMonth()+1,0).getDate();
  const today=to===iso(new Date());
  const month=sameY&&a.getMonth()===b.getMonth()&&a.getDate()===1&&(b.getDate()===lastDay||today), year=!month&&sameY&&a.getMonth()===0&&a.getDate()===1&&(today||(b.getMonth()===11&&b.getDate()===31));
  const interval=`${br(a)} a ${br(b)}`;
  return {month,interval,year:sameY?''+a.getFullYear():`${a.getFullYear()}-${b.getFullYear()}`,
    cover:month?`${MESES[a.getMonth()]} DE ${a.getFullYear()}`:year?`ANO DE ${a.getFullYear()}`:interval.toUpperCase(),
    short:month?MESES[a.getMonth()]:year?''+a.getFullYear():`${br(a).slice(0,sameY?5:10)} A ${br(b).slice(0,sameY?5:10)}`,
    phrase:month?`do mês de ${MESES[a.getMonth()].toLowerCase()} de ${a.getFullYear()}`:year?`do ano de ${a.getFullYear()}`:`do período de ${interval}`,
    inPhrase:month?`no mês de ${MESES[a.getMonth()].toLowerCase()} de ${a.getFullYear()}`:year?`no ano de ${a.getFullYear()}`:`no período de ${interval}`};
}

/* ---------- montagem do conteúdo (independe do formato) ---------- */
function normalize(front,cfg,rows,o){
  const photos=colsOf(front,'photo').map(c=>c.name), clean=v=>String(v||'').replace(/\s+,\s+/g,', ').trim();
  return rows.map(r=>({front,cfg,raw:r,date:toDate(r[front.dateCol]),bairro:clean(r[cfg.bairro]),rua:clean(r[cfg.rua]),activity:clean(r[cfg.activity]),
    photos:photos.map(c=>r[c]).filter(Boolean).slice(0,o.photos),
    qty:cfg.quantities.map(q=>[q,toNum(r[q])]).filter(x=>x[1])}))
   .filter(r=>{if(front.dateCol&&(o.from||o.to)){const d=iso(r.date);if(!d||(o.from&&d<o.from)||(o.to&&d>o.to))return false}return !o.ruas?.length||o.ruas.includes(r.rua)})
   .sort((a,b)=>(a.date||0)-(b.date||0));
}
const localOf=r=>[r.bairro,r.rua].filter(Boolean).join(' - ')||'—';
function buildBlocks(sources,o){
  const org=getOrg(), all=sources.flatMap(s=>s.rows), P=periodInfo(o.from,o.to,all), B=[];
  const fill=t=>String(t||'').replace(/\{periodo\}/g,P.inPhrase).replace(/\{intervalo\}/g,P.month?`01 a ${P.interval.slice(-10,-8)} de ${P.cover.toLowerCase()}`:P.interval);
  const paras=t=>fill(t).split('\n').filter(x=>x.trim()).forEach(x=>B.push({t:'p',text:x.trim()}));
  const title=P.month?'RELATÓRIO MENSAL DE ATIVIDADES':'RELATÓRIO DE ATIVIDADES';
  // frentes com o mesmo título e equipe formam uma única seção
  const groups=new Map();for(const s of [...sources].sort((a,b)=>a.cfg.order-b.cfg.order)){const k=s.cfg.title+'|'+s.cfg.team;if(!groups.has(k))groups.set(k,{cfg:s.cfg,rows:[]});groups.get(k).rows.push(...s.rows)}
  const secs=[...groups.values()];
  if(o.capa.type!=='none')B.push({t:'cover',date:P.cover,spec:o.capa});
  if(o.intro){
    B.push({t:'titlepage',title,date:P.cover},{t:'break'},{t:'signers',title,year:P.year,org},{t:'break'},{t:'h',text:'APRESENTAÇÃO'});paras(org.apresentacao);B.push({t:'break'});
  }
  if(o.toc&&secs.length>1)B.push({t:'h',text:'SUMÁRIO'},{t:'toc',items:secs.map((s,i)=>({id:'sec'+i,text:`${s.cfg.title}${s.cfg.team?' — '+s.cfg.team:''}`}))},{t:'break'});
  let fig=0,quadro=0,tab=0,graf=0;
  secs.forEach(s=>s.rows.sort((a,b)=>(a.date||0)-(b.date||0)));
  const pipa=secs.map(s=>s.rows.length&&isPipa(s.rows)?pipaSection(s.rows,s.cfg,P):null);
  const dash=secs.map((s,i)=>pipa[i]?pipa[i]:o.dash&&s.rows.length?dashSection(s.rows):null);
  if(o.dash&&!o.one&&secs.length>1){
    B.push({t:'h',text:'RESUMO GERAL'},{t:'caption',label:`Tabela ${++tab}`,text:`Principais números ${P.phrase}.`},{t:'table',head:['FRENTE DE SERVIÇO','REGISTROS','PRINCIPAIS NÚMEROS'],widths:[40,14,46],
      rows:secs.map((s,i)=>[s.cfg.title+(s.cfg.team?' — '+s.cfg.team:''),dash[i]?fmt(dash[i].count):'0',dash[i]?dash[i].kpis.filter(k=>!k.isCount).map(k=>`${k.title}: ${k.value}${k.unit&&!k.title.includes('('+k.unit+')')?' '+k.unit:''}`).join('\n')||'—':'Sem atividades'])},{t:'break'});
  }
  secs.forEach((s,i)=>{const c=s.cfg,rows=s.rows.sort((a,b)=>(a.date||0)-(b.date||0));
    if(i>0)B.push({t:'break'});
    B.push({t:'banner',id:'sec'+i,n:i+1,title:c.title,team:c.team,code:`${P.year} - SEMOVI${c.team?' / '+c.team.replace('EQUIPE ',''):''}`,period:P.short});
    if(c.apresentacao){B.push({t:'h',text:'APRESENTAÇÃO'});paras(c.apresentacao)}
    if(!rows.length){B.push({t:'p',text:`Referente às atividades de ${c.title.toLowerCase()}, não houve atividades registradas ${P.inPhrase}.`});return}
    if(c.descricao){B.push({t:'h',text:'DESCRIÇÃO DAS ATIVIDADES DESENVOLVIDAS'});paras(c.descricao)}
    if(c.objetivo){B.push({t:'h',text:'OBJETIVO DAS AÇÕES'});paras(c.objetivo)}
    const d=pipa[i]?null:dash[i], num={graf,tab};
    if(pipa[i]){pipa[i].blocks(B,num);graf=num.graf;tab=num.tab}
    if(d?.kpis.length)B.push({t:'kpis',items:d.kpis});
    for(const g of d?.charts||[])B.push({t:'chart',label:`Gráfico ${++graf}`,text:`${g.title}, ${P.interval}.`,img:g.img});
    const pics=rows.flatMap(r=>r.photos.map(path=>({path,front:r.front.id,local:localOf(r),act:pipa[i]?pipaAct(r):''})));
    if(pics.length){pics.forEach(p=>p.n=++fig);B.push({t:'caption',label:`Quadro ${++quadro}`,text:`Registros fotográficos de campo que compreendem as atividades ${P.phrase}.`},{t:'photos',items:pics})}
    if(pipa[i])return; // a água tem tabelas próprias
    const seen=new Set(),reg=[],hasAct=rows.some(r=>r.activity),main=rows.filter(r=>r.activity||r.qty.length);
    for(const r of main.length?main:rows){const row=[br(r.date),localOf(r),...(hasAct?[r.activity]:[])],k=row.join('|');if(!seen.has(k)){seen.add(k);reg.push(row)}}
    B.push({t:'caption',label:`Tabela ${++tab}`,text:`Registros de atividades ${P.phrase}.`},{t:'table',head:['DATA','LOCAL',...(hasAct?['ATIVIDADE']:[])],rows:reg,widths:hasAct?[15,45,40]:[20,80]});
    const tot=new Map(),loc=new Map();
    for(const r of rows)for(const[q,v]of r.qty){tot.set(q,(tot.get(q)||0)+v);const k=localOf(r);if(!loc.has(k))loc.set(k,new Map());loc.get(k).set(q,(loc.get(k).get(q)||0)+v)}
    if(tot.size){
      B.push({t:'caption',label:`Tabela ${++tab}`,text:`Quantitativo geral, período ${P.interval}.`},{t:'table',head:['ATIVIDADE / MATERIAL','QUANTIDADE'],rows:[...tot].map(([q,v])=>[q,fmt(v,2)]),widths:[70,30]});
      const qs=[...tot.keys()];
      if(qs.length>=2&&qs.length<=9&&loc.size>1)B.push({t:'caption',label:`Tabela ${++tab}`,text:`Quantitativo por local ${P.phrase}.`},{t:'table',small:qs.length>4,
        head:['LOCAL',...qs.map(q=>q.replace(/^INSTALAÇÃO /i,''))],rows:[...loc].map(([k,m])=>[k,...qs.map(q=>m.has(q)?fmt(m.get(q),2):'')]),foot:['TOTAL GERAL',...qs.map(q=>fmt(tot.get(q),2))],widths:[32,...qs.map(()=>68/qs.length)]});
    }
  });
  if(o.final){if(o.toc||o.intro){B.push({t:'break'},{t:'h',text:'CONCLUSÃO'});paras(org.conclusao)}B.push({t:'sign',org})}
  return {blocks:B,P,title};
}

/* ---------- recursos: bibliotecas e imagens ---------- */
const scripts={};
const loadScript=src=>scripts[src]||=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete scripts[src];no(Error('Falha ao carregar '+src))};document.head.append(s)});
async function toJpeg(blob,max=800){const b=await createImageBitmap(blob),k=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement('canvas');
  c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);b.close();
  return {url:c.toDataURL('image/jpeg',.78),w:c.width,h:c.height}}
async function asset(name){const r=await fetch('assets/rel/'+name);if(!r.ok)throw Error('Arquivo do modelo ausente: '+name);const blob=await r.blob(),b=await createImageBitmap(blob);
  const url=await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(blob)});return{url,w:b.width,h:b.height}}
async function fetchPhotos(items,progress,signal){
  const images=new Map(),rest=[],queue=[...items];let done=0;const tick=()=>progress(++done,items.length);
  const worker=async()=>{let it;while((it=queue.shift())){if(signal.cancel)return;
    try{const f=await Drive.file(it.path,it.front);if(!f){tick();continue}
      let blob;try{const r=await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w800`,{referrerPolicy:'no-referrer'});if(!r.ok)throw 0;blob=await r.blob();if(!blob.type.startsWith('image'))throw 0}catch{rest.push(it);continue}
      images.set(it.front+'|'+it.path,await toJpeg(blob));tick()
    }catch{tick()}}};
  await Promise.all(Array.from({length:8},worker));
  // alternativa: o Apps Script baixa a imagem quando o navegador é bloqueado
  for(const front of new Set(rest.map(x=>x.front))){const list=rest.filter(x=>x.front===front);
    for(let i=0;i<list.length&&!signal.cancel;i+=8){const lote=list.slice(i,i+8);
      try{const{images:got}=await apiPost({action:'images',front,paths:lote.map(x=>x.path)});
        for(const it of lote)if(got[it.path])images.set(front+'|'+it.path,await toJpeg(await(await fetch('data:image/jpeg;base64,'+got[it.path])).blob()))}catch(e){console.warn(e)}
      lote.forEach(tick)}}
  return images;
}
const fit=(img,w,h)=>{const k=Math.min(w/img.w,h/img.h);return[img.w*k,img.h*k]};

/* ---------- Word ---------- */
async function buildDocx(doc,A,images,pages={}){
  await loadScript('vendor/docx.js');const D=window.docx, CM=567, PX=96/2.54;
  const bytes=u=>Uint8Array.from(atob(u.split(',')[1]),c=>c.charCodeAt(0));
  const img=(i,w,h,extra)=>new D.ImageRun({type:i.url.startsWith('data:image/png')?'png':'jpg',data:bytes(i.url),transformation:{width:Math.round(w),height:Math.round(h)},...extra});
  const run=(text,o={})=>new D.TextRun({text,...o});
  const P=(text,o={},r={})=>new D.Paragraph({children:[run(text,r)],...o});
  const none={style:D.BorderStyle.NONE,size:0,color:'FFFFFF'}, noB={top:none,bottom:none,left:none,right:none,insideHorizontal:none,insideVertical:none};
  const WIDTH=16*CM;
  const cell=(children,w,o={})=>new D.TableCell({children,width:{size:Math.round(w),type:D.WidthType.DXA},margins:{left:80,right:80,top:30,bottom:30},verticalAlign:D.VerticalAlign.CENTER,...o});
  const table=(rows,widths,o={})=>new D.Table({rows,columnWidths:widths.map(Math.round),width:{size:Math.round(widths.reduce((a,b)=>a+b)),type:D.WidthType.DXA},alignment:D.AlignmentType.CENTER,...o});
  const floating={floating:{horizontalPosition:{relative:D.HorizontalPositionRelativeFrom.PAGE,offset:0},verticalPosition:{relative:D.VerticalPositionRelativeFrom.PAGE,offset:0},behindDocument:true}};
  const out=[],front=[];let cover=null;
  const center=(text,size,o={})=>P(text,{alignment:D.AlignmentType.CENTER,...o},{bold:true,size});
  let skipBreak=false;
  for(const b of doc.blocks){
    if(b.t==='cover'){const c=await coverImage(b.spec,b.date);cover=[new D.Paragraph({children:[img(c,21*PX,29.7*PX,floating)]})]}
    else if(b.t==='break'){if(!(skipBreak))out.push(new D.Paragraph({children:[new D.PageBreak()]}));skipBreak=false}
    else if(b.t==='titlepage'){const[w,h]=fit(A.altamira,7*PX,3*PX);front.push(new D.Paragraph({alignment:'center',pageBreakBefore:!!cover,spacing:{before:1700},children:[img(A.altamira,w,h)]}),center(b.title,56,{spacing:{before:2600},indent:{left:1700,right:1700}}),center(b.date,30,{spacing:{before:2600}}));skipBreak=true}
    else if(b.t==='signers'){const right=(t,bold,o={})=>P(t,{alignment:D.AlignmentType.RIGHT,...o},{bold});
      out.push(center(b.title,24),center(b.year,24,{spacing:{before:300,after:900}}),right(b.org.secretario,true),right(b.org.cargo,false,{spacing:{after:700}}),...b.org.equipe.split('\n').map(n=>right(n.trim(),true,{spacing:{after:200}})))}
    else if(b.t==='h')out.push(P(b.text,{spacing:{before:240,after:160},keepNext:true},{bold:true,size:22}));
    else if(b.t==='p')out.push(P(b.text,{alignment:D.AlignmentType.JUSTIFIED,indent:{firstLine:Math.round(1.25*CM)},spacing:{after:120}}));
    else if(b.t==='toc')out.push(table(b.items.map((it,i)=>new D.TableRow({children:[cell([P(`${i+1}. ${it.text}`,{},{bold:true,size:18})],14*CM),cell([new D.Paragraph({alignment:'right',children:[new D.SimpleField(`PAGEREF ${it.id} \\h`,String(pages[it.id]||''))]})],2*CM)]})),[14*CM,2*CM]));
    else if(b.t==='banner'){const line=(i)=>new D.Paragraph({spacing:{after:60},children:[img(i,16*PX,16*PX*i.h/i.w)]});
      out.push(line(A.linha1),table([new D.TableRow({children:[
        cell([new D.Paragraph({children:[new D.Bookmark({id:b.id,children:[run(`${b.n}.  ${b.title}`,{bold:true})]})]}),...(b.team?[P(b.team,{spacing:{before:120}},{bold:true})]:[])],9.5*CM,{margins:{left:0,right:80}}),
        cell([P(b.code,{alignment:'right'},{size:20}),new D.Paragraph({alignment:'right',children:[run('PERÍODO: ',{size:20}),run(b.period,{size:20,bold:true})]})],6.5*CM,{margins:{left:80,right:0}})]})],[9.5*CM,6.5*CM],{borders:noB,margins:{left:0,right:0}}),line(A.linha2))}
    else if(b.t==='caption')out.push(new D.Paragraph({keepNext:true,spacing:{before:240,after:100},children:[run(b.label+' - ',{bold:true,size:20}),run(b.text,{size:20})]}));
    else if(b.t==='photos'){const W=7.25*CM,rows=[];
      for(let i=0;i<b.items.length;i+=2){const pair=[b.items[i],b.items[i+1]];
        const row=fn=>new D.TableRow({cantSplit:true,children:pair.map(p=>cell(p?fn(p):[P('')],W))});
        rows.push(row(p=>{const im=images.get(p.front+'|'+p.path);if(!im)return[P('Foto indisponível',{alignment:'center',spacing:{before:900,after:900}},{size:18,color:'888888'})];const[w,h]=fit(im,6.85*PX,5.14*PX);return[new D.Paragraph({alignment:'center',keepNext:true,children:[img(im,w,h)]})]}),
          row(p=>[new D.Paragraph({keepNext:true,children:[run(`Figura ${p.n}:`,{bold:true,size:20}),run(p.act?' '+p.act:'',{size:20})]})]),row(p=>[new D.Paragraph({children:[run('Local: ',{bold:true,size:20}),run(p.local,{size:20})]})]))}
      out.push(table(rows,[W,W]))}
    else if(b.t==='table'){const total=b.head.length>3?16*CM:14.5*CM,sum=b.widths.reduce((a,c)=>a+c),ws=b.widths.map(w=>total*w/sum),size=b.small?14:18;
      const row=(vals,o={})=>new D.TableRow({cantSplit:true,tableHeader:!!o.header,children:vals.map((v,i)=>cell([P(String(v),{alignment:o.header||i?'center':'left'},{bold:o.bold,size})],ws[i],o.bold?{shading:{fill:'D9D9D9'}}:{}))});
      out.push(table([row(b.head,{bold:true,header:true}),...b.rows.map(r=>r.span?new D.TableRow({cantSplit:true,children:[cell([new D.Paragraph({alignment:'center',keepNext:true,children:[run(r.span,{bold:true,size})]})],total,{columnSpan:ws.length})]}):r.total?row(r.total,{bold:true}):row(r)),...(b.foot?[row(b.foot,{bold:true})]:[])],ws))}
    else if(b.t==='kpis'){const G={style:D.BorderStyle.SINGLE,size:4,color:'BBBBBB'},T={style:D.BorderStyle.SINGLE,size:24,color:'00A859'},n=Math.min(4,b.items.length),w=WIDTH/n;
      out.push(P('INDICADORES DO PERÍODO',{spacing:{before:240,after:160},keepNext:true},{bold:true,size:22}));
      const rows=[];for(let i=0;i<b.items.length;i+=n)rows.push(new D.TableRow({cantSplit:true,children:Array.from({length:n},(_,j)=>{const k=b.items[i+j];
        const line=(text,r)=>new D.Paragraph({alignment:'center',keepNext:i+n<b.items.length,children:[run(text,r)]});
        return cell(k?[line(k.title,{size:15,color:'555555'}),new D.Paragraph({alignment:'center',keepNext:i+n<b.items.length,children:[run(k.value,{bold:true,size:30,color:'00864A'}),run(k.unit?' '+k.unit:'',{size:17,color:'555555'})]}),line(k.sub,{size:14,color:'777777'})]:[P('')],w,{borders:k?{top:T,bottom:G,left:G,right:G}:{top:none,bottom:none,left:none,right:none},margins:{left:60,right:60,top:80,bottom:80}})})}));
      out.push(table(rows,Array(n).fill(w)),P('',{},{size:8}))}
    else if(b.t==='chart'){const[w,h]=fit(b.img,16*PX,11*PX);
      out.push(new D.Paragraph({keepNext:true,keepLines:true,spacing:{before:200,after:80},children:[run(b.label+' - ',{bold:true,size:20}),run(b.text,{size:20})]}),new D.Paragraph({alignment:'center',children:[img(b.img,w,h)]}))}
    else if(b.t==='sign')out.push(P('_____________________________________________',{alignment:'center',spacing:{before:1400},keepNext:true}),center(b.org.secretario,22,{keepNext:true}),P(b.org.cargo,{alignment:'center',keepNext:true},{size:20}),P(b.org.decreto,{alignment:'center'},{size:20}));
  }
  const head=()=>{const[w1,h1]=fit(A.semovi,3.6*PX,1.3*PX),[w2,h2]=fit(A.altamira,4.6*PX,1.5*PX);
    return new D.Header({children:[table([new D.TableRow({children:[cell([new D.Paragraph({children:[img(A.semovi,w1,h1)]})],8*CM),cell([new D.Paragraph({alignment:'right',children:[img(A.altamira,w2,h2)]})],8*CM)]})],[8*CM,8*CM],{borders:noB}),P('')]})};
  const foot=()=>new D.Footer({children:[new D.Paragraph({alignment:'right',children:[new D.TextRun({children:['Página ',D.PageNumber.CURRENT,' de ',D.PageNumber.TOTAL_PAGES],size:22})]})]});
  const size={width:11906,height:16838};
  const first=[...(cover||[]),...front];
  const sections=[...(first.length?[{properties:{page:{size,margin:{top:0,bottom:0,left:0,right:0}}},children:first}]:[]),
    {properties:{page:{size,margin:{top:1700,bottom:1134,left:1701,right:1134,header:567,footer:567}}},headers:{default:head()},footers:{default:foot()},children:out}];
  const word=new D.Document({features:{updateFields:doc.blocks.some(b=>b.t==='toc')},styles:{default:{document:{run:{font:'Arial',size:24}}}},sections});
  return D.Packer.toBlob(word);
}

/* ---------- PDF ---------- */
async function buildPdf(doc,A,images,pages={}){
  await loadScript('vendor/pdfmake.min.js');await loadScript('vendor/fontes-pdf.js');
  const CM=28.3465,C=[];let brk=false;
  const push=n=>{if(brk){n.pageBreak='before';brk=false}C.push(n)};
  const line={hLineWidth:()=>.6,vLineWidth:()=>.6,paddingLeft:()=>4,paddingRight:()=>4};
  const center=(text,fontSize,margin)=>({text,fontSize,bold:true,alignment:'center',margin});
  for(const b of doc.blocks){
    if(b.t==='cover'){const c=await coverImage(b.spec,b.date);push({image:c.url,width:595.28,height:841.89,absolutePosition:{x:0,y:0}});push({text:' ',id:'fimcapa'});brk=true}
    else if(b.t==='break')brk=true;
    else if(b.t==='titlepage'){push({image:A.altamira.url,fit:[7*CM,3*CM],alignment:'center'});push(center(b.title,28,[0,130,0,0]));push(center(b.date,15,[0,130,0,0]))}
    else if(b.t==='signers'){push(center(b.title,12));push(center(b.year,12,[0,14,0,45]));push({text:b.org.secretario,bold:true,alignment:'right'});push({text:b.org.cargo,alignment:'right',margin:[0,0,0,34]});b.org.equipe.split('\n').forEach(n=>push({text:n.trim(),bold:true,alignment:'right',margin:[0,0,0,10]}))}
    else if(b.t==='h')push({text:b.text,bold:true,fontSize:11,margin:[0,10,0,8],headlineLevel:1});
    else if(b.t==='p')push({text:b.text,alignment:'justify',leadingIndent:35,margin:[0,0,0,6]});
    else if(b.t==='toc')push({table:{widths:['*',35],body:b.items.map((it,i)=>[{text:`${i+1}. ${it.text}`,bold:true,fontSize:9},{pageReference:it.id,alignment:'right',fontSize:9}])},layout:{vLineWidth:()=>0,hLineWidth:()=>.5}});
    else if(b.t==='banner'){push({image:A.linha1.url,width:16*CM,margin:[0,0,0,5]});
      push({columns:[{width:'*',stack:[{text:`${b.n}.  ${b.title}`,bold:true,id:b.id},...(b.team?[{text:b.team,bold:true,margin:[0,6,0,0]}]:[])]},{width:6.2*CM,alignment:'right',fontSize:10,stack:[b.code,{text:['PERÍODO: ',{text:b.period,bold:true}],margin:[0,4,0,0]}]}],columnGap:10});
      push({image:A.linha2.url,width:16*CM,margin:[0,5,0,8]})}
    else if(b.t==='caption')push({text:[{text:b.label+' - ',bold:true},b.text],fontSize:10,margin:[0,10,0,5],headlineLevel:1});
    else if(b.t==='photos'){const body=[];
      for(let i=0;i<b.items.length;i+=2){const pair=[b.items[i],b.items[i+1]];
        body.push(pair.map(p=>{if(!p)return'';const im=images.get(p.front+'|'+p.path);
          const pic=im?{image:im.url,fit:[6.85*CM,5.14*CM],alignment:'center'}:{text:'Foto indisponível',color:'#888',alignment:'center',margin:[0,60,0,60]};
          // cada célula reúne foto, figura e local para não se separarem entre páginas
          return{stack:[pic,{canvas:[{type:'line',x1:-4,y1:0,x2:7.25*CM-4.6,y2:0,lineWidth:.6}],margin:[0,3,0,1]},{text:[{text:`Figura ${p.n}:`,bold:true},p.act?' '+p.act:''],fontSize:10},{text:[{text:'Local: ',bold:true},p.local],fontSize:10}]}}))}
      push({columns:[{width:'*',text:''},{width:'auto',table:{widths:[7.25*CM-9,7.25*CM-9],body,dontBreakRows:true},layout:line},{width:'*',text:''}]})}
    else if(b.t==='table'){const sum=b.widths.reduce((a,c)=>a+c),total=(b.head.length>3?16:14.5)*CM-b.head.length*9,fs=b.small?7:9;
      const row=(v,bold)=>v.map((t,i)=>({text:String(t),bold,fontSize:fs,alignment:bold||i?'center':'left',fillColor:bold?'#d9d9d9':null}));
      push({columns:[{width:'*',text:''},{width:'auto',table:{headerRows:1,dontBreakRows:true,widths:b.widths.map(w=>total*w/sum),body:[row(b.head,true),...b.rows.map(r=>r.span?[{text:r.span,bold:true,fontSize:fs,alignment:'center',colSpan:b.head.length},...b.head.slice(1).map(()=>({}))]:r.total?row(r.total,true):row(r)),...(b.foot?[row(b.foot,true)]:[])]},layout:line},{width:'*',text:''}]})}
    else if(b.t==='kpis'){const n=Math.min(4,b.items.length),body=[];
      for(let i=0;i<b.items.length;i+=n)body.push(Array.from({length:n},(_,j)=>{const k=b.items[i+j];if(!k)return{text:'',border:[false,false,false,false]};
        return{alignment:'center',margin:[0,4,0,3],stack:[{canvas:[{type:'rect',x:0,y:0,w:36,h:3,color:'#00a859'}],margin:[0,0,0,3]},{text:k.title,fontSize:7.5,color:'#555555'},{text:[{text:k.value,bold:true,fontSize:15,color:'#00864a'},{text:k.unit?' '+k.unit:'',fontSize:8.5,color:'#555555'}]},{text:k.sub,fontSize:7,color:'#777777'}]}}));
      push({unbreakable:true,stack:[{text:'INDICADORES DO PERÍODO',bold:true,fontSize:11,margin:[0,10,0,8]},{table:{widths:Array(n).fill((16*CM)/n-9),body},layout:{...line,hLineColor:()=>'#bbbbbb',vLineColor:()=>'#bbbbbb'}}],margin:[0,0,0,4]})}
    else if(b.t==='chart')push({unbreakable:true,stack:[{text:[{text:b.label+' - ',bold:true},b.text],fontSize:10,margin:[0,10,0,5]},{image:b.img.url,fit:[16*CM,11*CM],alignment:'center'}]});
    else if(b.t==='sign')push({unbreakable:true,alignment:'center',margin:[0,60,0,0],stack:['_____________________________________________',{text:b.org.secretario,bold:true,fontSize:11},{text:b.org.cargo,fontSize:10},{text:b.org.decreto,fontSize:10}]});
  }
  const bare=doc.blocks.filter(b=>b.t==='cover'||b.t==='titlepage').length,isCover=p=>p<=bare;
  const def={pageSize:'A4',pageMargins:[3*CM,3*CM,2*CM,2*CM],defaultStyle:{font:'Arimo',fontSize:12,lineHeight:1.05},content:C,
    header:p=>isCover(p)?null:{margin:[3*CM,.9*CM,2*CM,0],columns:[{image:A.semovi.url,fit:[3.6*CM,1.3*CM]},{image:A.altamira.url,fit:[4.6*CM,1.5*CM],alignment:'right'}]},
    footer:(p,n)=>isCover(p)?null:{text:['Página ',{text:''+p,bold:true},' de ',{text:''+n,bold:true}],alignment:'right',fontSize:11,margin:[0,18,2*CM,0]},
    pageBreakBefore:n=>{if(/^sec\d+$/.test(n.id||''))pages[n.id]=n.startPosition.pageNumber;return n.headlineLevel===1&&n.startPosition.top>n.startPosition.pageInnerHeight*.86+85}};
  const f={normal:'LiberationSans-Regular.ttf',bold:'LiberationSans-Bold.ttf'};
  return new Promise((ok,no)=>{try{pdfMake.createPdf(def,null,{Arimo:{...f,italics:f.normal,bolditalics:f.bold}},window.OBRAFONTS).getBlob(ok)}catch(e){no(e)}});
}

/* ---------- janela de opções ---------- */
const sheetCache=new Map();
async function frontData(f){if(f===S.f&&S.rows.length)return S.rows;let c=sheetCache.get(f.url);
  if(!c||Date.now()-c.at>3e5){const d=await fetchSheet(f.url);sheetCache.set(f.url,c={...d,at:Date.now()})}
  if(!f.cols)Object.assign(f,{...makeFront(f.name,f.url,c.head,c.rows),id:f.id});return c.rows}
function reportModal(format){
  const cur=S.f,org=S.admin;
  modal(`<h2>Gerar relatório</h2>
  <div class="row"><label>Tipo<select id="rt"><option value="one">Individual (uma frente)</option><option value="all">Geral (várias frentes)</option></select></label>
   <label>Formato<select id="rf"><option value="docx">Word (editável)</option><option value="pdf" ${format==='pdf'?'selected':''}>PDF</option></select></label>
   </div>
  <p class="sub">${S.filt.from||S.filt.to?`Período: <b>${S.filt.from?br(toDate(S.filt.from)):'início'} a ${S.filt.to?br(toDate(S.filt.to)):'hoje'}</b> (filtro da tela principal)`:'Período: <b>todo o histórico</b>. Para limitar, escolha o período na tela principal antes de gerar.'}</p>
  <div id="one"><div class="row"><label>Frente<select id="rfr">${store.fronts.map(f=>`<option value="${esc(f.id)}" ${f===cur?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label></div>
   <details><summary class="btn" id="rsum">Ruas / ramais: todos</summary><div id="rruas" class="scroll" style="max-height:200px;padding:8px"></div></details><p class="sub" id="rlink"></p></div>
  <div id="all"><p class="sub">Frentes incluídas</p><div class="scroll" style="max-height:220px">${store.fronts.map(f=>`<label style="display:block;padding:2px"><input type="checkbox" class="rsel" value="${esc(f.id)}" ${f.report?.include===false?'':'checked'}> ${esc(f.name)}</label>`).join('')}</div></div>
  <div class="row"><label>Fotos por registro<select id="rn"><option value="2">2 fotos</option><option value="1">1 foto</option><option value="0">Sem fotos</option></select></label>
   <span><input type="checkbox" id="oi"> Folha de rosto e apresentação</span><span><input type="checkbox" id="ot"> Sumário</span><span><input type="checkbox" id="of" checked> Assinatura</span></div>
  <div class="row"><span><input type="checkbox" id="od" checked> Indicadores e gráficos do painel</span></div>
  ${coverControls()}
  <p class="sub" id="rmsg"></p><progress id="rprog" style="width:100%;display:none"></progress>
  <div class="row"><button class="btn primary" id="rgo">⬇ Gerar relatório</button>${org?'<button class="btn" id="rcfg">✎ Textos e colunas do relatório</button>':''}</div>`);
  const vis=()=>{const one=$('#rt').value==='one';$('#one').style.display=one?'':'none';$('#all').style.display=one?'none':'';};
  $('#rt').onchange=()=>{const all=$('#rt').value==='all';$('#oi').checked=$('#ot').checked=all;vis()};vis();
  const loadRuas=async()=>{const f=store.fronts.find(x=>x.id===$('#rfr').value),box=$('#rruas');box.textContent='Carregando…';$('#rsum').textContent='Ruas / ramais: todos';
    try{const rows=await frontData(f);if(!box.isConnected||$('#rfr').value!==f.id)return;const c=repCfg(f,rows),vals=[...new Set(rows.map(r=>String(r[c.rua]||'').replace(/\s+,\s+/g,', ').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt',{numeric:true}));
      box.innerHTML=`<input type="search" placeholder="Buscar…" id="rq" style="width:100%">`+vals.map(v=>`<label style="display:block"><input type="checkbox" class="rrua" value="${esc(v)}"> ${esc(v)}</label>`).join('');
      $('#rq').oninput=e=>$$('#rruas label').forEach(l=>l.style.display=l.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'block':'none');
      box.onchange=()=>{const n=$$('.rrua:checked').length;$('#rsum').textContent='Ruas / ramais: '+(n?n+' selecionado(s)':'todos')}}catch(e){box.textContent=e.message}};
  // frentes da mesma seção (ex.: dados + fotos) entram juntas, como no relatório geral
  const linked=id=>{const key=f=>{const c=repCfg(f,[]);return c.title+'|'+c.team},base=key(store.fronts.find(f=>f.id===id));return store.fronts.filter(f=>key(f)===base).map(f=>f.id)};
  const showLink=()=>{const id=$('#rfr').value,o=linked(id).filter(x=>x!==id).map(x=>store.fronts.find(f=>f.id===x).name);$('#rlink').textContent=o.length?'Inclui também (mesma seção): '+o.join(', '):''};
  $('#rfr').onchange=()=>{showLink();loadRuas()};showLink();loadRuas();
  $('#rcfg')&&($('#rcfg').onclick=()=>reportConfig($('#rfr').value));
  const readOpts=()=>{const one=$('#rt').value==='one';
    return {one,ids:one?linked($('#rfr').value):$$('.rsel:checked').map(i=>i.value),from:S.filt.from,to:S.filt.to,photos:+$('#rn').value,ruas:one?$$('.rrua:checked').map(i=>i.value):null,intro:$('#oi').checked,toc:$('#ot').checked,final:$('#of').checked,dash:$('#od').checked}};
  // no individual, os demais filtros da tela (bairro, rua, busca) também valem para a frente aberta e as ligadas a ela
  const screenRows=(f,rows,o)=>{if(!o.one||!o.ids.includes(cur.id))return rows;if(f===cur)return filtered();
    return rows.filter(r=>Object.entries(S.filt.v).every(([c,set])=>!set.length||!colOf(f,c)||set.includes(r[c]||'(vazio)')))};
  const collect=async o=>{const out=[];for(const id of o.ids){const f=store.fronts.find(x=>x.id===id);try{const rows=await frontData(f);out.push(...normalize(f,repCfg(f,rows),screenRows(f,rows,o),o))}catch(e){console.warn(e)}}return out};
  const resetPick=bindCover(
    async()=>{const o=readOpts();o.photos||=2;const rows=await collect(o);return rows.sort((a,b)=>(b.date||0)-(a.date||0)).flatMap(r=>r.photos.map(path=>({path,front:r.front.id,cap:`${br(r.date).slice(0,5)} · ${localOf(r)}`})))},
    async()=>{const o=readOpts();return periodInfo(o.from,o.to,o.from&&o.to?[]:await collect(o)).cover});
  $$('#rt,#rfr,#rn').forEach(e=>e.addEventListener('change',resetPick));
  $('#modal .box').addEventListener('change',e=>{if(e.target.matches('.rsel,.rrua'))resetPick()});
  let signal=null;
  $('#rgo').onclick=async()=>{
    if(signal){signal.cancel=true;return}
    const o={...readOpts(),capa:coverSpec()},{one,ids,from,to}=o,fmtOut=$('#rf').value;
    if(!ids.length)return toast('Selecione ao menos uma frente.');if(from&&to&&from>to)return toast('A data inicial é posterior à final.');
    if(o.capa.type==='foto'&&!o.capa.photos.length)return toast('Escolha as fotos da capa ou selecione outra capa.');
    if(o.capa.type==='upload'&&!o.capa.upload)return toast('Envie a imagem da capa ou selecione outra capa.');
    const msg=$('#rmsg'),bar=$('#rprog'),go=$('#rgo'),sig=signal={cancel:false};go.textContent='✕ Cancelar';bar.style.display='';bar.removeAttribute('value');
    const check=()=>{if(sig.cancel||!msg.isConnected){sig.cancel=true;throw Error('Geração cancelada.')}};
    try{
      const sources=[],fail=[];
      for(const id of ids){const f=store.fronts.find(x=>x.id===id);msg.textContent=`Lendo ${f.name}…`;
        try{const rows=await frontData(f),cfg=repCfg(f,rows);sources.push({front:f,cfg,rows:normalize(f,cfg,screenRows(f,rows,o),o)})}catch(e){fail.push(f.name)}check()}
      if(fail.length&&!confirm(`Não foi possível ler: ${fail.join(', ')}.\nGerar o relatório sem essas frentes?`))throw Error('Geração cancelada.');
      const total=sources.reduce((s,x)=>s+x.rows.length,0);if(!total&&one)throw Error('Nenhum registro no período selecionado.');
      const doc=buildBlocks(sources,o),items=doc.blocks.filter(b=>b.t==='photos').flatMap(b=>b.items);
      if(items.length>600&&!confirm(`O relatório terá ${fmt(items.length)} fotos. Pode demorar muito, gerar um arquivo grande e travar o navegador.\nSugestão: reduza o período ou use 1 foto por registro. Continuar mesmo assim?`))throw Error('Geração cancelada.');
      let images=new Map();
      if(items.length&&API){bar.max=items.length;images=await fetchPhotos(items,(d,t)=>{bar.value=d;msg.textContent=`Baixando fotos: ${d} de ${t}`},sig);check()}
      msg.textContent='Montando o documento… (pode levar alguns minutos)';bar.removeAttribute('value');await new Promise(r=>setTimeout(r,50));
      const A={semovi:await asset('semovi.png'),altamira:await asset('altamira.png'),linha1:lineImage(true),linha2:lineImage(false)};
      const pages={};let blob;
      if(fmtOut==='pdf')blob=await buildPdf(doc,A,images);
      else{if(doc.blocks.some(b=>b.t==='toc'))await buildPdf(doc,A,images,pages); // mede em que página cada frente começa
        blob=await buildDocx(doc,A,images,pages)}check();
      const name=`Relatorio ${one?(sources.find(s=>s.front.id===$('#rfr')?.value)||sources[0]).front.name:'Geral SEMOVI'} - ${doc.P.cover}`.replace(/[\\/:*?"<>|]+/g,'-')+'.'+fmtOut;
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.textContent='⬇ Baixar novamente';a.click();
      const missing=items.length-images.size;
      msg.innerHTML=`<b class="up">Relatório gerado</b> (${fmt(total)} registros, ${fmt(images.size)} fotos, ${fmt(blob.size/1048576)} MB).${missing?` <span class="down">${fmt(missing)} foto(s) indisponível(is).</span>`:''} `;msg.append(a);
    }catch(e){console.error(e);if(msg.isConnected)msg.innerHTML=`<span class="down">${esc(e.message)}</span>`}
    signal=null;if(go.isConnected){go.textContent='⬇ Gerar relatório';bar.style.display='none'}
  };
}

/* ---------- edição dos textos (administrador) ---------- */
async function reportConfig(id){
  const f=store.fronts.find(x=>x.id===id);modal('<h2>Carregando…</h2>');let rows;try{rows=await frontData(f)}catch(e){return modal(`<p class="down">${esc(e.message)}</p>`)}
  const c=repCfg(f,rows),org=getOrg();f.pages||=defaultPages(f);const panels=dashChosen(f);
  const inp=(k,l,v)=>`<div class="row"><label>${l}<input data-k="${k}" value="${esc(v)}"></label></div>`,area=(k,l,v,n=3)=>`<div class="row"><label>${l}<textarea data-k="${k}" rows="${n}">${esc(v)}</textarea></label></div>`;
  const col=(k,l)=>`<label>${l}<select data-k="${k}"><option value="">(nenhuma)</option>${f.cols.filter(x=>!['photo','file','ignore'].includes(x.type)).map(x=>`<option ${x.name===c[k]?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`;
  modal(`<h2>Relatório — ${esc(f.name)}</h2><div id="cf">${inp('title','Título da seção',c.title)}${inp('team','Equipe',c.team)}${inp('order','Ordem no relatório geral (número)',c.order)}
  <div class="row">${col('bairro','Coluna do bairro / zona')}${col('rua','Coluna da rua / ramal')}${col('activity','Coluna da atividade')}</div>
  ${isPipa(rows.map(r=>({raw:r})))?area('motoristas','Motoristas da tabela de abastecimento (trecho do e-mail ou placa = nome, um por linha)',c.motoristas||MOTORISTAS_PADRAO,6):''}
  <p class="sub">Colunas somadas nas tabelas</p><div class="row">${colsOf(f,'number').map(x=>`<span><input type="checkbox" class="cq" value="${esc(x.name)}" ${c.quantities.includes(x.name)?'checked':''}> ${esc(x.name)}</span>`).join('')}</div>
  ${area('apresentacao','Apresentação',c.apresentacao)}${area('descricao','Descrição das atividades',c.descricao,4)}${area('objetivo','Objetivo das ações',c.objetivo)}
 <p class="sub">Indicadores e gráficos que entram no relatório (até 8 cards e 4 gráficos)</p><div class="scroll" style="max-height:200px">${panels.map((x,i)=>`<label style="display:block;padding:2px"><input type="checkbox" class="cw" value="${i}" ${x.on?'checked':''}> ${x.w.type==='kpi'?'Card':'Gráfico'}: ${esc(x.w.title)} <span class="sub">(${esc(x.page)})</span></label>`).join('')}</div>
  <p><input type="checkbox" id="ci" ${c.include?'checked':''}> Marcar no relatório geral</p></div>
  <details><summary class="btn">Dados gerais (todas as frentes)</summary><div id="og">${inp('secretario','Secretário',org.secretario)}${inp('cargo','Cargo',org.cargo)}${inp('decreto','Decreto',org.decreto)}${area('equipe','Equipe da folha de rosto (um nome por linha)',org.equipe,6)}${area('apresentacao','Apresentação geral ({intervalo} = período)',org.apresentacao,8)}${area('conclusao','Conclusão',org.conclusao,5)}</div></details>
  <div class="row"><button class="btn primary" id="cs">Salvar</button></div>`);
  $('#cs').onclick=()=>{const read=s=>Object.fromEntries($$(s+' [data-k]').map(e=>[e.dataset.k,e.value]));
    f.report={...read('#cf'),quantities:$$('.cq:checked').map(i=>i.value),include:$('#ci').checked};f.report.order=+f.report.order||12;
    $$('.cw').forEach(i=>{const w=panels[i.value].w;if(i.checked!==panels[i.value].on||w.rep!==undefined)w.rep=i.checked});
    const g=read('#og');store.fronts.forEach(x=>x.org=g);save();toast('Textos do relatório salvos');reportModal()};
}
