'use strict';
/* Seção da Distribuição de água (caminhão pipa), no formato do relatório mensal da equipe */
const MOTORISTAS_PADRAO='cicero=Cícero\nneri=Neri\nlucivaldo=Lucivaldo\nQDU4J70=Cícero\nQDE2F77=Neri\nQDG0I46=Lucivaldo';
const colName=(row,re)=>Object.keys(row).find(k=>re.test(k.trim()));
const isPipa=rows=>{const r=rows.find(x=>x.raw)?.raw;return !!(r&&colName(r,/^fam[ií]lias/i)&&colName(r,/^caminh/i))};
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
const tidy=s=>String(s||'').replace(/\s+/g,' ').trim();
// une grafias do mesmo nome ("Premem" / "PREMEM") usando a mais frequente
function unify(list,f=tidy){const m=new Map();for(const v of list){const t=f(v),k=plain(t);if(!m.has(k))m.set(k,new Map());m.get(k).set(t,(m.get(k).get(t)||0)+1)}
  const best=new Map([...m].map(([k,v])=>[k,[...v].sort((a,b)=>b[1]-a[1])[0][0]]));return v=>best.get(plain(f(v)))}
const rua=s=>tidy(s).replace(/^rua /i,'R. ').replace(/^avenida /i,'Av. ').replace(/^travessa /i,'Tv. ');

function barrasBairro(data){
  const n=data.length,fs=n>40?10:12;
  return chartPNG({grid:{left:6,right:6,top:28,bottom:6,containLabel:true},
    xAxis:{type:'category',data:data.map(d=>d[0]),axisTick:{show:false},axisLabel:{rotate:90,interval:0,fontSize:fs,formatter:s=>s.length>24?s.slice(0,23)+'…':s}},
    yAxis:{type:'value',show:false},
    series:[{type:'bar',barMaxWidth:12,data:data.map(d=>d[1]),label:{show:true,position:'top',color:'#222',fontSize:fs},
      itemStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[{offset:0,color:'#14567a'},{offset:.6,color:'#2f9fd0'},{offset:1,color:'#d6eef9'}]}}}]},760,360)}

function pipaSection(rows,cfg,P){
  const raw=rows.map(r=>r.raw), K=re=>colName(raw[0],re);
  const cTipo=K(/^tipo$/i),cBairro=K(/^bairro/i),cRua=K(/^rua/i),cFam=K(/^fam[ií]lias/i),cLoc=K(/^locais/i),cCam=K(/^caminh/i),cVol=K(/^volume/i),cUser=K(/^usu[áa]rio/i),cEnvio=K(/^data_?envio/i);
  const isAbast=r=>plain(r.raw[cTipo])==='ABASTECIMENTO';
  const bairro=unify(raw.map(r=>r[cBairro]),s=>tidy(s).toUpperCase()), ruaNome=unify(raw.map(r=>r[cRua]),rua);
  const users=v=>Math.abs(parseInt(v,10)||0); // há lançamentos com sinal de menos por erro de digitação
  // Tabela 1: uma linha por dia, bairro e rua
  const at=new Map();
  for(const r of rows){if(isAbast(r))continue;const b=bairro(r.raw[cBairro])||'—';if(/^NÃO HOUVE/.test(b))continue;
    const s=ruaNome(r.raw[cRua])||'—',k=[br(r.date),plain(b),plain(s)].join('|');
    if(!at.has(k))at.set(k,{date:br(r.date),bairro:b,rua:s,n:0,locais:[]});
    const g=at.get(k),l=tidy(r.raw[cLoc]);g.n+=users(r.raw[cFam]);if(l&&(/^s\/n$/i.test(l)||!g.locais.includes(l)))g.locais.push(l)}
  const atend=[...at.values()];
  const soma=f=>{const m=new Map();for(const a of atend)m.set(a.bairro,(m.get(a.bairro)||0)+f(a));return[...m].sort((a,b)=>a[0].localeCompare(b[0],'pt',{numeric:true}))};
  const ruasB=soma(()=>1), usersB=soma(a=>a.n), totalU=atend.reduce((s,a)=>s+a.n,0);
  // Tabela 2: abastecimentos por dia
  const mapa=new Map((cfg.motoristas||MOTORISTAS_PADRAO).split('\n').map(l=>l.split('=').map(x=>x.trim())).filter(x=>x[0]&&x[1]).map(([k,v])=>[k.toLowerCase(),v]));
  const motorista=r=>{const u=String(r.raw[cUser]||'').toLowerCase(),byUser=[...mapa].find(([k])=>u.includes(k));return byUser?.[1]||mapa.get(tidy(r.raw[cCam]).toLowerCase())||'—'};
  const turno=r=>{const h=+(String(r.raw[cEnvio]||'').match(/ (\d{1,2}):/)?.[1]??12);return h>=18||h<6?'NOTURNO':'DIURNO'};
  const dias=new Map();for(const r of rows.filter(isAbast)){const d=br(r.date);if(!dias.has(d))dias.set(d,[]);dias.get(d).push(r)}
  let viagens=0,volume=0;const t2=[];
  for(const[d,l]of dias){let tot=0;t2.push({span:d});
    for(const r of l.sort((a,b)=>motorista(a).localeCompare(motorista(b),'pt'))){const v=toNum(r.raw[cVol])||0;tot+=v;viagens++;t2.push([motorista(r),tidy(r.raw[cCam])||'—',fmt(v,0),bairro(r.raw[cBairro])||'—',turno(r)])}
    volume+=tot;t2.push({total:['TOTAL','',fmt(tot,0),'','']})}

  return{count:atend.length,
    kpis:[{title:'Usuários atendidos',value:fmt(totalU),unit:''},{title:'Ruas atendidas',value:fmt(atend.length),unit:''},...(viagens?[{title:'Viagens de abastecimento',value:fmt(viagens),unit:''},{title:'Volume',value:fmt(volume,0),unit:'litros'}]:[])],
    blocks(B,num){
      if(atend.length){
        B.push({t:'p',text:`${P.inPhrase[0].toUpperCase()+P.inPhrase.slice(1)} foram atendidos ${fmt(ruasB.length)} bairros nas zonas urbana e rural de Altamira, abrangendo um total de ${fmt(atend.length)} atendimentos em ruas (Gráfico ${num.graf+1}) e ${fmt(totalU)} usuários (Gráfico ${num.graf+2}).`});
        B.push({t:'chart',label:`Gráfico ${++num.graf}`,text:`Atendimentos das ruas nos bairros e RUC's das zonas urbana e rural ${P.inPhrase}.`,img:barrasBairro(ruasB)});
        B.push({t:'chart',label:`Gráfico ${++num.graf}`,text:`Usuários atendidos nos bairros e RUC's das zonas urbana e rural ${P.inPhrase}.`,img:barrasBairro(usersB)});
        const t1=atend.map(a=>[a.date,a.bairro,a.rua,fmt(a.n),a.locais.join(', ')||'—']);
        B.push({t:'caption',label:`Tabela ${++num.tab}`,text:`Atendimentos diários nos bairros das zonas urbana e rural de Altamira ${P.inPhrase}.`},
          {t:'table',small:true,head:['DATA','BAIRRO','RUA','QTD.','LOCAIS / Nº'],widths:[13,23,25,7,32],rows:t1});
      }
      if(viagens){
        B.push({t:'caption',label:`Tabela ${++num.tab}`,text:`Abastecimentos nos bairros de Altamira ${P.inPhrase}.`},
          {t:'table',small:true,head:['MOTORISTA','PLACA','VOLUME (L)','BAIRRO','TURNO'],widths:[18,15,15,38,14],rows:t2,foot:['TOTAL GERAL',`${fmt(viagens)} viagens`,fmt(volume,0),'','']});
      }
    }}}
// legenda das fotos: atendimento ou abastecimento
function pipaAct(r){const k=colName(r.raw,/^tipo$/i),t=plain(r.raw[k]);return t==='ABASTECIMENTO'?'Abastecimento do caminhão pipa':t==='ATENDIMENTO'?'Atendimento com caminhão pipa':''}
