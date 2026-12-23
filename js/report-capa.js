'use strict';
// Capas (A4, 1240 x 1754) e linhas do cabeçalho de seção
const CW=1240,CH=1754;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
const loadImg=async src=>{const i=new Image();i.src=src;await i.decode();return i};
function drawCover(x,img,X,Y,W,H){const k=Math.max(W/img.width,H/img.height),sw=W/k,sh=H/k;x.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,X,Y,W,H)}

// Linha fina em toda a largura do texto (16 cm), com trecho grosso à esquerda (superior) ou à direita (inferior)
function lineImage(top){const[c,x]=canvas(1890,22);x.fillStyle='#1f7a45';x.fillRect(0,top?15:0,1890,4);x.fillStyle='#00642f';
  if(top)x.fillRect(0,0,560,19);else x.fillRect(1890-450,0,450,21);return{url:c.toDataURL('image/png'),w:1890,h:22}}

async function photoImage(it){const f=await Drive.file(it.path,it.front);if(!f)throw Error('Foto da capa não encontrada.');let blob;
  try{const r=await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w1600`,{referrerPolicy:'no-referrer'});if(!r.ok)throw 0;blob=await r.blob();if(!blob.type.startsWith('image'))throw 0}
  catch{const{images}=await apiPost({action:'images',front:it.front,paths:[it.path]});if(!images[it.path])throw Error('Não foi possível baixar a foto da capa.');blob=await(await fetch('data:image/jpeg;base64,'+images[it.path])).blob()}
  return createImageBitmap(blob)}

async function coverImage(spec,text){
  const[c,x]=canvas(CW,CH);x.fillStyle='#fff';x.fillRect(0,0,CW,CH);
  const date=(color,px,y)=>{if(!spec.date)return;x.fillStyle=color;x.font=`bold ${px}px Arial, "Liberation Sans", sans-serif`;x.textAlign='right';x.textBaseline='middle';x.fillText(text,CW-44,y,CW-90)};
  if(spec.type==='padrao'){x.drawImage(await loadImg('assets/rel/capa.jpg'),0,0,CW,CH);date('#00a859',33,1666)}
  else if(spec.type==='mosaico'){x.drawImage(await loadImg('assets/rel/capa-mosaico.jpg'),0,0,CW,CH);date('#00552b',48,1650)}
  else if(spec.type==='upload'){if(!spec.upload)throw Error('Envie a imagem da capa.');const i=await loadImg(spec.upload),dif=Math.abs(i.width/i.height/(CW/CH)-1);
    if(dif<.12)drawCover(x,i,0,0,CW,CH);else{const k=Math.min(CW/i.width,CH/i.height);x.drawImage(i,(CW-i.width*k)/2,(CH-i.height*k)/2,i.width*k,i.height*k)}
    if(spec.date){x.font='bold 36px Arial, "Liberation Sans", sans-serif';const w=Math.min(x.measureText(text).width+48,CW-60);x.fillStyle='rgba(255,255,255,.92)';x.fillRect(CW-20-w,1652,w,66);date('#00552b',36,1686)}}
  else{if(!spec.photos?.length)throw Error('Escolha ao menos uma foto para a capa.');
    const imgs=await Promise.all(spec.photos.map(photoImage)),Y=470,H=1040,G=14;
    const boxes=imgs.length===1?[[0,Y,CW,H]]:imgs.length===2?[[0,Y,CW,(H-G)/2],[0,Y+(H+G)/2,CW,(H-G)/2]]:[[0,Y,CW,H*.58],[0,Y+H*.58+G,(CW-G)/2,H*.42-G],[(CW+G)/2,Y+H*.58+G,(CW-G)/2,H*.42-G]];
    imgs.forEach((i,n)=>drawCover(x,i,...boxes[n]));
    const poly=(color,pts)=>{x.fillStyle=color;x.beginPath();pts.forEach((p,n)=>n?x.lineTo(...p):x.moveTo(...p));x.closePath();x.fill()};
    poly('#fff',[[0,0],[CW,0],[CW,444],[0,534]]);poly('#00552b',[[0,0],[CW,0],[CW,426],[0,516]]);
    x.fillStyle='#fff';x.textAlign='left';x.textBaseline='alphabetic';x.font='bold 176px Arial, "Liberation Sans", sans-serif';x.fillText('SEMOVI',90,214);
    x.fillStyle='#00a859';x.fillRect(96,250,560,10);x.fillStyle='#fff';x.font='46px Arial, "Liberation Sans", sans-serif';x.fillText('Secretaria Municipal de',96,328);x.fillText('Obras, Viação e Infraestrutura',96,386);
    poly('#00a859',[[0,1540],[540,1632],[440,1632],[0,1575]]);poly('#00552b',[[0,1590],[440,1668],[0,1730]]);date('#00552b',48,1660)}
  return{url:c.toDataURL('image/jpeg',.87),w:CW,h:CH};
}

/* ---------- controles de capa na janela do relatório ---------- */
const coverState={upload:null,photos:[]};
try{coverState.upload=localStorage.getItem('obrabi.capaImg')}catch{}
function coverControls(){const last=localStorage.getItem('obrabi.capa')||'padrao';
  const o=(v,l)=>`<option value="${v}" ${v===last?'selected':''}>${l}</option>`;
  return `<div class="row"><label>Capa<select id="cv">${o('padrao','Padrão do modelo')}${o('mosaico','SEMOVI mosaico')}${o('upload','Enviar imagem')}${o('foto','Criar com fotos do relatório')}${o('none','Sem capa')}</select></label><span id="cvdw"><input type="checkbox" id="cvd" checked> Escrever o período na capa</span></div>
  <div class="row" id="cvu"><label>Imagem da capa (JPG ou PNG, de preferência em formato A4 vertical)<input type="file" id="cvf" accept="image/jpeg,image/png"></label></div>
  <div id="cvpick"><button type="button" class="btn" id="cvload">🖼 Escolher fotos (até 3)</button><div id="cvg" class="gallery scroll" style="max-height:260px;margin-top:8px"></div></div>
  <div class="row"><button type="button" class="btn sm" id="cvsee">👁 Ver capa</button></div><img id="cvp" alt="Prévia da capa" style="display:none;max-height:340px;border:1px solid var(--line)">`}
const coverSpec=()=>({type:$('#cv').value,date:$('#cvd').checked,upload:coverState.upload,photos:[...coverState.photos]});
function bindCover(listPhotos,periodText){
  coverState.photos=[];
  const preview=async()=>{const s=coverSpec(),img=$('#cvp');if(s.type==='none'||(s.type==='foto'&&!s.photos.length)||(s.type==='upload'&&!s.upload)){img.style.display='none';return}
    try{const r=await coverImage(s,await periodText());if(img.isConnected){img.src=r.url;img.style.display='block'}}catch(e){toast(e.message)}};
  const vis=()=>{const t=$('#cv').value;$('#cvu').style.display=t==='upload'?'':'none';$('#cvpick').style.display=t==='foto'?'':'none';$('#cvdw').style.display=t==='none'?'none':'';$('#cvsee').style.display=t==='none'?'none':'';$('#cvp').style.display='none'};
  $('#cv').onchange=()=>{localStorage.setItem('obrabi.capa',$('#cv').value);vis();preview()};$('#cvd').onchange=preview;$('#cvsee').onclick=preview;vis();
  $('#cvf').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const j=await toJpeg(file,1754);coverState.upload=j.url;try{localStorage.setItem('obrabi.capaImg',j.url)}catch{}preview()}catch{toast('Não foi possível ler essa imagem.')}};
  const reset=()=>{coverState.photos=[];$('#cvg').innerHTML=''};
  $('#cvload').onclick=async()=>{const box=$('#cvg');reset();if(!Drive.ready)return toast('As fotos ainda não foram ativadas.');box.textContent='Carregando…';
    try{const all=await listPhotos();if(!box.isConnected)return;if(!all.length){box.textContent='Nenhuma foto no período selecionado.';return}
      box.innerHTML='';let n=0;const more=document.createElement('button');more.className='btn';more.textContent='Mais fotos';
      const io=new IntersectionObserver(es=>es.forEach(async e=>{if(!e.isIntersecting)return;io.unobserve(e.target);const el=e.target,it=all[el.dataset.i];
        try{const f=await Drive.file(it.path,it.front);if(!f)throw 0;const img=new Image();img.referrerPolicy='no-referrer';img.src=f.thumb;el.querySelector('span').textContent='';el.prepend(img)}catch{el.querySelector('span').textContent='indisponível'}}),{root:box});
      const mark=()=>$$('.ph',box).forEach(el=>{const k=coverState.photos.indexOf(all[el.dataset.i]);el.style.outline=k<0?'':'4px solid var(--acc)';el.style.outlineOffset='-4px';el.querySelector('b').textContent=(k<0?'':`✓ ${k+1} · `)+all[el.dataset.i].cap});
      const add=()=>{for(const end=Math.min(n+24,all.length);n<end;n++){const el=document.createElement('div');el.className='ph';el.dataset.i=n;el.innerHTML='<span>…</span><b></b>';
          el.onclick=()=>{const it=all[el.dataset.i],k=coverState.photos.indexOf(it);if(k>=0)coverState.photos.splice(k,1);else if(coverState.photos.length<3)coverState.photos.push(it);else return toast('Máximo de 3 fotos na capa.');mark();preview()};
          box.insertBefore(el,more.parentNode?more:null);io.observe(el)}if(n>=all.length)more.remove();mark()};
      box.append(more);more.onclick=add;add();
    }catch(e){box.textContent=e.message}};
  return reset;
}
