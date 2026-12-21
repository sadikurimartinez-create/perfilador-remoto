const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
test('final report actions follow all photography modules, retain callbacks and preserve drafts',{timeout:180000},async()=>{
 const puppeteer=require('puppeteer-core');
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',userDataDir:fs.mkdtempSync(path.join(os.tmpdir(),'perfilador-report-buttons-')),headless:true,args:['--no-sandbox','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);page.on('request',request=>request.abort());
  const modules=Object.fromEntries([['react','react','react.development.js'],['react-dom','react-dom','react-dom.development.js'],['react-dom/client','react-dom','react-dom-client.development.js'],['scheduler','scheduler','scheduler.development.js']].map(([id,pkg,file])=>[id,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+'/package.json')),'cjs',file),'utf8')]));
  await page.evaluate(({modules,codes})=>{
   window.process={env:{NODE_ENV:'test'}};const cache={};
   const requireModule=id=>{if(cache[id])return cache[id].exports;const module={exports:{}};cache[id]=module;new Function('require','module','exports',modules[id])(requireModule,module,module.exports);return module.exports;};
   const React=window.React=requireModule('react'),ReactDOM=requireModule('react-dom/client');
   const load=(code,dependencies={})=>{const module={exports:{}};new Function('require','module','exports',code)(id=>id==='react'?React:id==='react-dom'?requireModule(id):dependencies[id]??(()=>{throw Error('UNEXPECTED_IMPORT:'+id);})(),module,module.exports);return module.exports;};
   const flow=load(codes.workflow,{'@/utils/perfiladorWorkflow':load(codes.steps),'./FieldValidation':load(codes.validation),'@/utils/processClock':load(codes.clock)}),downloads=load(codes.downloads),collapsible=load(codes.collapsible,{'./PerfiladorWorkflow':flow,'@/utils/perfiladorWorkflow':load(codes.steps)});
   window.formats=[];
   function Fixture(){const [draft,setDraft]=React.useState(''),[busy,setBusy]=React.useState(false);window.setBusy=setBusy;
    return React.createElement(flow.PerfiladorWorkflow,{projectId:'synthetic'},
     React.createElement(flow.PerfiladorFlowNavigation),React.createElement(flow.PerfiladorFlowHosts),
     React.createElement(collapsible.CollapsibleWorkspaceModule,{title:'Título de fotografía distinto',step:'capture'},React.createElement('input',{id:'synthetic-photo-caption',defaultValue:'Foto sin guardar'})),
     React.createElement(flow.PerfiladorReportActionsHost),
     React.createElement(flow.PerfiladorFlowSection,{step:'objective'},React.createElement('input',{id:'synthetic-draft',value:draft,onChange:event=>setDraft(event.target.value)})),
     React.createElement(flow.PerfiladorFlowSection,{step:'report'},React.createElement(flow.PerfiladorReportActions,null,React.createElement(downloads.InstitutionalReportDownloads,{busy,format:'PDF',onGenerate:format=>window.formats.push(format)}))));
   }
   ReactDOM.createRoot(document.body.appendChild(document.createElement('main'))).render(React.createElement(Fixture));
  },{modules,codes:{collapsible:compile('src/components/CollapsibleWorkspaceModule.tsx'),workflow:compile('src/components/PerfiladorWorkflow.tsx'),steps:compile('src/utils/perfiladorWorkflow.ts'),validation:compile('src/components/FieldValidation.tsx'),clock:compile('src/utils/processClock.ts'),downloads:compile('src/components/InstitutionalReportDownloads.tsx')}});
  await page.waitForSelector('#institutional-report-downloads button',{visible:true}).catch(error=>{throw Error(error.message+' '+errors.join('; '));});
  assert.equal(await page.$$eval('#institutional-report-downloads',nodes=>nodes.length),1);
  assert.equal(await page.$eval('#institutional-report-downloads',node=>!!node.closest('[data-perfilador-final-report]')&&!node.closest('[hidden]')),true);
  assert.deepEqual(await page.$$eval('#institutional-report-downloads button',nodes=>nodes.map(node=>node.textContent)),['Generar PDF','Generar Word']);
  assert.equal(await page.$eval('#perfilador-step-report h2 button',node=>node.getAttribute('aria-expanded')),'true');
  assert.equal(await page.$eval('#synthetic-photo-caption',node=>!!node.closest('#perfilador-step-capture')),true);
  assert.equal(await page.$eval('[data-perfilador-final-report]',node=>node===document.querySelector('main').lastElementChild),true);
  await page.type('#synthetic-draft','Captura todavía sin guardar');
  await page.click('#perfilador-step-report h2 button');
  assert.equal(await page.$eval('#perfilador-content-report',node=>node.hidden),true);
  await page.waitForSelector('#institutional-report-downloads button',{visible:true});
  await page.click('#institutional-report-downloads button:first-child');await page.click('#institutional-report-downloads button:last-child');
  assert.deepEqual(await page.evaluate(()=>window.formats),['PDF','WORD']);
  await page.evaluate(()=>window.setBusy(true));
  await page.waitForFunction(()=>[...document.querySelectorAll('#institutional-report-downloads button')].every(button=>button.disabled));
  await page.click('#institutional-report-downloads button:first-child');
  assert.deepEqual(await page.evaluate(()=>window.formats),['PDF','WORD']);
  await page.click('#perfilador-step-objective h2 button');await page.click('#perfilador-step-objective h2 button');
  assert.equal(await page.$eval('#synthetic-draft',node=>node.value),'Captura todavía sin guardar');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
