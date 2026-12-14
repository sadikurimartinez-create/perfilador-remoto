const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(process.cwd(),file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
test('name lookup displays photos and affiliations, requires an analyst decision and rejects stale selections',{timeout:90000},async()=>{
 const puppeteer=require('puppeteer-core'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'pandillas-name-match-'));
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',userDataDir:profile,headless:true,args:['--no-sandbox','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);page.on('request',r=>r.abort());
  const modules=Object.fromEntries([['react','react','react.development.js'],['react-dom','react-dom','react-dom.development.js'],['react-dom/client','react-dom','react-dom-client.development.js'],['scheduler','scheduler','scheduler.development.js']].map(([id,pkg,file])=>[id,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+'/package.json')),'cjs',file),'utf8')]));
  await page.evaluate(modules=>{window.process={env:{NODE_ENV:'test'}};const cache={};const load=name=>{if(cache[name])return cache[name].exports;if(!modules[name])throw Error('UNEXPECTED_IMPORT:'+name);const module={exports:{}};cache[name]=module;new Function('require','module','exports',modules[name])(load,module,module.exports);return module.exports;};window.React=load('react');window.ReactDOM=load('react-dom/client');},modules);
  await page.evaluate(({code,photo})=>{
   const module={exports:{}},normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();new Function('require','module','exports',code)(name=>name==='react'?window.React:{normalizedMemberName:normalize},module,module.exports);
   window.name='Jose Ant';window.selected=null;window.pending=false;window.calls=[];window.selections=0;window.holdSource=false;window.failSource=false;window.currentGang=false;
   const source={sourceGangId:'a',expectedSourceVersion:10,memberFingerprint:'a'.repeat(64)},member={nombre:'José Antonio Pérez',alias:'Prueba',rol:'Líder',edad:30};
   window.fetch=async(_url,options)=>{const body=JSON.parse(options.body);window.calls.push(body);if(body.action==='PHOTO')return {ok:true,json:async()=>({url:photo})};if(body.action==='SOURCE'){if(window.holdSource)await new Promise(resolve=>window.releaseSource=resolve);if(window.failSource)return {ok:false,json:async()=>({error:'MEMBER_MATCH_CHANGED'})};return {ok:true,json:async()=>({member,source})};}return {ok:true,json:async()=>({matches:body.name==='Sin coincidencias'?[]:[{key:'synthetic',nombre:member.nombre,alias:'Prueba',source,memberships:[{gangId:'a',gangName:'Synthetic A',rol:'Líder'},{gangId:'c',gangName:'Synthetic C',rol:'Enlace'}],alreadyInCurrentGang:window.currentGang}]})};};
   const root=window.ReactDOM.createRoot(document.body.appendChild(document.createElement('main'))),pending=value=>window.pending=value,select=(_member,source)=>{window.selections++;window.selected=source;window.render();};
   window.render=()=>root.render(window.React.createElement(module.exports.MemberNameMatchPicker,{name:window.name,gangId:'b',selected:window.selected,disabled:false,onSelect:select,onPendingChange:pending}));window.render();
  },{code:compile('src/modules/pandillas/components/MemberNameMatchPicker.tsx'),photo:'data:image/png;base64,'+require('@napi-rs/canvas').createCanvas(2,2).toBuffer('image/png').toString('base64')});
  await page.waitForSelector('article img');assert.equal(await page.evaluate(()=>window.pending),true);
  assert.match(await page.$eval('article',node=>node.textContent),/José Antonio Pérez.*Synthetic A.*Líder.*Synthetic C.*Enlace/);
  await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('integrante distinto;')).click());assert.equal(await page.evaluate(()=>window.pending),false);assert.equal(await page.evaluate(()=>window.selections),0);
  await page.evaluate(()=>{window.failSource=true;Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Es este integrante')).click();});
  await page.waitForFunction(()=>document.querySelector('[role=alert]')?.textContent.includes('La ficha cambió'));assert.equal(await page.evaluate(()=>window.pending),true);assert.equal(await page.evaluate(()=>window.selections),0);
  await page.evaluate(()=>{Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('integrante distinto;')).click();window.failSource=false;});assert.equal(await page.evaluate(()=>window.pending),false);
  await page.evaluate(()=>{window.name='Jose Antonio';window.render();});await page.waitForFunction(()=>window.pending===true);await page.waitForSelector('article');
  await page.evaluate(()=>{window.holdSource=true;Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Es este integrante')).click();});await page.waitForFunction(()=>typeof window.releaseSource==='function');
  await page.evaluate(()=>{window.name='Sin coincidencias';window.render();});await page.waitForFunction(()=>document.querySelector('section')?.textContent.includes('No se encontraron'));await page.evaluate(()=>window.releaseSource());
  await page.waitForFunction(()=>document.querySelector('section')?.textContent.includes('No se encontraron'));assert.equal(await page.evaluate(()=>window.selections),0);
  await page.evaluate(()=>{window.holdSource=false;window.name='Jose Perez';window.render();});await page.waitForSelector('article');await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Es este integrante')).click());
  await page.waitForFunction(()=>window.selections===1);assert.match(await page.$eval('main',node=>node.textContent),/Ficha existente seleccionada/);assert.equal(await page.evaluate(()=>window.pending),false);
  await page.evaluate(()=>{window.selected=null;window.currentGang=true;window.name='Jose Antonio Perez';window.render();});await page.waitForFunction(()=>document.querySelector('article')?.textContent.includes('Ya tiene registro en esta pandilla'));
  assert.equal(await page.$$eval('button',nodes=>nodes.filter(node=>node.textContent.includes('Es este integrante')).length),0);
  assert.equal(await page.evaluate(()=>window.calls.every(call=>['SEARCH','SOURCE','PHOTO'].includes(call.action))),true);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
