const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const readableSize=bytes=>bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':Math.ceil(bytes/1024)+' KB';
let catalog,photoSelection=[],photoIndex=0,pdfSession=null,pdfLibrary=null,toastTimer;
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,4200);}
function empty(text){return `<p class="empty">${escape(text)}</p>`;}

async function initialize(){
  try{
    const response=await fetch('data/catalog.json');if(!response.ok)throw new Error('培训资料目录读取失败');catalog=await response.json();
    $('#fact-people').textContent=catalog.peopleCount;$('#fact-archived').textContent=`${catalog.archivedCount}/${catalog.peopleCount}`;
    $('#fact-projects').textContent=catalog.projectCount;$('#fact-photos').textContent=catalog.photoCount;
    $('#program-period').textContent=catalog.period.replaceAll('-','.');
    const representative=catalog.photos.find(p=>p.image==='assets/photos/photo-03.webp')||catalog.photos[0];if(representative)$('#hero-photo').src=representative.image;
    $('#workbook-link').href=catalog.workbook.url;
    $('#workbook-link').setAttribute('download',catalog.workbook.name);
    $('#roster-title').textContent=catalog.rosterTitle||'应参加培训人员名单';$('#roster-count').textContent=`${catalog.peopleCount}人`;
    $('#program-rows').innerHTML=catalog.projects.map((project,index)=>`<tr><td>${String(index+1).padStart(2,'0')}</td><td>${escape(project.name)}</td><td>${escape(project.people)}</td><td>${escape(project.date)}</td></tr>`).join('');
    $('#roster-names').innerHTML=catalog.roster.map(person=>`<a href="#archives" data-goto="${escape(person.name)}">${escape(person.name)}</a>`).join('');
    $$('[data-goto]').forEach(link=>link.addEventListener('click',()=>{const name=link.dataset.goto;$('#student-search').value='';renderStudents();const student=$$('.student').find(el=>el.dataset.name===name);if(student){openStudent(student);student.scrollIntoView({block:'center'});}}));
    $('#student-search').addEventListener('input',renderStudents);
    $('#expand-all').addEventListener('click',()=>$$('.student').forEach(openStudent));
    $('#collapse-all').addEventListener('click',()=>$$('.student').forEach(el=>{el.open=false;}));
    $('#missing-note').textContent=catalog.missing.length?`名单中暂未找到个人档案（标记为“暂无资料”）：${catalog.missing.join('、')}。仅表示材料尚未归档，不代表未参加培训。`:'Excel 名单内学生均已找到姓名对应的档案。';
    $('#photo-total').textContent=`共 ${catalog.photos.length} 张培训照片`;
    $('#photo-group').insertAdjacentHTML('beforeend',[...new Set(catalog.photos.map(photo=>photo.group))].map(group=>`<option value="${escape(group)}">${escape(group)}</option>`).join(''));
    $('#photo-group').addEventListener('change',renderPhotos);
    renderStudents();renderPhotos();renderDocuments();
    const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){$$('#main-nav a').forEach(link=>link.classList.toggle('active',link.hash==='#'+entry.target.id));}}},{rootMargin:'-15% 0px -68% 0px',threshold:0});
    $$('main>section[id]').forEach(section=>observer.observe(section));
  }catch(error){toast(error.message);$('#student-list').innerHTML=empty('请通过本地预览服务打开网页。如仍无法读取，请检查 data/catalog.json 是否完整。');}
}
function openStudent(element){if(element&&!element.open)element.open=true;}

function materialItem(person,item){
  const file=person.file;
  return `<div class="material-item"><div class="material-info"><strong>${escape(item.label)}</strong><small>${escape(item.pagesText)} · 共 ${item.pageCount} 页 · 原始PDF</small></div><div class="material-actions"><button type="button" data-pdf="${escape(file.previewUrl||file.url)}" data-page="${item.startPage}" data-context="${escape(item.label)} ${escape(item.pagesText)}">预览</button><a href="${file.url}" download="${escape(file.name)}">下载</a></div></div>`;
}
function categoryBlock(person,category){
  const content=category.available
    ? category.items.map(item=>materialItem(person,item)).join('')
    : `<p class="no-material">${escape(category.missingText||'暂无资料')}</p>`;
  return `<section class="category ${category.available?'':'empty'}"><h4><span class="cat-mark" aria-hidden="true"></span>${escape(category.label)}</h4>${content}</section>`;
}
function studentBadges(person){
  return person.categories.map(category=>`<span class="badge ${category.available?'':'off'}">${escape(category.label)}：${category.available?'已归档':'暂无资料'}</span>`).join('');
}
function studentBlock(person){
  const archived=person.status==='archived'&&person.file;
  const meta=archived
    ? `<span>应参训学生</span><span class="dot">·</span><span>原始PDF ${person.file.pages} 页</span><span class="dot">·</span><span>${readableSize(person.file.bytes)}</span><span class="dot">·</span><span>已归档 ${person.availableCount}/4 类材料</span>`
    : '<span>应参训学生</span><span class="dot">·</span><span>暂无个人培训档案</span>';
  const grid=`<div class="category-grid">${person.categories.map(category=>categoryBlock(person,category)).join('')}</div>`;
  const body=archived
    ? `${grid}${person.notes.length?`<ul class="student-notes">${person.notes.map(note=>`<li>${escape(note)}</li>`).join('')}</ul>`:''}<div class="student-file-line"><p>原始文件：${escape(person.file.path)}（整份保留，未拆分、未修改）${person.file.previewUrl?`<br><span class="preview-note">在线预览使用压缩副本（${readableSize(person.file.previewBytes)}，原件 ${readableSize(person.file.bytes)}），手机打开更快；下载与新窗口为原始 PDF。</span>`:''}</p><div class="file-buttons"><button type="button" class="tool-button" data-pdf="${escape(person.file.previewUrl||person.file.url)}" data-page="1" data-context="完整档案 PDF">阅读整份档案</button><a class="tool-button" href="${person.file.url}" download="${escape(person.file.name)}">下载完整PDF</a><a class="tool-button" href="${person.file.url}" target="_blank" rel="noopener">新窗口打开</a></div></div>`
    : `${grid}<p class="student-missing-note">该学生在 Excel 应参训名单中，但未找到以姓名命名的个人 PDF 材料，以上四类材料均标记为“暂无资料”。仅表示材料尚未归档，不代表未参加培训。</p>`;
  return `<details class="student ${archived?'':'missing'}" data-name="${escape(person.name)}"><summary class="student-summary"><span class="student-avatar" aria-hidden="true">${escape(person.name.slice(0,1))}</span><div class="student-main"><div class="student-name">${escape(person.name)}</div><div class="student-meta">${meta}</div></div><div class="student-badges" aria-hidden="true">${studentBadges(person)}</div><svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="student-body">${body}</div></details>`;
}
function renderStudents(){
  const keyword=$('#student-search').value.trim().replace(/\s+/g,'');
  const students=catalog.students.filter(person=>!keyword||person.name.replace(/\s+/g,'').includes(keyword));
  $('#archive-result-count').textContent=keyword?`搜索“${keyword}”：找到 ${students.length} 位学生`:`应参训名单 ${catalog.peopleCount} 人 · 已归档 ${catalog.archivedCount} 人 · 暂无资料 ${catalog.missing.length} 人 · 按 Excel 名单顺序排列`;
  $('#student-list').innerHTML=students.length?students.map(studentBlock).join(''):empty('没有匹配的学生姓名，请检查输入或清空搜索框');
  bindPDFButtons();
}

function renderPhotos(){
  const group=$('#photo-group').value;photoSelection=catalog.photos.filter(photo=>!group||photo.group===group);
  $('#photo-wall').innerHTML=photoSelection.length?photoSelection.map(photo=>`<button class="photo-tile" data-photo="${photo.id}" aria-label="放大照片 ${escape(photo.name)}"><span class="image-frame"><img src="${photo.thumb}" alt="${escape(photo.name)}" loading="lazy" decoding="async"></span><span class="filename" title="${escape(photo.name)}">${escape(photo.name)}</span></button>`).join(''):empty('该分组暂无照片');
  $$('[data-photo]').forEach(button=>button.addEventListener('click',()=>openPhoto(Number(button.dataset.photo))));
}
function documentCard(file){
  return `<article class="document-card"><div><span class="document-icon" aria-hidden="true">签</span><div><strong>${escape(file.name)}</strong><small>共 ${file.pages} 页 · ${readableSize(file.bytes)} · 原始扫描PDF${file.previewUrl?` · 在线预览版 ${readableSize(file.previewBytes)}`:''}</small></div></div><div class="doc-actions"><button type="button" data-pdf="${escape(file.previewUrl||file.url)}" data-page="1" data-context="培训签到表">在线预览</button><a href="${file.url}" download="${escape(file.name)}">下载PDF</a><a href="${file.url}" target="_blank" rel="noopener">新窗口打开</a></div></article>`;
}
function renderDocuments(){
  $('#signup-files').innerHTML=catalog.signup.length?catalog.signup.map(documentCard).join(''):empty('当前目录未找到培训签到表');
  bindPDFButtons();
}
function findFile(key){
  const files=[...catalog.students.map(s=>s.file).filter(Boolean),...catalog.signup];
  return files.find(file=>file.url===key||file.previewUrl===key);
}
function bindPDFButtons(){
  $$('[data-pdf]').forEach(button=>button.onclick=()=>{const file=findFile(button.dataset.pdf);if(file)openPDF(file,Number(button.dataset.page||1),button.dataset.context||'');else toast('未找到对应原始文件');});
}
$('#menu-toggle').addEventListener('click',()=>{const open=$('#main-nav').classList.toggle('open');$('#menu-toggle').setAttribute('aria-expanded',String(open));});
$$('#main-nav a').forEach(link=>link.addEventListener('click',()=>{$('#main-nav').classList.remove('open');$('#menu-toggle').setAttribute('aria-expanded','false');}));

async function openPDF(file,startPage=1,context=''){
  await closePDFSession();
  const source=file.previewUrl||file.url;
  const session={file,page:startPage,zoom:1,rotation:0,sequence:0,document:null,loading:null,renderTask:null};pdfSession=session;
  const dialog=$('#pdf-dialog');if(!dialog.open)dialog.showModal();
  $('#pdf-title').textContent=file.name;$('#pdf-subtitle').textContent=file.previewUrl?`共 ${file.pages} 页 · 在线预览版 ${readableSize(file.previewBytes)}（原件 ${readableSize(file.bytes)}）· 按需加载`:`共 ${file.pages} 页 · ${readableSize(file.bytes)} · 原始PDF按需加载`;
  $('#pdf-context').hidden=!context;$('#pdf-context').textContent=context?`当前定位：${context}（在完整PDF中查看）`:'';
  $('#pdf-original').href=file.url;$('#pdf-download').href=file.url;$('#pdf-download').setAttribute('download',file.name);
  $('#pdf-pages').textContent=file.pages;$('#pdf-page').max=file.pages;$('#pdf-page').value=startPage;$('#pdf-zoom').textContent='100%';
  $('#pdf-canvas').hidden=true;$('#pdf-message').hidden=false;$('#pdf-message').textContent='正在加载PDF阅读器…';setPDFButtons(false);
  try{
    if(!pdfLibrary){pdfLibrary=await import('./vendor/pdf.min.mjs');pdfLibrary.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;}
    if(pdfSession!==session)return;
    session.loading=pdfLibrary.getDocument({url:new URL(source,document.baseURI).href,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href,wasmUrl:new URL('./vendor/wasm/',import.meta.url).href,iccUrl:new URL('./vendor/iccs/',import.meta.url).href,disableAutoFetch:true,disableStream:true,rangeChunkSize:262144,isEvalSupported:false});
    session.document=await session.loading.promise;if(pdfSession!==session){await session.document.destroy();return;}
    $('#pdf-pages').textContent=session.document.numPages;$('#pdf-page').max=session.document.numPages;
    if(startPage>session.document.numPages)session.page=1;
    await renderPDF(session);
  }catch(error){if(pdfSession!==session)return;$('#pdf-message').hidden=false;$('#pdf-message').textContent='PDF暂时无法在内置阅读器中显示，请点击“下载PDF”或“新窗口打开”使用浏览器阅读。';$('#pdf-canvas').hidden=true;console.error('PDF preview failed:',file.name,error);}
}
function setPDFButtons(ready){
  for(const id of ['#pdf-minus','#pdf-plus','#pdf-rotate','#pdf-page'])$(id).disabled=!ready;
  $('#pdf-prev').disabled=!ready||pdfSession.page<=1;$('#pdf-next').disabled=!ready||pdfSession.page>=(pdfSession.document?.numPages||1);
}
async function renderPDF(session){
  if(pdfSession!==session||!session.document)return;const sequence=++session.sequence;
  if(session.renderTask){session.renderTask.cancel();try{await session.renderTask.promise;}catch{}session.renderTask=null;}
  if(sequence!==session.sequence||pdfSession!==session)return;
  $('#pdf-message').hidden=false;$('#pdf-message').textContent=`正在读取第${session.page}页…`;$('#pdf-canvas').hidden=true;setPDFButtons(false);
  try{
    const page=await session.document.getPage(session.page);if(sequence!==session.sequence||pdfSession!==session)return;
    const raw=page.getViewport({scale:1,rotation:(page.rotate+session.rotation)%360});
    const available=Math.max(220,Math.min(1080,$('#pdf-stage').clientWidth-48));const viewport=page.getViewport({scale:available/raw.width*session.zoom,rotation:(page.rotate+session.rotation)%360});
    const pixelScale=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16000000/(viewport.width*viewport.height)));
    const canvas=$('#pdf-canvas');canvas.width=Math.floor(viewport.width*pixelScale);canvas.height=Math.floor(viewport.height*pixelScale);canvas.style.width=Math.round(viewport.width)+'px';canvas.style.height=Math.round(viewport.height)+'px';canvas.setAttribute('aria-label',`${session.file.name} 第${session.page}页`);
    session.renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:pixelScale===1?null:[pixelScale,0,0,pixelScale,0,0]});await session.renderTask.promise;
    if(sequence!==session.sequence||pdfSession!==session)return;
    $('#pdf-message').hidden=true;canvas.hidden=false;$('#pdf-page').value=session.page;$('#pdf-zoom').textContent=Math.round(session.zoom*100)+'%';setPDFButtons(true);
    $('#pdf-stage').scrollTop=0;session.renderTask=null;
  }catch(error){if(pdfSession!==session||sequence!==session.sequence||error?.name==='RenderingCancelledException')return;$('#pdf-message').hidden=false;$('#pdf-message').textContent='该页加载失败，可尝试重新翻页或下载PDF查看。';$('#pdf-canvas').hidden=true;setPDFButtons(true);console.error('PDF page failed:',session.file.name,session.page,error);}
}
async function closePDFSession(){
  const session=pdfSession;pdfSession=null;if(!session)return;
  session.sequence++;if(session.renderTask){session.renderTask.cancel();try{await session.renderTask.promise;}catch{}}
  try{if(session.document)await session.document.destroy();else if(session.loading)await session.loading.destroy();}catch{}
  if(!pdfSession){const canvas=$('#pdf-canvas');canvas.hidden=true;canvas.width=1;canvas.height=1;}
}
$('#close-pdf').addEventListener('click',()=>$('#pdf-dialog').close());
$('#pdf-dialog').addEventListener('close',()=>{closePDFSession();$('#pdf-dialog').classList.remove('expanded');updateFullscreenLabels();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});
$('#pdf-prev').addEventListener('click',()=>{if(pdfSession?.document&&pdfSession.page>1){pdfSession.page--;pdfSession.rotation=0;renderPDF(pdfSession);}});
$('#pdf-next').addEventListener('click',()=>{if(pdfSession?.document&&pdfSession.page<pdfSession.document.numPages){pdfSession.page++;pdfSession.rotation=0;renderPDF(pdfSession);}});
$('#pdf-page').addEventListener('change',event=>{if(!pdfSession?.document)return;const page=Number(event.target.value);if(!Number.isInteger(page)||page<1||page>pdfSession.document.numPages){event.target.value=pdfSession.page;toast('请输入有效页码');return;}pdfSession.page=page;pdfSession.rotation=0;renderPDF(pdfSession);});
$('#pdf-minus').addEventListener('click',()=>{if(pdfSession?.document){pdfSession.zoom=Math.max(.5,pdfSession.zoom-.25);renderPDF(pdfSession);}});
$('#pdf-plus').addEventListener('click',()=>{if(pdfSession?.document){pdfSession.zoom=Math.min(3,pdfSession.zoom+.25);renderPDF(pdfSession);}});
$('#pdf-rotate').addEventListener('click',()=>{if(pdfSession?.document){pdfSession.rotation=(pdfSession.rotation+90)%360;renderPDF(pdfSession);}});
function updateFullscreenLabels(){const pdfFull=document.fullscreenElement===$('#pdf-dialog')||$('#pdf-dialog').classList.contains('expanded');$('#pdf-fullscreen').textContent=pdfFull?'退出全屏':'全屏';const photoFull=document.fullscreenElement===$('#photo-dialog')||$('#photo-dialog').classList.contains('expanded');$('#photo-fullscreen').setAttribute('aria-label',photoFull?'退出全屏照片':'全屏照片');}
async function fullscreen(dialog){
  if(dialog.classList.contains('expanded'))dialog.classList.remove('expanded');
  else if(document.fullscreenElement){try{await document.exitFullscreen();}catch{}}
  else{try{if(dialog.requestFullscreen)await dialog.requestFullscreen();}catch{}if(document.fullscreenElement!==dialog)dialog.classList.add('expanded');}
  updateFullscreenLabels();
}
document.addEventListener('fullscreenchange',updateFullscreenLabels);
$('#pdf-fullscreen').addEventListener('click',async()=>{await fullscreen($('#pdf-dialog'));if(pdfSession?.document)renderPDF(pdfSession);});
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(pdfSession?.document)renderPDF(pdfSession);},200);});

function openPhoto(id){photoIndex=photoSelection.findIndex(photo=>photo.id===id);if(photoIndex<0)return;showPhoto();$('#photo-dialog').showModal();}
function showPhoto(){const photo=photoSelection[photoIndex];$('#photo-position').textContent=`${photoIndex+1} / ${photoSelection.length}`;$('#lightbox-photo').src=photo.image;$('#lightbox-photo').alt=photo.name;$('#photo-filename').textContent=photo.name;$('#photo-original').href=photo.original;}
function switchPhoto(direction){photoIndex=(photoIndex+direction+photoSelection.length)%photoSelection.length;showPhoto();}
$('#photo-prev').addEventListener('click',()=>switchPhoto(-1));$('#photo-next').addEventListener('click',()=>switchPhoto(1));
$('#close-photo').addEventListener('click',()=>$('#photo-dialog').close());
$('#photo-dialog').addEventListener('close',()=>{$('#lightbox-photo').removeAttribute('src');$('#photo-dialog').classList.remove('expanded');updateFullscreenLabels();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});
$('#photo-fullscreen').addEventListener('click',()=>fullscreen($('#photo-dialog')));
document.addEventListener('keydown',event=>{if($('#photo-dialog').open){if(event.key==='ArrowLeft')switchPhoto(-1);if(event.key==='ArrowRight')switchPhoto(1);}else if($('#pdf-dialog').open&&!['INPUT','SELECT'].includes(document.activeElement.tagName)){if(event.key==='ArrowLeft')$('#pdf-prev').click();if(event.key==='ArrowRight')$('#pdf-next').click();}});
initialize();
