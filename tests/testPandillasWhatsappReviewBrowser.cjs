const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),puppeteer=require('puppeteer-core');
const root=path.resolve(__dirname,'..');
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
test('inline review stays on Pandillas, preserves both drafts, and requires explicit incorporation',{timeout:120000},async()=>{
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.setRequestInterception(true);page.on('request',request=>request.url().startsWith('https://offline.test/api/pandillas/whatsapp-review/media?')?request.respond({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII=','base64')}):request.abort());await page.setContent('<base href="https://offline.test/"><div id="root"></div>');
  const modules=Object.fromEntries([['react','react','react.development.js'],['react-dom','react-dom','react-dom.development.js'],['react-dom/client','react-dom','react-dom-client.development.js'],['scheduler','scheduler','scheduler.development.js']].map(([id,pkg,file])=>[id,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+'/package.json')),'cjs',file),'utf8')]));
  await page.evaluate(({modules,contract,panel,entry,navigation,evidence,photos,selection,gallery})=>{
   window.process={env:{NODE_ENV:'test'}};const cache={};
   function load(name){if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;if(name==='next/link'){module.exports=props=>load('react').createElement('a',props,props.children);return module.exports;}
    if(name==='@/modules/pandillas/organizationLayoutIsolatedUiContext'){module.exports={useOrganizationIsolatedMount:()=>null};return module.exports;}
    if(name==='@/modules/pandillas/components/PandillasOrganizationMount'){module.exports={PandillasOrganizationMount:()=>{const React=load('react'),[draft,setDraft]=React.useState('');React.useEffect(()=>{window.captureMounts=(window.captureMounts??0)+1;},[]);return React.createElement('div',null,React.createElement('input',{id:'capture-draft',value:draft,onChange:event=>setDraft(event.target.value),'aria-label':'Captura sin guardar'}),React.createElement(load('evidence').PandillasWhatsappEvidencePanel,{gangId:'gang-a'}));}};return module.exports;}
    if(name==='../whatsappReviewPhotos'){new Function('require','module','exports',photos)(load,module,module.exports);return module.exports;}
    if(name==='./WaMemberPhotoSelection'){new Function('require','module','exports',selection)(load,module,module.exports);return module.exports;}
    if(name==='../memberGallery'||name==='./memberGallery'){new Function('require','module','exports',gallery)(load,module,module.exports);return module.exports;}
    if(name==='@/utils/forensicFileIntegrity'){module.exports={computeSha256FromBytes:async()=>{throw Error('UNUSED_HASH');}};return module.exports;}
    if(name==='./MemberImageGallery'){module.exports={MemberImageGallery:props=>load('react').createElement('div',{'data-gallery-member':props.member.galleryIdentityKey},'Galería compartida del integrante')};return module.exports;}
    if(name==='../whatsappReviewNavigation')return load('@/modules/pandillas/whatsappReviewNavigation');
    if(name==='./PandillasWhatsappReviewPanel')return load('@/modules/pandillas/components/PandillasWhatsappReviewPanel');
    const code=name==='../whatsappReview'?contract:name==='@/modules/pandillas/whatsappReviewNavigation'?navigation:name==='evidence'?evidence:name==='@/modules/pandillas/components/PandillasWhatsappReviewPanel'?panel:modules[name];if(!code)throw Error('UNEXPECTED_IMPORT:'+name);new Function('require','module','exports',code)(load,module,module.exports);return module.exports;}
   window.fixture={id:'a'.repeat(64),kind:'EVENTO',version:1,status:'PENDING',subject:'Riña sintética',summary:'La fuente reporta una riña; no se confirma pandilla.',limitations:'Reporte sin corroboración.',gangNames:[],createdAt:'2026-12-16T11:00:00Z',updatedAt:'2026-12-16T11:00:00Z',runId:'synthetic',model:'offline',fingerprint:'b'.repeat(64),fields:[{id:'title',path:'titulo',value:'Riña',quote:'Riña',sourceMessageId:'m'},{id:'place',path:'lugar',value:'Calle Uno',quote:'Calle Uno',sourceMessageId:'m'}],sources:[{id:'m',groupId:'g',groupName:'Grupo de prueba',groupRef:'123@g.us',providerMessageId:'p',eventKind:'MESSAGE',sourceSentAt:'2026-12-16T10:00:01Z',receivedAt:'2026-12-16T10:00:05.123Z',ingestedAt:'2026-12-16T10:00:07.456Z',rawSha256:'c'.repeat(64),text:'Riña en Calle Uno.',media:[{assetId:'image',mimeType:'image/png',state:'READY',receivedAt:'2026-12-16T10:00:08.987Z',sourceSentAt:'2026-12-16T10:00:06Z'}]}]};
   window.photoUploads=[];const originalInterval=window.setInterval.bind(window);window.setInterval=(callback,ms)=>{if(ms===15000)window.reviewTick=callback;return originalInterval(callback,ms);};window.calls=[];window.reads=[];window.previewCount=0;window.failApply=true;
   window.fetch=async(raw,options={})=>{
    const url=new URL(raw,'https://offline.test');
    if(url.pathname.endsWith('/media'))return new Response(Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}});
    if(url.pathname==='/api/pandillas/gang-gallery'&&options.method==='POST'){const meta=JSON.parse(decodeURIComponent(options.headers['x-gang-image']));window.photoUploads.push({...meta,fileIsBinary:options.body instanceof File});if(window.failGalleryKind===meta.kind){window.failGalleryKind=null;return new Response(JSON.stringify({error:'GALLERY_UPLOAD_UNCONFIRMED'}),{status:409});}return new Response(JSON.stringify({image:{id:'e'.repeat(64),kind:meta.kind}}),{status:200});}
    const body=options.body?JSON.parse(options.body):null;let data,status=200;if(!body)window.reads.push({query:Object.fromEntries(url.searchParams),credentials:options.credentials});
    if(body){window.calls.push(body);
     if(body.action==='PREVIEW'){window.previewCount++;data={planId:'plan-'+window.previewCount,findingId:window.fixture.id,findingVersion:window.fixture.version,kind:'EVENTO',gangName:'Evento sin pandilla confirmada',targetGangId:'',differences:body.choice.fieldIds.map(id=>({fieldId:id,label:id,before:null,after:window.fixture.fields.find(f=>f.id===id).value})),mediaAssetIds:body.choice.mediaAssetIds,sharedMemberships:[],expiresAt:'2026-12-16T11:30:00Z',warnings:['Confirmar la fuente.']};}
     if(body.action==='APPLY'){if(window.failApply){window.failApply=false;window.fixture.version++;status=409;data={error:'WA_REVIEW_CONFLICT'};}else{window.fixture.status='INCORPORATED';window.fixture.incorporation={gangId:'gang-a',planId:body.planId,actorId:'synthetic-analyst',at:'2026-12-16T11:15:00Z',fields:['title'],mediaAssetIds:['image']};data={status:'INCORPORATED'};}}
     if(body.action==='DECIDE'){window.fixture.status=body.status;data={status:body.status};}
     if(body.action==='RUN'){status=202;data={runId:'synthetic-run',coalesced:false};}
    }else if(url.searchParams.get('memberPhotos'))data={findingId:window.fixture.id,gangId:'gang-a',memberKey:'c'.repeat(64),memberName:window.fixture.subject};
    else if(url.searchParams.get('relatedPhotos'))data={contextId:'d'.repeat(64),notice:'Contexto sintético; comprobar relación.',candidates:[0,1,2].map((i)=>({assetId:'33333333-3333-4333-8333-'+String(i+1).padStart(12,'0'),sourceMessageId:'44444444-4444-4444-8444-'+String(i+1).padStart(12,'0'),groupId:window.fixture.sources[0].groupId,groupName:'Grupo de prueba',mimeType:'image/png',state:'READY',sourceSentAt:window.fixture.sources[0].sourceSentAt,receivedAt:window.fixture.sources[0].receivedAt,messageText:'Contexto de imagen '+i,relation:['SAME','BEFORE','AFTER'][i]}))};
    else if(url.searchParams.get('context'))data={gangs:[{id:'gang-a',name:'Pandilla de prueba'}],members:[],matches:[],custodies:[],events:[],sourceChanged:false};
    else if(url.searchParams.get('findingId'))data=structuredClone(window.fixture);
    else data={progress:{total:1,reviewed:window.fixture.status==='PENDING'?0:1,pending:window.fixture.status==='PENDING'?1:0,deferred:window.fixture.status==='DEFERRED'?1:0,discarded:window.fixture.status==='DISCARDED'?1:0,incorporated:window.fixture.status==='INCORPORATED'?1:0,scope:'ALL_FINDINGS'},items:window.fixture.status===(url.searchParams.get('status')??'PENDING')?[structuredClone(window.fixture)]:[],next:null,runs:[],lastSuccessAt:null};
    if(!body&&!url.searchParams.get('findingId')&&window.delayNextList){window.delayNextList=false;await new Promise(resolve=>window.releaseStale=resolve);}
    return {ok:status>=200&&status<300,status,json:async()=>data};
   };
   let nextId=0;window.crypto.randomUUID=()=> '11111111-1111-4111-8111-'+String(++nextId).padStart(12,'0');
   window.press=text=>{const button=Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text);if(!button)throw Error('BUTTON_NOT_FOUND:'+text);button.click();};
   window.check=text=>{const label=Array.from(document.querySelectorAll('label')).find(l=>l.textContent.includes(text));if(!label)throw Error('LABEL_NOT_FOUND:'+text);label.querySelector('input[type=checkbox]').click();};
   const module={exports:{}};new Function('require','module','exports',entry)(load,module,module.exports);load('react-dom/client').createRoot(document.getElementById('root')).render(load('react').createElement(module.exports.default));
  },{modules,contract:compile('src/modules/pandillas/whatsappReview.ts'),panel:compile('src/modules/pandillas/components/PandillasWhatsappReviewPanel.tsx'),entry:compile('src/app/pandillas/page.tsx'),navigation:compile('src/modules/pandillas/whatsappReviewNavigation.tsx'),evidence:compile('src/modules/pandillas/components/PandillasWhatsappEvidencePanel.tsx'),photos:compile('src/modules/pandillas/whatsappReviewPhotos.ts'),selection:compile('src/modules/pandillas/components/WaMemberPhotoSelection.tsx'),gallery:compile('src/modules/pandillas/memberGallery.ts')});
  const originalUrl=page.url();await page.waitForSelector('#capture-draft');await page.type('#capture-draft','Dato sin guardar');
  await page.evaluate(()=>window.press('Hallazgos de WhatsApp · Pandillas'));
  await page.waitForFunction(()=>document.body.textContent.includes('Riña sintética'));
  await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Riña sintética')).click());
  await page.waitForFunction(()=>document.body.textContent.includes('Seleccionar datos propuestos'));
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.action==='APPLY').length),0);
  assert((await page.$eval('body',n=>n.textContent)).includes('04:00:08'));
  await page.evaluate(()=>{window.check('Título del hecho');window.check('Incorporar como evidencia documental');window.press('Preparar comparación');});
  await page.waitForFunction(()=>document.body.textContent.includes('Destino: Evento sin pandilla confirmada'));
  await page.evaluate(()=>window.press('← Volver a la captura de Pandillas'));
  assert.equal(await page.$eval('#pandillas-whatsapp-review',node=>node.hidden),true);
  assert.equal(await page.$eval('#capture-draft',node=>node.value),'Dato sin guardar');
  await page.evaluate(()=>window.press('Hallazgos de WhatsApp · Pandillas'));
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('label')).find(label=>label.textContent.includes('Título del hecho')).querySelector('input').checked),true);
  assert.equal(await page.evaluate(()=>window.captureMounts),1);assert.equal(page.url(),originalUrl);assert.equal((await browser.pages()).length,2);
  let request=await page.evaluate(()=>window.calls.find(c=>c.action==='PREVIEW'));assert.deepEqual(request.choice.fieldIds,['title']);assert.deepEqual(request.choice.mediaAssetIds,['image']);assert.equal(request.choice.target.mode,'EVENT_ONLY');
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Confirmar incorporación').disabled),true);
  await page.evaluate(()=>window.check('Lugar mencionado'));await page.waitForFunction(()=>!document.body.textContent.includes('Destino: Evento sin pandilla confirmada'));
  await page.evaluate(()=>{window.check('Lugar mencionado');window.press('Preparar comparación');});await page.waitForFunction(()=>document.body.textContent.includes('Destino: Evento sin pandilla confirmada'));
  await page.evaluate(()=>{window.check('Revisé la fuente');window.press('Confirmar incorporación');});await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes('Se conservan tus selecciones'));
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('label')).find(l=>l.textContent.includes('Título del hecho')).querySelector('input').checked),true);
  await page.evaluate(()=>window.press('Actualizar propuesta conservando selección'));await page.waitForFunction(()=>!document.querySelector('[role="alert"]')&&document.body.textContent.includes('Seleccionar datos propuestos'));
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('label')).find(l=>l.textContent.includes('Título del hecho')).querySelector('input').checked),true);
  await page.evaluate(()=>window.press('Preparar comparación'));await page.waitForFunction(()=>document.body.textContent.includes('Destino: Evento sin pandilla confirmada'));
  await page.evaluate(()=>{window.check('Revisé la fuente');window.press('Confirmar incorporación');});await page.waitForFunction(()=>document.body.textContent.includes('Información incorporada y decisión guardada'));
  const calls=await page.evaluate(()=>window.calls);assert.equal(calls.filter(c=>c.action==='APPLY').length,2);assert.equal(calls.filter(c=>c.action==='PREVIEW').at(-1).expectedVersion,2);assert.deepEqual(errors,[]);
  await page.evaluate(()=>window.press('← Volver a la captura de Pandillas'));
  await page.evaluate(()=>window.press('Evidencia incorporada desde WhatsApp'));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent==='Consultar fuente y decisión del analista'));
  await page.evaluate(()=>window.press('Consultar fuente y decisión del analista'));
  await page.waitForFunction(()=>!document.querySelector('#pandillas-whatsapp-review').hidden&&document.querySelector('#pandillas-whatsapp-review details summary')?.textContent.includes('Fuente: Grupo de prueba'));
  assert.equal(await page.$eval('#capture-draft',node=>node.value),'Dato sin guardar');
  await page.$eval('#pandillas-whatsapp-review img',image=>image.scrollIntoView());await page.waitForFunction(()=>Array.from(document.querySelectorAll('#pandillas-whatsapp-review img')).some(image=>image.complete&&image.naturalWidth>0));
  await page.evaluate(()=>window.press('← Volver a la captura de Pandillas'));
  await page.evaluate(()=>window.press('Ver el historial completo de esta pandilla'));
  await page.waitForFunction(()=>!document.querySelector('#pandillas-whatsapp-review').hidden&&document.querySelector('#pandillas-whatsapp-review').textContent.includes('Evidencia de la pandilla seleccionada')&&!document.querySelector('#pandillas-whatsapp-review details'));
  assert(await page.evaluate(()=>window.reads.some(read=>read.query.status==='INCORPORATED'&&read.query.gangId==='gang-a'&&read.credentials==='same-origin')));
  await page.evaluate(()=>window.press('← Volver a la captura de Pandillas'));
  assert.equal(await page.$eval('#capture-draft',node=>node.value),'Dato sin guardar');assert.equal(await page.evaluate(()=>window.captureMounts),1);assert.equal(page.url(),originalUrl);assert.equal((await browser.pages()).length,2);assert.deepEqual(errors,[]);

  // Member images come exclusively from WhatsApp; each requires a dossier label and explicit confirmation.
  await page.evaluate(()=>{window.fixture={...window.fixture,id:'b'.repeat(64),kind:'INTEGRANTE',status:'PENDING',subject:'Integrante de prueba',version:1,incorporation:undefined,fields:[{id:'name',path:'nombre',value:'Integrante de prueba',quote:'Integrante de prueba',sourceMessageId:'m'}]};window.failApply=false;window.failGalleryKind='MEMBER_RIGHT';window.press('Hallazgos de WhatsApp · Pandillas');});
  const setStatus=async value=>{await page.evaluate(value=>{const select=Array.from(document.querySelectorAll('#pandillas-whatsapp-review label')).find(l=>l.textContent.startsWith('Estado')).querySelector('select');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));},value);};
  await setStatus('PENDING');await page.waitForFunction(()=>Array.from(document.querySelectorAll('aside button')).some(b=>b.textContent.includes('Integrante de prueba')));
  await page.evaluate(()=>Array.from(document.querySelectorAll('aside button')).find(b=>b.textContent.includes('Integrante de prueba')).click());await page.waitForSelector('[aria-label="Imágenes de WhatsApp para el integrante"]');await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).filter(b=>b.textContent==='Seleccionar imagen y etiqueta').length===3);assert.equal(await page.$$eval('input[type=file]',nodes=>nodes.length),0);
  await page.evaluate(()=>{window.check('Nombre:');const label=Array.from(document.querySelectorAll('label')).find(l=>l.firstChild.textContent==='Pandilla');const select=label.querySelector('select');select.value='gang-a';select.dispatchEvent(new Event('change',{bubbles:true}));});
  for(const [index,kind]of ['MEMBER_FRONT','MEMBER_LEFT','MEMBER_RIGHT'].entries()){
   await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Seleccionar imagen y etiqueta').click());await page.waitForSelector('dialog[open]');
   assert.equal(await page.$eval('dialog button:last-child',button=>button.disabled),true);
   await page.select('dialog select',kind);await page.evaluate(()=>window.check('Confirmo que esta imagen corresponde'));
   await page.evaluate(()=>window.press('Confirmar imagen y etiqueta'));await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
   await page.waitForFunction(count=>document.body.textContent.includes(count+' imagen(es) seleccionada(s)'),{},index+1);
  }
  await page.evaluate(()=>window.press('Preparar comparación'));await page.waitForFunction(()=>document.body.textContent.includes('Destino:'));
  const memberRequest=await page.evaluate(()=>window.calls.filter(c=>c.action==='PREVIEW').at(-1));assert.equal(memberRequest.choice.memberPhotoCount,3);assert.deepEqual(memberRequest.choice.memberPhotos.map(photo=>photo.kind),['MEMBER_FRONT','MEMBER_LEFT','MEMBER_RIGHT']);assert.equal(new Set(memberRequest.choice.memberPhotos.map(photo=>photo.assetId)).size,3);assert.equal(memberRequest.choice.photoContextId,'d'.repeat(64));
  const applyCount=await page.evaluate(()=>window.calls.filter(c=>c.action==='APPLY').length);
  await page.evaluate(()=>{window.check('Revisé la fuente');window.press('Confirmar incorporación');});await page.waitForFunction(()=>document.body.textContent.includes('Reintentar fotografías pendientes')&&document.querySelector('[role="alert"]')?.textContent.includes('whatsapp-33333333'));
  assert.equal(await page.evaluate(()=>document.querySelector('[aria-label="Fotografías pendientes de guardar"]').textContent.includes('1 fotografía(s)')),true);
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('aside button')).some(b=>b.textContent.includes('Integrante de prueba'))),false);
  assert.equal(await page.$eval('progress',p=>p.value),1);
  await page.evaluate(()=>window.press('Reintentar fotografías pendientes'));await page.waitForFunction(()=>document.body.textContent.includes('Información, decisión y fotografías guardadas.'));
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.action==='APPLY').length),applyCount+1);
  const uploads=await page.evaluate(()=>window.photoUploads);assert.deepEqual(uploads.map(p=>p.kind),['MEMBER_FRONT','MEMBER_LEFT','MEMBER_RIGHT','MEMBER_RIGHT']);assert(uploads.every(p=>p.fileIsBinary&&p.memberKey==='c'.repeat(64)&&p.gangId==='gang-a'));
  await setStatus('INCORPORATED');await page.waitForFunction(()=>Array.from(document.querySelectorAll('aside button')).some(b=>b.textContent.includes('Integrante de prueba')));
  await page.evaluate(()=>Array.from(document.querySelectorAll('aside button')).find(b=>b.textContent.includes('Integrante de prueba')).click());await page.waitForSelector('[data-gallery-member]');
  // Delayed pre-decision refresh cannot resurrect a processed item.
  for(const [index,status,decision]of [[0,'DEFERRED','Dejar pendiente'],[1,'DISCARDED','Descartar con motivo']]){
   await page.evaluate(index=>{window.fixture={...window.fixture,id:String(index+3).repeat(64),kind:'EVENTO',status:'PENDING',subject:'Hallazgo decisión '+index,incorporation:undefined};},index);
   await setStatus('PENDING');await page.waitForFunction(index=>Array.from(document.querySelectorAll('aside button')).some(b=>b.textContent.includes('Hallazgo decisión '+index)),{},index);
   await page.evaluate(index=>Array.from(document.querySelectorAll('aside button')).find(b=>b.textContent.includes('Hallazgo decisión '+index)).click(),index);
   await page.waitForSelector('textarea[placeholder="Explica qué falta confirmar o por qué descartas el hallazgo"]');await page.type('textarea[placeholder="Explica qué falta confirmar o por qué descartas el hallazgo"]','Motivo de revisión de prueba.');
   await page.evaluate(()=>{window.delayNextList=true;window.reviewTick();});await page.waitForFunction(()=>typeof window.releaseStale==='function');
   await page.evaluate(decision=>window.press(decision),decision);await page.waitForFunction(()=>!document.querySelector('textarea[placeholder="Explica qué falta confirmar o por qué descartas el hallazgo"]'));
   await page.evaluate(()=>{window.releaseStale();delete window.releaseStale;});await new Promise(resolve=>setTimeout(resolve,100));
   assert.equal(await page.evaluate(index=>Array.from(document.querySelectorAll('aside button')).some(b=>b.textContent.includes('Hallazgo decisión '+index)),index),false);
   await setStatus(status);await page.waitForFunction(index=>Array.from(document.querySelectorAll('aside button')).some(b=>b.textContent.includes('Hallazgo decisión '+index)),{},index);
  }
  await page.evaluate(()=>window.press('← Volver a la captura de Pandillas'));assert.equal(await page.$eval('#capture-draft',n=>n.value),'Dato sin guardar');assert.equal(page.url(),originalUrl);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
