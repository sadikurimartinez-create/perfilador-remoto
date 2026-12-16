const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),os=require('os'),ts=require('typescript');
const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true};
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(process.cwd(),file),'utf8'),{compilerOptions}).outputText;

// Use the actual production form, including the keys and placement of its siblings.
// Mounting the links editor alone cannot exercise parent reconciliation with the gallery.
function productionFormCode(){
 const text=fs.readFileSync('src/modules/pandillas/pandillas.ui.tsx','utf8');
 const source=ts.createSourceFile('pandillas.ui.tsx',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const matches=[];
 const visit=node=>{if(ts.isJsxElement(node)&&node.children.some(child=>ts.isJsxSelfClosingElement(child)&&child.tagName.getText(source)==='MemberGangLinksEditor'))matches.push(node);ts.forEachChild(node,visit);};visit(source);
 assert.equal(matches.length,1,'There must be one production member form containing the links editor');
 return ts.transpileModule('const rendered = ('+matches[0].getText(source)+');',{compilerOptions}).outputText;
}

test('production member form keeps one links editor beside its gallery across selection, edits and repeated links',{timeout:180000},async()=>{
 const puppeteer=require('puppeteer-core'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'pandillas-member-form-'));
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',userDataDir:profile,headless:true,args:['--no-sandbox','--disable-gpu']});
 try{
  const page=await browser.newPage(),errors=[],consoleErrors=[];page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
  await page.setRequestInterception(true);page.on('request',request=>request.abort());
  const modules=Object.fromEntries([['react','react','react.development.js'],['react-dom','react-dom','react-dom.development.js'],['react-dom/client','react-dom','react-dom-client.development.js'],['scheduler','scheduler','scheduler.development.js']].map(([id,pkg,file])=>[id,fs.readFileSync(path.join(path.dirname(require.resolve(pkg+'/package.json')),'cjs',file),'utf8')]));
  await page.evaluate(modules=>{window.process={env:{NODE_ENV:'test'}};const cache={};const load=name=>{if(cache[name])return cache[name].exports;if(!modules[name])throw Error('UNEXPECTED_IMPORT:'+name);const module={exports:{}};cache[name]=module;new Function('require','module','exports',modules[name])(load,module,module.exports);return module.exports;};window.React=load('react');window.ReactDOM=load('react-dom/client');},modules);
  await page.evaluate(({form,links,model,gallery,galleryModel,panel})=>{
   const React=window.React;
   const load=(code,dependencies)=>{const module={exports:{}};new Function('require','module','exports',code)(name=>{if(name==='react')return React;if(name in dependencies)return dependencies[name];throw Error('UNEXPECTED_IMPORT:'+name);},module,module.exports);return module.exports;};
   const shared=load(model,{}),linkEditor=load(links,{'../sharedMemberModel':shared}).MemberGangLinksEditor;
   const galleries=load(galleryModel,{'@/utils/forensicFileIntegrity':{computeSha256FromBytes:()=>{throw Error('SYNTHETIC_EXPLICIT_KEY_REQUIRED');}}});
   const GalleryCategory=({kind})=>React.createElement('div',{'data-gallery-kind':kind},'Synthetic gallery');
   const imageGallery=load(gallery,{'../memberGallery':galleries,'./PandillasGangImageGallery':{PandillasGangImageGallery:GalleryCategory}}).MemberImageGallery;
   const Panel=load(panel,{'../memberDossierView':{dossierWordErrorMessage:()=>''}}).MemberDossierPanel;
   const renderForm=new Function('ctx','with(ctx){'+form+'; return rendered;}');
   const Stub=()=>null;
   const members=[{nombre:'Synthetic member A',alias:'Fixture A',edad:'20',fechaNacimiento:'',curp:'',telefono:'',rol:'Integrante',estatusPandilla:'Integrante',memberRecordId:'member-a',galleryIdentityKey:'a'.repeat(64)},{nombre:'Synthetic member B',alias:'Fixture B',edad:'30',fechaNacimiento:'',curp:'',telefono:'',rol:'Integrante',estatusPandilla:'Integrante',memberRecordId:'member-b',galleryIdentityKey:'b'.repeat(64)}];
   const gangs=[{id:'a',nombre:'Synthetic A',projectId:'p',updatedAt:1},{id:'b',nombre:'Synthetic B',projectId:'q',updatedAt:2},{id:'c',nombre:'Synthetic C',projectId:'r',updatedAt:3}];
   function Parent(){
    const [member,setMember]=React.useState({...members[0]}),[index,setIndex]=React.useState(0),[pending,setPending]=React.useState(false),[feedback,setFeedback]=React.useState(''),[open,setOpen]=React.useState(true);
    React.useEffect(()=>{if(pending||member.edad!=='20')setFeedback('Cambios pendientes');},[pending,member]);
    window.formState={member,index,pending,feedback,open};
    window.changeMember=value=>{setIndex(value);setMember({...members[value]});setFeedback('');};
    window.refreshForm=()=>setMember(previous=>({...previous}));
    const context={React,username:'synthetic-analyst',selectedGangId:'a',editingMemberIndex:index,tempMember:member,integrantes:members,storedGangs:gangs,dossierPhotos:[],pendingMemberFiles:{},selectedExistingMemberships:null,memberWriteEnabled:true,savingMember:false,savingGang:false,savingModule:false,organizationIsolatedPorts:false,isLoaded:false,writeProjectId:'p',GANG_ROLE_OPTIONS:['Líder','Integrante','Otro'],
     MemberGangLinksEditor:linkEditor,MemberImageGallery:imageGallery,MemberPhotoInput:Stub,MemberNameMatchPicker:Stub,MemberAddressesEditor:Stub,MemberDraftUploads:Stub,
     patchMemberDraft:patch=>setMember(previous=>({...previous,...patch})),setTempMember:setMember,setMemberLinkPending:setPending,setEditingMemberIndex:setIndex,
     changeConsultation:action=>{if(action==='CLOSE')setOpen(false);},setTempGeoLat:()=>{},setTempGeoLng:()=>{},setMemberNameReviewPending:()=>{},setMemberAddressesValid:()=>{},setPendingMemberFiles:()=>{},setSelectedExistingMemberships:()=>{}};
    // Other integrations are outside this fixture; their JSX and keys remain in the real form.
    const ctx=new Proxy(context,{has:()=>true,get:(target,key)=>key===Symbol.unscopables?undefined:key in target?target[key]:Reflect.get(window,key)});
    return React.createElement(Panel,{formOpen:open,view:null,onRegister:()=>{setIndex(null);setMember({...members[0],nombre:'',alias:'',edad:''});setOpen(true);},onWord:async()=>{},onClear:()=>{}},renderForm(ctx));
   }
   const main=document.body.appendChild(Object.assign(document.createElement('main'),{className:'pandillas-workspace'}));window.memberFormRoot=window.ReactDOM.createRoot(main);window.memberFormRoot.render(React.createElement(Parent));
  },{form:productionFormCode(),links:compile('src/modules/pandillas/components/MemberGangLinksEditor.tsx'),model:compile('src/modules/pandillas/sharedMemberModel.ts'),gallery:compile('src/modules/pandillas/components/MemberImageGallery.tsx'),galleryModel:compile('src/modules/pandillas/memberGallery.ts'),panel:compile('src/modules/pandillas/components/MemberDossierConsultation.tsx')});
  await page.addStyleTag({content:fs.readFileSync('src/modules/pandillas/pandillas-visual.css','utf8')});
  const section='section[aria-label="Vinculación a otras pandillas"]',yes=section+' button[aria-pressed]:last-child',no=section+' button[aria-pressed]:first-child',select=section+' select';
  await page.waitForSelector(section);await page.waitForSelector('section[aria-label="Imágenes del integrante"]');
  await page.click(yes);
  await page.waitForFunction(()=>window.formState.pending||document.querySelectorAll('section[aria-label="Vinculación a otras pandillas"]').length>1);
  const count=await page.$$eval(section,nodes=>nodes.length);
  console.log(JSON.stringify({phase:'existing-member-after-yes',linksEditors:count,duplicateKeyWarnings:consoleErrors.filter(message=>/same key/.test(message)).length}));
  assert.equal(count,1,'Clicking Yes must not duplicate the production form links editor');
  await page.waitForSelector(select);await page.waitForFunction(()=>window.formState.feedback==='Cambios pendientes');
  for(let i=0;i<15;i++){
   await page.click(no);await page.waitForFunction(()=>!document.querySelector('select[aria-label="¿Cuál pandilla?"]'));
   await page.click(yes);await page.waitForSelector(select);
   await page.evaluate(()=>window.refreshForm());
   assert.equal(await page.$$eval(section,nodes=>nodes.length),1);
   assert.equal(await page.$$eval('section[aria-label="Imágenes del integrante"]',nodes=>nodes.length),1);
  }
  console.log(JSON.stringify({phase:'fifteen-toggle-cycles',linksEditors:await page.$$eval(section,nodes=>nodes.length)}));
  // Use native keyboard selection; the chosen gang must survive parent draft updates.
  await page.focus(select);await page.keyboard.press('Home');await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>document.querySelector('select[aria-label="¿Cuál pandilla?"]').value==='b');
  console.log(JSON.stringify({phase:'selected-existing-target',value:await page.$eval(select,node=>node.value)}));
  await page.type('input[aria-label="Rol en la otra pandilla"]','Enlace B');
  await page.focus('input[placeholder="Ej. 21"]');await page.keyboard.down('Control');await page.keyboard.press('KeyA');await page.keyboard.up('Control');await page.keyboard.type('26');
  assert.equal(await page.$eval(select,node=>node.value),'b');
  assert.equal(await page.$eval('input[aria-label="Rol en la otra pandilla"]',node=>node.value),'Enlace B');
  await page.click(section+' fieldset > div.space-y-2 > button');
  await page.waitForFunction(()=>window.formState.member.requestedGangMemberships?.length===1&&!window.formState.pending);
  assert.deepEqual(await page.evaluate(()=>window.formState.member.requestedGangMemberships),[{gangId:'b',rol:'Enlace B',expectedUpdatedAt:2}]);
  console.log(JSON.stringify({phase:'first-link-added'}));
  await page.click(yes);await page.waitForSelector(select);assert.deepEqual(await page.$$eval(select+' option',options=>options.map(option=>option.value)),['','c']);
  await page.select(select,'c');await page.type('input[aria-label="Rol en la otra pandilla"]','Observador C');await page.click(section+' fieldset > div.space-y-2 > button');
  await page.waitForFunction(()=>window.formState.member.requestedGangMemberships?.length===2&&!window.formState.pending);
  await page.click(no);assert.equal(await page.$$eval(section,nodes=>nodes.length),1);assert.equal(await page.evaluate(()=>window.formState.member.edad),'26');
  assert.deepEqual(await page.evaluate(()=>window.formState.member.requestedGangMemberships),[{gangId:'b',rol:'Enlace B',expectedUpdatedAt:2},{gangId:'c',rol:'Observador C',expectedUpdatedAt:3}]);
  console.log(JSON.stringify({phase:'second-link-added'}));
  await page.evaluate(()=>window.changeMember(1));await page.waitForFunction(()=>window.formState.index===1&&!window.formState.pending);
  assert.equal(await page.$$eval(section,nodes=>nodes.length),1);assert.equal(await page.$(select),null);assert.equal(await page.evaluate(()=>window.formState.member.requestedGangMemberships),undefined);
  await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(button=>button.textContent.trim()==='Cancelar').click());
  await page.waitForFunction(()=>!window.formState.open);
  await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(button=>button.textContent.includes('REGISTRAR NUEVO INTEGRANTE')).click());
  await page.waitForFunction(()=>window.formState.open&&window.formState.index===null);
  console.log(JSON.stringify({phase:'new-member-open'}));
  await page.waitForSelector(section);await page.type('#pandillas-member-name','Synthetic new member');
  await page.click(yes);await page.waitForSelector(select);await page.select(select,'b');await page.type('input[aria-label="Rol en la otra pandilla"]','Nuevo rol');await page.click(section+' fieldset > div.space-y-2 > button');
  await page.waitForFunction(()=>window.formState.member.requestedGangMemberships?.length===1&&!window.formState.pending);
  assert.equal(await page.$$eval(section,nodes=>nodes.length),1);assert.equal(await page.evaluate(()=>window.formState.member.nombre),'Synthetic new member');
  assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);
  console.log(JSON.stringify({phase:'all-form-assertions-passed'}));
 }finally{
  // Bound Windows Chrome teardown so a stale child process cannot hide assertions.
  let timer;
  try{await Promise.race([browser.close().catch(()=>{}),new Promise(resolve=>{timer=setTimeout(resolve,5000);})]);}
  finally{clearTimeout(timer);const process=browser.process();void Promise.resolve(browser.disconnect()).catch(()=>{});if(process&&process.exitCode===null)process.kill();}
 }
});
