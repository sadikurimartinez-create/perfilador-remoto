const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
test('incidence summary refreshes saved data only, reports failures and discards responses from an old project',{timeout:90000},async()=>{
 const browser=await require('puppeteer-core').launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',userDataDir:fs.mkdtempSync(path.join(os.tmpdir(),'perfilador-incidence-summary-')),headless:true,args:['--no-sandbox','--disable-gpu']});
 try{const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);await page.setRequestInterception(true);page.on('request',r=>r.abort());
  const modules=Object.fromEntries([['react','react','react.development.js'],['react-dom','react-dom','react-dom.development.js'],['react-dom/client','react-dom','react-dom-client.development.js'],['scheduler','scheduler','scheduler.development.js']].map(([id,pkg,file])=>[id,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+'/package.json')),'cjs',file),'utf8')]));
  await page.evaluate(({modules,code})=>{
   window.process={env:{NODE_ENV:'test'}};const cache={};const load=id=>{if(cache[id])return cache[id].exports;const m={exports:{}};cache[id]=m;new Function('require','module','exports',modules[id])(load,m,m.exports);return m.exports;};const React=window.React=load('react'),DOM=load('react-dom/client');
   window.requests=[];window.mode='MISSING';window.defer=false;
   window.fetch=async(url,options)=>{window.requests.push({url,method:options.method??'GET',credentials:options.credentials});const projectId=new URL(url,'https://fixture.test').searchParams.get('projectId');const value={projectId,status:window.mode,result:window.mode==='CURRENT'?{projectId,queriedAt:'2026-02-03T15:00:00Z',channels:[{channel:'INCIDENCE',total:0,datasets:[{id:'source',name:'Acervo sintético',sourceOrganization:'Origen real de la fuente',version:'1',start:'2025-01-01',end:'2026-03-01'}]}]}:null};if(window.defer)return new Promise(resolve=>{window.releaseOld=()=>resolve({ok:true,json:async()=>value});});return {ok:window.mode!=='ERROR',json:async()=>value};};
   const m={exports:{}};new Function('require','module','exports',code)(id=>({'react':React,'@/utils/sharedIncidenceReportSnapshot':{validSharedIncidenceReportResult:value=>!!value?.projectId&&Array.isArray(value.channels)},'./SelectedIncidenceTemporalSummary':{SelectedIncidenceTemporalSummary:()=>null},'./FieldValidation':{focusValidationTarget:()=>{}}})[id],m,m.exports);
   function Fixture(){const [project,setProject]=React.useState('fixture');window.setProject=setProject;return React.createElement(m.exports.IncidencePlanningSummary,{projectId:project,scopeKey:project+':synthetic',geographyRevision:'unchanged'});}
   DOM.createRoot(document.body.appendChild(document.createElement('main'))).render(React.createElement(Fixture));
  },{modules,code:compile('src/components/IncidencePlanningSummary.tsx')});
  await page.waitForFunction(()=>document.body.textContent.includes('No hay un barrido'));
  await page.evaluate(()=>{window.mode='CURRENT';window.dispatchEvent(new CustomEvent('perfilador:ordered-source-ready',{detail:{projectId:'fixture',stage:'incidence'}}));});
  await page.waitForFunction(()=>document.body.textContent.includes('Origen real de la fuente'));
  assert(await page.evaluate(()=>document.body.textContent.includes('0 registros de fuente')));
  await page.evaluate(()=>{window.mode='ERROR';window.dispatchEvent(new CustomEvent('perfilador:ordered-source-ready',{detail:{projectId:'fixture',stage:'incidence'}}));});
  await page.waitForFunction(()=>document.body.textContent.includes('No se pudo comprobar incidencia'));
  await page.evaluate(()=>{window.mode='CURRENT';window.defer=true;window.dispatchEvent(new CustomEvent('perfilador:ordered-source-ready',{detail:{projectId:'fixture',stage:'incidence'}}));});
  await page.waitForFunction(()=>!!window.releaseOld);
  await page.evaluate(()=>{window.mode='MISSING';window.defer=false;window.setProject('new-project');});
  await page.waitForFunction(()=>document.body.textContent.includes('No hay un barrido'));
  await page.evaluate(()=>window.releaseOld());
  assert.equal(await page.evaluate(()=>document.body.textContent.includes('Origen real de la fuente')),false);
  assert(await page.evaluate(()=>window.requests.every(r=>r.method==='GET'&&r.credentials==='same-origin'&&r.url.includes('/report-snapshot?'))));assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
