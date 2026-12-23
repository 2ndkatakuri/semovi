'use strict';
const PALETTE=['#00a859','#4f8cff','#f2d14b','#e86aa6','#9b7bff','#35c4d6','#e5484d','#a8c545','#c9a27e','#8b95b7'];
let charts=[],maps=[];
const WTYPES={kpi:'Card com valor',time:'Gráfico temporal',bar:'Gráfico de barras',donut:'Rosca / pizza',table:'Tabela de somatórias',matrix:'Matriz (categoria × período)',records:'Registros individuais',gallery:'Galeria de fotos',map:'Mapa',quality:'Qualidade dos dados'};
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function chart(el,opt){const c=echarts.init(el);const ax=a=>a&&[].concat(a).map(x=>({...x,axisLabel:{color:css('--mut'),...(x.type==='value'?{formatter:v=>fmt(v,2)}:{}),...x.axisLabel},splitLine:{lineStyle:{color:css('--line')}},axisLine:{lineStyle:{color:css('--line')}}}));
  c.setOption({color:PALETTE,backgroundColor:'transparent',textStyle:{fontFamily:'system-ui',color:css('--tx')},animationDuration:350,...opt,xAxis:ax(opt.xAxis),yAxis:ax(opt.yAxis)});charts.push(c);return c}
const tip={backgroundColor:'#10172b',borderColor:'#33406b',textStyle:{color:'#fff'},confine:true,valueFormatter:v=>fmt(v,2)};
const legend=()=>({type:'scroll',top:0,textStyle:{color:css('--mut')}});
const short=s=>s.length>26?s.slice(0,25)+'…':s;
const unit=n=>colOf(S.f,n)?.unit||'';
const validM=w=>(w.measures||[]).filter(n=>colOf(S.f,n));
const series=w=>validM(w).length?validM(w):['__count'];
const val=(rows,m,agg)=>m==='__count'?rows.length:aggregate(rows,agg||'sum',m);
const label=(m,agg)=>m==='__count'?'Registros':agg==='distinct'?m+' (sem repetir)':m;
function byPeriod(rows,g){const m=new Map();for(const r of rows){const d=toDate(r[S.f.dateCol]);if(!d)continue;const[k,l]=period(d,g);if(!m.has(k))m.set(k,{l,rows:[]});m.get(k).rows.push(r)}return[...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(e=>e[1])}

const R={
 kpi(el,w,rows){
  const agg=w.agg||'sum',col=validM(w)[0];const v=aggregate(rows,col?agg:'count',col);
  let cmp='';const{from,to}=S.filt;
  if(from&&to){const a=toDate(from),b=toDate(to),len=Math.round((b-a)/864e5)+1;
    const pa=new Date(a);pa.setDate(pa.getDate()-len);const pb=new Date(a);pb.setDate(pb.getDate()-1);
    const p=aggregate(filtered({from:iso(pa),to:iso(pb)}),col?agg:'count',col);
    if(p){const d=(v-p)/Math.abs(p)*100;cmp=`<span class="${d>=0?'up':'down'}">${d>=0?'▲':'▼'} ${fmt(Math.abs(d))}%</span> vs. período anterior (${fmt(p)})`}else cmp='sem base no período anterior'}
  const u=col&&!['count','distinct'].includes(agg)?unit(col):'';
  el.innerHTML=`<div class="val">${fmt(v,2)}<small>${esc(u)}</small></div><div class="sub">${cmp||AGGS[col?agg:'count']+' no filtro atual'}</div><div class="spark"></div>`;
  if(S.f.dateCol&&agg!=='distinct'){const p=byPeriod(rows,'month');chart($('.spark',el),{grid:{left:0,right:0,top:4,bottom:0},xAxis:{type:'category',show:false,data:p.map(x=>x.l)},yAxis:{type:'value',show:false},tooltip:{trigger:'axis',...tip},
    series:[{type:'line',smooth:true,symbol:'none',areaStyle:{opacity:.15},data:p.map(x=>+aggregate(x.rows,col?agg:'count',col).toFixed(2))}]})}
 },
 time(el,w,rows){
  el.innerHTML='<div class="chart"></div>';const p=byPeriod(rows,w.gran||'month');
  chart($('.chart',el),{legend:legend(),tooltip:{trigger:'axis',...tip},grid:{left:8,right:8,top:36,bottom:p.length>18?44:8,containLabel:true},
   dataZoom:p.length>18?[{type:'slider',height:18,bottom:8},{type:'inside'}]:[],
   xAxis:{type:'category',data:p.map(x=>x.l)},yAxis:{type:'value'},
   series:series(w).map(m=>{let acc=0;return{name:label(m,w.agg),type:w.style==='bar'?'bar':'line',smooth:true,areaStyle:w.style==='area'?{opacity:.25}:undefined,itemStyle:{borderRadius:w.style==='bar'?[4,4,0,0]:0},
     data:p.map((x,i)=>{if(w.cumul&&w.agg==='distinct')return val(p.slice(0,i+1).flatMap(y=>y.rows),m,w.agg);const v=val(x.rows,m,w.agg);return +(w.cumul?acc+=v:v).toFixed(2)})}})});
 },
 bar(el,w,rows){
  const c=colOf(S.f,w.dim);if(!c)return el.textContent='Escolha a coluna de agrupamento.';
  const ms=series(w),g=[...groupBy(rows,w.dim,c.type==='multi')].map(([k,r])=>({k,v:ms.map(m=>+val(r,m,w.agg).toFixed(2))})).sort((a,b)=>b.v.reduce((x,y)=>x+y,0)-a.v.reduce((x,y)=>x+y,0)).slice(0,w.limit||12).reverse();
  el.innerHTML=`<div class="chart" style="height:${Math.max(310,g.length*(w.stack?27:19*ms.length+10)+50)}px"></div>`;
  chart($('.chart',el),{legend:legend(),tooltip:{trigger:'axis',axisPointer:{type:'shadow'},...tip},grid:{left:8,right:24,top:34,bottom:4,containLabel:true},
   xAxis:{type:'value'},yAxis:{type:'category',data:g.map(x=>x.k),axisLabel:{formatter:short}},
   series:ms.map((m,i)=>({name:label(m,w.agg),type:'bar',stack:w.stack?'s':undefined,data:g.map(x=>x.v[i]),itemStyle:{borderRadius:w.stack?0:[0,4,4,0]}}))}).on('click',e=>crossFilter(w.dim,e.name));
 },
 donut(el,w,rows){
  const c=colOf(S.f,w.dim);if(!c)return el.textContent='Escolha a coluna de agrupamento.';
  const m=series(w)[0];let d=[...groupBy(rows,w.dim,c.type==='multi')].map(([name,r])=>({name,value:+val(r,m,w.agg).toFixed(2)})).sort((a,b)=>b.value-a.value);
  if(d.length>8)d=[...d.slice(0,8),{name:'Outros',value:+d.slice(8).reduce((s,x)=>s+x.value,0).toFixed(2)}];
  el.innerHTML='<div class="chart"></div>';
  chart($('.chart',el),{tooltip:{...tip,formatter:p=>`${esc(p.name)}<br><b>${fmt(p.value,2)}</b> (${fmt(p.percent)}%)`},legend:{type:'scroll',bottom:0,textStyle:{color:css('--mut')},formatter:short},
   series:[{type:'pie',radius:['45%','70%'],center:['50%','45%'],data:d,label:{formatter:p=>fmt(p.percent,0)+'%',color:css('--tx')},itemStyle:{borderColor:css('--panel'),borderWidth:2}}]}).on('click',e=>e.name!=='Outros'&&crossFilter(w.dim,e.name));
 },
 table(el,w,rows){
  const c=colOf(S.f,w.dim);if(!c)return el.textContent='Escolha a coluna de agrupamento.';
  const ms=validM(w),data=[...groupBy(rows,w.dim,c.type==='multi')].map(([k,r])=>[k,r.length,...ms.map(m=>aggregate(r,w.agg||'sum',m))]);
  let si=1,dir=-1;const draw=()=>{data.sort((a,b)=>(typeof a[si]==='number'?a[si]-b[si]:a[si].localeCompare(b[si]))*dir);
   el.innerHTML=`<div class="scroll"><table><thead><tr>${[w.dim,'Registros',...ms.map(m=>label(m,w.agg))].map((h,i)=>`<th class="${i?'n':''}">${esc(h)}${i===si?(dir<0?' ▼':' ▲'):''}</th>`).join('')}</tr></thead><tbody>${data.map(r=>`<tr>${r.map((v,i)=>`<td class="${i?'n':''}">${i?fmt(v,2):esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
   <tfoot><tr><th>TOTAL</th><th class="n">${fmt(rows.length)}</th>${ms.map(m=>`<th class="n">${fmt(aggregate(rows,w.agg||'sum',m),2)}</th>`).join('')}</tr></tfoot></table></div>`;
   $$('thead th',el).forEach((th,i)=>th.onclick=()=>{dir=si===i?-dir:-1;si=i;draw()});$$('tbody tr',el).forEach((tr,i)=>tr.onclick=()=>crossFilter(w.dim,data[i][0]))};draw();
 },
 matrix(el,w,rows){
  const c=colOf(S.f,w.dim);if(!c||!S.f.dateCol)return el.textContent='Requer coluna de data e agrupamento.';
  const m=series(w)[0],p=byPeriod(rows,w.gran||'month'),keys=[...groupBy(rows,w.dim,c.type==='multi').keys()].sort();
  const cells=p.map(x=>{const g=groupBy(x.rows,w.dim,c.type==='multi');return keys.map(k=>g.has(k)?val(g.get(k),m,w.agg):null)});
  const max=Math.max(1e-9,...cells.flat().filter(v=>v!=null));
  el.innerHTML=`<div class="sub">${esc(label(m,w.agg))}</div><div class="scroll"><table><thead><tr><th>${esc(w.dim)}</th>${p.map(x=>`<th class="n">${x.l}</th>`).join('')}</tr></thead><tbody>${keys.map((k,i)=>`<tr><td>${esc(k)}</td>${cells.map(col=>`<td class="n" style="background:rgba(0,168,89,${col[i]?.08+.6*col[i]/max:0})">${col[i]==null?'':fmt(col[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 },
 records(el,w,rows){
  const cols=S.f.cols.filter(c=>!['ignore','photo','file','coords'].includes(c.type)).filter(c=>rows.some(r=>r[c.name]));
  const rank=c=>c.name===S.f.dateCol?0:c.name===S.f.titleCol?1:c.type==='category'?2:c.type==='number'?3:4;cols.sort((a,b)=>rank(a)-rank(b));
  let page=0,si=S.f.dateCol,dir=-1;const N=25;
  const key=(r)=>{const t=colOf(S.f,si)?.type;return t==='date'?toDate(r[si])?.getTime()||0:t==='number'?toNum(r[si])??-1e18:r[si]||''};
  const draw=()=>{const d=[...rows];if(si)d.sort((a,b)=>{const x=key(a),y=key(b);return(typeof x==='number'?x-y:x.localeCompare(y,'pt',{numeric:true}))*dir});
   const pages=Math.max(1,Math.ceil(d.length/N));page=Math.min(page,pages-1);const view=d.slice(page*N,page*N+N);
   el.innerHTML=`<div class="scroll" style="max-height:600px"><table><thead><tr>${cols.map(c=>`<th>${esc(c.name)}${si===c.name?(dir<0?' ▼':' ▲'):''}</th>`).join('')}</tr></thead><tbody>${view.map(r=>`<tr>${cols.map(c=>`<td class="${c.type==='number'?'n':''}" title="${esc(r[c.name])}">${esc(r[c.name])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
   <div class="pager"><span class="sub">${fmt(d.length)} registros · página ${page+1} de ${pages}</span><button class="btn sm">‹ Anterior</button><button class="btn sm">Próxima ›</button></div>`;
   $$('th',el).forEach((th,i)=>th.onclick=()=>{dir=si===cols[i].name?-dir:-1;si=cols[i].name;draw()});
   $$('tbody tr',el).forEach((tr,i)=>tr.onclick=()=>openRecord(d,page*N+i));
   const[a,b]=$$('.pager button',el);a.onclick=()=>{if(page){page--;draw()}};b.onclick=()=>{if(page<pages-1){page++;draw()}}};draw();
 },
 gallery(el,w,rows){
  const cols=colsOf(S.f,'photo').map(c=>c.name),d=[...rows].sort((a,b)=>(toDate(b[S.f.dateCol])||0)-(toDate(a[S.f.dateCol])||0));
  const all=d.flatMap(r=>cols.filter(c=>r[c]).map(c=>({p:r[c],cap:[r[S.f.dateCol],r[S.f.titleCol]].filter(Boolean).join(' · ')})));
  let n=24;const draw=()=>{el.innerHTML=`<p class="sub" style="margin-bottom:8px">${fmt(all.length)} fotos no filtro atual${Drive.ready?'':' — fotos ainda não ativadas'}</p><div class="gallery">${all.slice(0,n).map(x=>phHTML(x.p,x.cap)).join('')}</div>${n<all.length?'<p class="pager"><button class="btn more">Carregar mais</button></p>':''}`;
   hydrate(el);$('.more',el)&&($('.more',el).onclick=()=>{n+=24;draw()})};draw();
 },
 map(el,w,rows){
  const c=colsOf(S.f,'coords')[0];if(!c)return el.textContent='Nenhuma coluna do tipo Coordenada.';
  const g=groupBy(rows.filter(r=>toCoord(r[c.name])),c.name),n=[...g.values()].reduce((s,a)=>s+a.length,0);
  el.innerHTML=`<p class="sub">${fmt(n)} de ${fmt(rows.length)} registros com coordenada válida · ${fmt(g.size)} pontos distintos</p><div class="map"></div>`;
  const map=L.map($('.map',el),{scrollWheelZoom:false}).setView([-3.2,-52.2],10);maps.push(map);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map);
  const pts=[];for(const[k,list]of g){const ll=toCoord(k);pts.push(ll);
   L.circleMarker(ll,{radius:Math.min(24,5+Math.sqrt(list.length)*1.4),color:'#00a859',fillOpacity:.55}).addTo(map).bindPopup(`<b>${list.length} registro(s)</b><br>${esc([...new Set(list.map(r=>r[S.f.titleCol]))].slice(0,8).join(', '))}`)}
  if(pts.length)map.fitBounds(pts,{padding:[30,30],maxZoom:12});
 },
 quality(el,w,rows){
  const checks=[],add=(t,list)=>checks.push([t,list]);
  const cc=colsOf(S.f,'coords')[0];if(cc){add('Sem coordenada válida',rows.filter(r=>!toCoord(r[cc.name])));
   const g=[...groupBy(rows.filter(r=>toCoord(r[cc.name])),cc.name).values()].sort((a,b)=>b.length-a.length)[0];if(g&&g.length>20)add('Mesma coordenada repetida (suspeita de GPS do escritório)',g)}
  const ph=colsOf(S.f,'photo');if(ph.length)add('Sem nenhuma foto',rows.filter(r=>ph.every(c=>!r[c.name])));
  if(S.f.dateCol){const dims=[S.f.dateCol,S.f.titleCol,...colsOf(S.f,'category').filter(c=>/encarreg|equipe/i.test(c.name)).map(c=>c.name)];
   add('Possíveis duplicados (mesma data, local e equipe)',[...groupBy(rows.map(r=>({r,k:dims.map(d=>r[d]).join('|')})),'k').values()].filter(a=>a.length>1).flatMap(a=>a.map(x=>x.r)));
   const now=new Date();add('Data no futuro',rows.filter(r=>toDate(r[S.f.dateCol])>now))}
  const km=colsOf(S.f,'number').filter(c=>/\(km\)/i.test(c.name));
  if(km.length>1)add(`"${km[0].name}" diferente de "${km[1].name}" (conferir: km inicial/final?)`,rows.filter(r=>{const a=toNum(r[km[0].name]),b=toNum(r[km[1].name]);return a!=null&&b!=null&&a!==b}));
  for(const c of colsOf(S.f,'number')){const v=rows.map(r=>toNum(r[c.name])).filter(x=>x>0).sort((a,b)=>a-b);if(v.length<20)continue;const lim=v[Math.floor(v.length*.98)]*2;const o=rows.filter(r=>toNum(r[c.name])>lim);if(o.length)add(`Valor muito alto em ${c.name} (> ${fmt(lim)})`,o)}
  el.innerHTML=`<div class="scroll"><table><tbody>${checks.map(([t,l])=>`<tr><td style="white-space:normal">${l.length?'⚠️':'✅'} ${esc(t)}</td><td class="n"><b>${fmt(l.length)}</b></td></tr>`).join('')}</tbody></table></div><p class="sub">Clique em um item para revisar os registros.</p>`;
  $$('tr',el).forEach((tr,i)=>tr.onclick=()=>checks[i][1].length&&openRecord(checks[i][1],0));
 }
};
