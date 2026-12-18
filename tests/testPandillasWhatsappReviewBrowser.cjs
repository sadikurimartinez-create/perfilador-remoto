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
  await page.evaluate(({modules,contract,panel,entry,navigation,evidence})=>{
   window.process={env:{NODE_ENV:'test'}};const cache={};
   function load(name){if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;if(name==='next/link'){module.exports=props=>load('react').createElement('a',props,props.children);return module.exports;}
    if(name==='@/modules/pandillas/organizationLayoutIsolatedUiContext'){module.exports={useOrganizationIsolatedMount:()=>null};return module.exports;}
    if(name==='@/modules/pandillas/components/PandillasOrganizationMount'){module.exports={PandillasOrganizationMount:()=>{const React=load('react'),[draft,setDraft]=React.useState('');React.useEffect(()=>{window.captureMounts=(window.captureMounts??0)+1;},[]);return React.createElement('div',null,React.createElement('input',{id:'capture-draft',value:draft,onChange:event=>setDraft(event.target.value),'aria-label':'Captura sin guardar'}),React.createElement(load('evidence').PandillasWhatsappEvidencePanel,{gangId:'gang-a'}));}};return module.exports;}
    if(name==='../whatsappReviewNavigation')return load('@/modules/pandillas/whatsappReviewNavigation');
    if(name==='./PandillasWhatsappReviewPanel')return load('@/modules/pandillas/components/PandillasWhatsappReviewPanel');
    const code=name==='../whatsappReview'?contract:name==='@/modules/pandillas/whatsappReviewNavigation'?navigation:name==='evidence'?evidence:name==='@/modules/pandillas/components/PandillasWhatsappReviewPanel'?panel:modules[name];if(!code)throw Error('UNEXPECTED_IMPORT:'+name);new Function('require','module','exports',code)(load,module,module.exports);return module.exports;}
   window.fixture={id:'a'.repeat(64),kind:'EVENTO',version:1,status:'PENDING',subject:'Riña sintética',summary:'La fuente reporta una riña; no se confirma pandilla.',limitations:'Reporte sin corroboración.',gangNames:[],createdAt:'2026-12-16T11:00:00Z',updatedAt:'2026-12-16T11:00:00Z',runId:'synthetic',model:'offline',fingerprint:'b'.repeat(64),fields:[{id:'title',path:'titulo',value:'Riña',quote:'Riña',sourceMessageId:'m'},{id:'place',path:'lugar',value:'Calle Uno',quote:'Calle Uno',sourceMessageId:'m'}],sources:[{id:'m',groupId:'g',groupName:'Grupo de prueba',groupRef:'123@g.us',providerMessageId:'p',eventKind:'MESSAGE',sourceSentAt:'2026-12-16T10:00:01Z',receivedAt:'2026-12-16T10:00:05.123Z',ingestedAt:'2026-12-16T10:00:07.456Z',rawSha256:'c'.repeat(64),text:'Riña en Calle Uno.',media:[{assetId:'image',mimeType:'image/png',state:'READY',receivedAt:'2026-12-16T10:00:08.987Z',sourceSentAt:'2026-12-16T10:00:06Z'}]}]};
   window.calls=[];window.reads=[];window.previewCount=0;window.failApply=true;
   window.fetch=async(raw,options={})=>{
    const url=new URL(raw,'https://offline.test'),body=options.body?JSON.parse(options.body):null;let data,status=200;if(!body)window.reads.push({query:Object.fromEntries(url.searchParams),credentials:options.credentials});
    if(body){window.calls.push(body);
     if(body.action==='PREVIEW'){window.previewCount++;data={planId:'plan-'+window.previewCount,findingId:window.fixture.id,findingVersion:window.fixture.version,kind:'EVENTO',gangName:'Evento sin pandilla confirmada',targetGangId:'',differences:body.choice.fieldIds.map(id=>({fieldId:id,label:id,before:null,after:window.fixture.fields.find(f=>f.id===id).value})),mediaAssetIds:body.choice.mediaAssetIds,sharedMemberships:[],expiresAt:'2026-12-16T11:30:00Z',warnings:['Confirmar la fuente.']};}
     if(body.action==='APPLY'){if(window.failApply){window.failApply=false;window.fixture.version++;status=409;data={error:'WA_REVIEW_CONFLICT'};}else{window.fixture.status='INCORPORATED';window.fixture.incorporation={gangId:'gang-a',planId:body.planId,actorId:'synthetic-analyst',at:'2026-12-16T11:15:00Z',fields:['title'],mediaAssetIds:['image']};data={status:'INCORPORATED'};}}
     if(body.action==='DECIDE'){window.fixture.status=body.status;data={status:body.status};}
     if(body.action==='RUN'){status=202;data={runId:'synthetic-run',coalesced:false};}
    }else if(url.searchParams.get('context'))data={gangs:[{id:'gang-a',name:'Pandilla de prueba'}],members:[],matches:[],custodies:[],events:[],sourceChanged:false};
    else if(url.searchParams.get('findingId'))data=structuredClone(window.fixture);
    else data={items:window.fixture.status===(url.searchParams.get('status')??'PENDING')?[structuredClone(window.fixture)]:[],next:null,runs:[],lastSuccessAt:null};
    return {ok:status>=200&&status<300,status,json:async()=>data};
   };
   let nextId=0;window.crypto.randomUUID=()=> '11111111-1111-4111-8111-'+String(++nextId).padStart(12,'0');
   window.press=text=>{const button=Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text);if(!button)throw Error('BUTTON_NOT_FOUND:'+text);button.click();};
   window.check=text=>{const label=Array.from(document.querySelectorAll('label')).find(l=>l.textContent.includes(text));if(!label)throw Error('LABEL_NOT_FOUND:'+text);label.querySelector('input[type=checkbox]').click();};
   const module={exports:{}};new Function('require','module','exports',entry)(load,module,module.exports);load('react-dom/client').createRoot(document.getElementById('root')).render(load('react').createElement(module.exports.default));
  },{modules,contract:compile('src/modules/pandillas/whatsappReview.ts'),panel:compile('src/modules/pandillas/components/PandillasWhatsappReviewPanel.tsx'),entry:compile('src/app/pandillas/page.tsx'),navigation:compile('src/modules/pandillas/whatsappReviewNavigation.tsx'),evidence:compile('src/modules/pandillas/components/PandillasWhatsappEvidencePanel.tsx')});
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
 }finally{await browser.close();}
});
