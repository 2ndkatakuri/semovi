'use strict';
/* Indicadores e gráficos do painel dentro do relatório */
const DASH_TYPES=['kpi','time','bar','donut'];
const dashAll=f=>(f.pages||defaultPages(f)).flatMap(p=>p.widgets.filter(w=>DASH_TYPES.includes(w.type)).map(w=>({w,page:p.name})));
// sem marcação do administrador: 4 cards, 1 gráfico temporal e 1 de barras (ou rosca)
function dashChosen(f){const all=dashAll(f),auto=new Set();
  all.filter(x=>x.w.type==='kpi').slice(0,4).forEach(x=>auto.add(x.w));
  const t=all.find(x=>x.w.type==='time'),b=all.find(x=>x.w.type==='bar')||all.find(x=>x.w.type==='donut');
  [t,b].forEach(x=>x&&auto.add(x.w));
  return all.map(x=>({...x,on:x.w.rep??auto.has(x.w)}))}
// os cálculos do painel usam a frente aberta (S.f); troca temporariamente pela frente do relatório
function withFront(f,fn){const old=S.f;S.f=f;try{return fn()}finally{S.f=old}}

function chartPNG(option,w,h){
  const c=echarts.init(document.createElement('div'),null,{width:w,height:h,renderer:'canvas'});
  const txt={color:'#222',fontFamily:'Arial',fontSize:13};
  const ax=a=>a&&[].concat(a).map(x=>({...x,axisLabel:{...txt,...(x.type==='value'?{formatter:v=>fmt(v,2)}:{}),...x.axisLabel},splitLine:{lineStyle:{color:'#e3e3e3'}},axisLine:{lineStyle:{color:'#bbb'}}}));
  c.setOption({animation:false,color:PALETTE,textStyle:{fontFamily:'Arial'},...option,xAxis:ax(option.xAxis),yAxis:ax(option.yAxis)});
  const url=c.getDataURL({type:'png',pixelRatio:2,backgroundColor:'#fff'});c.dispose();return{url,w,h}}

function dashChart(w,rows,span){
  const ms=series(w),names=ms.map(m=>label(m,w.agg)),num=v=>fmt(v,v>=1000?0:1);
  const legend={top:0,textStyle:{color:'#222',fontSize:13}};
  if(w.type==='time'){if(!S.f.dateCol)return;
    const g=span<=62?'day':w.gran||'month',p=byPeriod(rows,g);if(p.length<2||(ms[0]==='__count'&&p.every(x=>x.rows.length<2)))return; // uma barra por dia sempre igual não informa nada
    const few=p.length*ms.length<=16;
    return{title:names.length===1&&ms[0]==='__count'?(g==='day'?'Registros por dia':'Registros por período'):g==='day'?'Produção diária':w.title,
      img:chartPNG({legend,grid:{left:8,right:16,top:40,bottom:8,containLabel:true},
        xAxis:{type:'category',data:p.map(x=>g==='day'?x.l.slice(0,5):x.l),axisLabel:{rotate:p.length>16?45:0}},yAxis:{type:'value',...(ms[0]==='__count'?{minInterval:1}:{})},
        series:ms.map((m,i)=>{let acc=0;return{name:names[i],type:w.style==='line'||w.style==='area'?'line':'bar',areaStyle:w.style==='area'?{opacity:.25}:undefined,barMaxWidth:46,
          label:{show:few,position:'top',color:'#222',formatter:x=>num(x.value)},
          data:p.map((x,k)=>{if(w.cumul&&w.agg==='distinct')return val(p.slice(0,k+1).flatMap(y=>y.rows),m,w.agg);const v=val(x.rows,m,w.agg);return +(w.cumul?acc+=v:v).toFixed(2)})}})},760,330)}}
  const c=colOf(S.f,w.dim);if(!c)return;
  let g=[...groupBy(rows,w.dim,c.type==='multi')].map(([k,r])=>({k,v:ms.map(m=>+val(r,m,w.agg).toFixed(2))})).sort((a,b)=>b.v.reduce((x,y)=>x+y,0)-a.v.reduce((x,y)=>x+y,0));
  if(g.length<2)return;
  if(w.type==='donut'){
    if(g.length>8)g=[...g.slice(0,8),{k:'Outros',v:[g.slice(8).reduce((s,x)=>s+x.v[0],0)]}];
    return{title:w.title,img:chartPNG({legend:{orient:'vertical',right:10,top:'middle',textStyle:{color:'#222',fontSize:13},formatter:short},
      series:[{type:'pie',radius:['42%','72%'],center:['32%','50%'],label:{color:'#222',fontSize:13,formatter:p=>fmt(p.percent,0)+'%'},data:g.map(x=>({name:x.k,value:+x.v[0].toFixed(2)}))}]},760,300)}}
  const limit=Math.min(w.limit||10,10),title=g.length>limit?`${w.dim}: ${limit} maiores (${names.join(' e ')})`:`${names.join(' e ')} por ${w.dim}`;
  g=g.slice(0,limit).reverse();
  return{title,img:chartPNG({legend,grid:{left:8,right:56,top:36,bottom:4,containLabel:true},xAxis:{type:'value'},yAxis:{type:'category',data:g.map(x=>x.k),axisLabel:{formatter:short}},
    series:ms.map((m,i)=>({name:names[i],type:'bar',stack:w.stack?'s':undefined,barMaxWidth:24,data:g.map(x=>x.v[i]),label:{show:!w.stack&&ms.length<3,position:'right',color:'#222',formatter:x=>num(x.value)}}))},
    760,Math.min(430,Math.max(220,g.length*(w.stack?30:18*ms.length+12)+70)))}}

// rows: registros normalizados de uma seção; frentes só de fotos não repetem os números
function dashSection(rows){
  const by=new Map();for(const r of rows){if(!by.has(r.front))by.set(r.front,[]);by.get(r.front).push(r)}
  let list=[...by];const main=list.filter(([,l])=>l.some(r=>r.qty.length));
  list=main.length?main:list.sort((a,b)=>b[1].length-a[1].length).slice(0,1);
  const kpis=[],charts=[];let count=0;
  for(const[f,l]of list)withFront(f,()=>{
    const raw=l.map(r=>r.raw),dates=l.map(r=>r.date).filter(Boolean),span=dates.length?(Math.max(...dates)-Math.min(...dates))/864e5:0;count+=raw.length;
    for(const{w,on}of dashChosen(f)){if(!on)continue;
      if(w.type==='kpi'){const col=validM(w)[0],agg=col?w.agg||'sum':'count';
        kpis.push({title:w.title,value:fmt(aggregate(raw,agg,col),2),unit:col&&!['count','distinct'].includes(agg)?unit(col):'',sub:AGGS[agg],isCount:!col})}
      else try{const c=dashChart(w,raw,span);c&&charts.push(c)}catch(e){console.warn(e)}}});
  return{kpis:kpis.slice(0,8),charts:charts.slice(0,4),count}}
