const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),os=require('os'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(process.cwd(),file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;

test('real React form repeats Yes/No, requires selection and role, excludes linked gangs and captures edits',{timeout:60000},async()=>{
 const puppeteer=require('puppeteer-core'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'pandillas-shared-form-'));
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',userDataDir:profile,headless:true,args:['--no-sandbox','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);page.on('request',request=>request.abort());
  const modules=Object.fromEntries([['react','react','react.development.js'],['react-dom','react-dom','react-dom.development.js'],['react-dom/client','react-dom','react-dom-client.development.js'],['scheduler','scheduler','scheduler.development.js']].map(([id,pkg,file])=>[id,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+'/package.json')),'cjs',file),'utf8')]));
  await page.evaluate(modules=>{window.process={env:{NODE_ENV:'test'}};const cache={};const load=name=>{if(cache[name])return cache[name].exports;if(!modules[name])throw Error('UNEXPECTED_IMPORT:'+name);const module={exports:{}};cache[name]=module;new Function('require','module','exports',modules[name])(load,module,module.exports);return module.exports;};window.React=load('react');window.ReactDOM=load('react-dom/client');},modules);
  await page.evaluate(({editor,model})=>{
   const modelModule={exports:{}};new Function('require','module','exports',model)(()=>{throw Error('UNEXPECTED_IMPORT');},modelModule,modelModule.exports);
   const module={exports:{}};new Function('require','module','exports',editor)(name=>name==='react'?window.React:modelModule.exports,module,module.exports);
   window.draft={};window.pending=false;window.disabled=false;
   const gangs=[{id:'a',projectId:'p',nombre:'Synthetic A',updatedAt:1},{id:'b',projectId:'q',nombre:'Synthetic B',updatedAt:2},{id:'c',projectId:'r',nombre:'Synthetic C',updatedAt:3}];
   const root=window.ReactDOM.createRoot(document.body.appendChild(Object.assign(document.createElement('main'),{className:'pandillas-workspace'})));
   function Parent(){const [pending,setPending]=window.React.useState(false);const notify=window.React.useCallback(value=>{window.pending=value;setPending(value);},[]);return window.React.createElement(module.exports.MemberGangLinksEditor,{member:window.draft,gangId:'a',gangs,disabled:window.disabled,onChange:rows=>{window.draft={...window.draft,requestedGangMemberships:rows};window.render();},onPendingChange:notify});}window.render=()=>root.render(window.React.createElement(Parent));window.render();
  },{editor:compile('src/modules/pandillas/components/MemberGangLinksEditor.tsx'),model:compile('src/modules/pandillas/sharedMemberModel.ts')});
  await page.addStyleTag({content:fs.readFileSync('src/modules/pandillas/pandillas-visual.css','utf8')});
  await page.waitForSelector('button[aria-pressed]');
  assert.equal(await page.$eval('button[aria-pressed]',b=>b.matches(':disabled')),false);
  await page.click('button[aria-pressed]:first-child');assert.equal(await page.$('select'),null);
  await page.click('button[aria-pressed]:last-child');
  await page.waitForSelector('select');assert.equal(await page.evaluate(()=>window.pending),true);
  assert.equal(await page.$$eval('button',buttons=>buttons.find(b=>b.textContent==='Agregar vínculo').disabled),true);
  assert.deepEqual(await page.$$eval('select option',options=>options.map(option=>option.value)),['','b','c']);
  await page.select('select','b');await page.type('input[aria-label="Rol en la otra pandilla"]','Enlace B');
  await page.click('button:not([aria-pressed])');await page.waitForFunction(()=>window.draft.requestedGangMemberships?.length===1&&!window.pending);
  assert.deepEqual(await page.evaluate(()=>window.draft.requestedGangMemberships),[{gangId:'b',rol:'Enlace B',expectedUpdatedAt:2}]);
  assert.equal(await page.$('select'),null);
  await page.click('button[aria-pressed]:last-child');await page.waitForSelector('select');
  assert.deepEqual(await page.$$eval('select option',options=>options.map(option=>option.value)),['','c']);
  await page.select('select','c');await page.type('input[aria-label="Rol en la otra pandilla"]','Analista C');
  await page.click('fieldset > div.space-y-2 > button');
  await page.waitForFunction(()=>window.draft.requestedGangMemberships.length===2&&!window.pending);
  await page.click('button[aria-pressed]:first-child');
  assert.equal(await page.evaluate(()=>window.draft.requestedGangMemberships.length),2);
  await page.evaluate(()=>{window.draft={gangMemberships:[{gangId:'a',projectId:'p',gangName:'Synthetic A',rol:'Líder'},{gangId:'b',projectId:'q',gangName:'Synthetic B',rol:'Enlace B'}]};window.render();});
  await page.waitForSelector('input[aria-label="Rol en Synthetic B"]');
  assert.match(await page.$eval('section',section=>section.textContent),/Se tienen registros.*Synthetic A.*Synthetic B/);
  await page.focus('input[aria-label="Rol en Synthetic B"]');await page.keyboard.down('Control');await page.keyboard.press('KeyA');await page.keyboard.up('Control');await page.keyboard.type('Nuevo rol');
  assert.deepEqual(await page.evaluate(()=>window.draft.requestedGangMemberships),[{gangId:'b',rol:'Nuevo rol',expectedUpdatedAt:2}]);
  await page.evaluate(()=>{window.disabled=true;window.render();});await page.waitForFunction(()=>document.querySelector('input[aria-label="Rol en Synthetic B"]').disabled);
  assert.equal(await page.$$eval('button[aria-pressed]',buttons=>buttons.every(b=>b.matches(':disabled'))),true);
  const before=await page.$eval('button[aria-pressed]:last-child',b=>b.getAttribute('aria-pressed'));
  await page.click('button[aria-pressed]:last-child');
  assert.equal(await page.$eval('button[aria-pressed]:last-child',b=>b.getAttribute('aria-pressed')),before);
  assert.match(await page.$eval('section',s=>s.textContent),/durante el guardado/);
  await page.evaluate(()=>{window.disabled=false;window.render();});
  await page.waitForFunction(()=>!document.querySelector('button[aria-pressed]').matches(':disabled'));
  await page.click('button[aria-pressed]:last-child');await page.waitForSelector('select');
  assert.equal(await page.$eval('button[aria-pressed]:last-child',b=>b.getAttribute('aria-pressed')),'true');
  assert.deepEqual(errors,[]);
  // A Storage outage must leave an actionable preview and recover with a real pointer click.
  let imageAttempts=0;
  page.removeAllListeners('request');
  page.on('request',request=>{if(request.url().endsWith('/synthetic-gallery.png')){imageAttempts++;return request.respond(imageAttempts===1?{status:503,contentType:'application/json',body:'{"error":"GALLERY_STORAGE_UNAVAILABLE"}'}:{status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=','base64')});}return request.abort();});
  await page.evaluate(code=>{
   const base=document.createElement('base');base.href='https://synthetic.invalid/';document.head.append(base);
   window.fetch=async()=>({ok:true,json:async()=>({images:[{id:'synthetic',kind:'GROUP',name:'Synthetic photo',mime:'image/png',url:'/synthetic-gallery.png'}]})});
   const module={exports:{}};new Function('require','module','exports',code)(name=>name==='react'?window.React:name.endsWith('memberGallery')?{isMemberGalleryKind:()=>false,memberGalleryKinds:{}}:{},module,module.exports);
   const root=window.ReactDOM.createRoot(document.body.appendChild(document.createElement('aside')));
   root.render(window.React.createElement(module.exports.PandillasGangImageGallery,{gangId:'synthetic',kind:'GROUP',enabled:false,readOnly:true}));
  },compile('src/modules/pandillas/components/PandillasGangImageGallery.tsx'));
  await page.waitForFunction(()=>[...document.querySelectorAll('aside button')].some(b=>b.textContent==='Reintentar imagen'));
  assert.match(await page.$eval('aside',node=>node.textContent),/servicio de archivos/);
  assert.equal(await page.$eval('aside button',button=>button.disabled),false);
  await page.click('aside button');
  await page.waitForFunction(()=>{const img=document.querySelector('aside img');return img?.complete&&img.naturalWidth===1;});
  assert.equal(imageAttempts,2);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
