const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
test('classification preparation errors retain diagnostics, disable confirmation and return to the existing capture',{timeout:90000},async()=>{
 const browser=await require('puppeteer-core').launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',userDataDir:fs.mkdtempSync(path.join(os.tmpdir(),'perfilador-classification-')),headless:true,args:['--no-sandbox','--disable-gpu']});
 try{const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);page.on('request',r=>r.isNavigationRequest()?r.respond({status:200,contentType:'text/html',body:'<main id="perfilador-step-album"><input id="draft" value="Captura sin guardar"></main>'}):r.abort());await page.goto('https://fixture.test/project/fixture');
  await page.evaluate(codes=>{const load=(code,deps={})=>{const m={exports:{}};new Function('require','module','exports',code)(id=>{if(!(id in deps))throw Error('UNEXPECTED_IMPORT:'+id);return deps[id];},m,m.exports);return m.exports;};const governance=load(codes.governance),review=load(codes.review,{'./documentGovernance':governance});
   const client=load(codes.client,{'./documentGovernance':governance,'./documentClassificationReview':review,'@/components/FieldValidation':{focusValidationTarget:id=>document.getElementById(id)?.querySelector('input')?.focus()}});
   localStorage.setItem('perfilador.currentUser',JSON.stringify({id:'analyst'}));window.requests=[];window.fetch=async(_url,options)=>{window.requests.push(JSON.parse(options.body));return {ok:false,json:async()=>({error:'Una referencia visual requiere revisión. No se inició la solicitud de IA.',code:'P5_BLOCKED',phase:'PREPARATION',targetId:'perfilador-step-album',correlationId:'11111111-1111-4111-8111-111111111111'})};};
   window.start=()=>{window.outcome=null;client.chooseAiDocumentClassification('fixture','Per').then(()=>{window.outcome={incorrectAcceptance:true};},e=>{window.outcome={message:e.message,code:e.code,targetId:e.targetId};});};window.start();
  },{governance:compile('src/utils/documentGovernance.ts'),review:compile('src/utils/documentClassificationReview.ts'),client:compile('src/utils/documentClassificationClient.ts')});
  await page.waitForFunction(()=>[...document.querySelectorAll('dialog button')].some(b=>b.textContent==='Reintentar preparación del informe'&&!b.hidden));
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('dialog button')].find(b=>b.textContent==='Validar clasificación y continuar').disabled),true);
  await page.evaluate(()=>[...document.querySelectorAll('dialog button')].find(b=>b.textContent==='Reintentar preparación del informe').click());
  await page.waitForFunction(()=>window.requests.length===2&&[...document.querySelectorAll('dialog button')].some(b=>b.textContent==='Revisar apartado señalado'&&!b.hidden));
  await page.evaluate(()=>[...document.querySelectorAll('dialog button')].find(b=>b.textContent==='Revisar apartado señalado').click());
  await page.waitForFunction(()=>!document.querySelector('dialog')&&window.outcome);
  assert.deepEqual(await page.evaluate(()=>window.outcome),{message:'Una referencia visual requiere revisión. No se inició la solicitud de IA.',code:'P5_BLOCKED',targetId:'perfilador-step-album'});
  assert.equal(await page.$eval('#draft',el=>el.value),'Captura sin guardar');assert.equal(await page.evaluate(()=>document.activeElement.id),'draft');
  assert(await page.evaluate(()=>window.requests.every(r=>r.action==='PROPOSE')));assert.equal(await page.evaluate(()=>window.requests[1].retry),true);
  await page.evaluate(()=>{window.start();history.pushState({},'','/project/another');});await page.waitForFunction(()=>!document.querySelector('dialog')&&window.outcome?.message.includes('Cambió la sesión'));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
