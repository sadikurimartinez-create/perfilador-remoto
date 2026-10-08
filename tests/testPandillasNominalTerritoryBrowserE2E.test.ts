/** Real PandillasUI in Chrome; isolated test-only IPC replaces server transport.
 * No server, HTTP listener, real session, credentials or production endpoint.
 */
jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('next/headers',()=>({cookies:()=>({get:()=>({value:'synthetic-session'})})}));
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
import * as boundary from '../src/services/institutionalGangBoundary';
import {saveInstitutionalGang} from '../src/lib/institutionalGangActions';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {getPool} from '../src/lib/db';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {readFileSync} from 'fs';
import {spawn} from 'child_process';
import * as ts from 'typescript';
const field='asociacionesTerritorialesNominalesPendientes';
const files=['src/modules/pandillas/pandillas.ui.tsx','src/modules/pandillas/pandillas.mapper.ts','src/modules/pandillas/pandillas.service.ts','src/modules/pandillas/pandillasUiScope.ts','src/modules/pandillas/pandillas.sweepStatus.ts','src/modules/pandillas/pandillasDossierImport.ts','src/modules/pandillas/memberDossierView.ts','src/modules/pandillas/photo-evidence/dossierPhotoDisplay.ts','src/modules/pandillas/photo-evidence/identity.ts','src/modules/pandillas/components/useMasterDossierPhotos.ts','src/utils/forensicFileIntegrity.ts','src/types/pandillasInfluenceZones.ts'];
const modules=Object.fromEntries(files.map(path=>[path.replace(/\.tsx?$/,''),ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText]));

test('real browser synthetic territorial create/reopen/edit with isolated server transactions',async()=>{
 const records=adminFixture({'projects/synthetic-project':{estado:'ABIERTO'},'pandillas/synthetic-other':{projectId:'synthetic-project',nombre:'Synthetic Other',integrantes:[],updatedAt:1}});
 let mode='OK',clock=100,release:(()=>void)|undefined;
 let pendingSave=false,successfulSaves=0,lastSuccessfulArgs:any[]|undefined;
 const rejectedSaves:Array<{mode:string;error:string}>=[];
 const pendingLists:Array<()=>void>=[];
 const realMutate=boundary.mutateInstitutionalGang;
 const deps={identity:jest.fn(async()=>{if(mode==='SESSION')throw new Error('INVALID_SESSION');return {institutionalUserId:'synthetic-actor',username:'synthetic-user',role:'USER'} as any;}),authorize:jest.fn(async()=>mode==='WRITE'?{allowed:false}:{allowed:true,actor:{institutionalUserId:'synthetic-actor'}} as any),now:()=>++clock,readGang:async(id:string)=>records.get('pandillas/'+id)??null,
 catalog:{resolveSettlement:jest.fn(async(ref:any)=>mode==='DCAH'?{status:'NOT_FOUND'}:{status:'RESOLVED',value:{...ref,name:'Fixture '+ref.cvegeo,originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}} as any)}};
 jest.spyOn(boundary,'mutateInstitutionalGang').mockImplementation((session,input)=>realMutate(session,input,{nominalSimulation:deps,nominalTransactionSimulation:records.db,authorize:deps.authorize,database:()=>records.db}));
 const evidence:any[]=[];
 const script=String.raw`
 const puppeteer=require('puppeteer-core'),path=require('path'),assert=require('node:assert/strict');
 let sequence=0;const waiting=new Map();process.on('message',m=>{const pending=waiting.get(m.id);if(pending){waiting.delete(m.id);m.error?pending.reject(new Error(m.error)):pending.resolve(m.value);}});
 const rpc=(action,args=[])=>new Promise((resolve,reject)=>{const id=++sequence;waiting.set(id,{resolve,reject});process.send({id,action,args});});
 let input='';process.stdin.on('data',chunk=>input+=chunk);process.stdin.on('end',async()=>{
 let browser;try{
 browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox','--disable-gpu']});
 const page=await browser.newPage();await page.setViewport({width:1400,height:1000});const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));await page.setRequestInterception(true);page.on('request',request=>request.abort());
 await page.exposeFunction('syntheticRpc',rpc);
 await page.addScriptTag({path:path.join(path.dirname(require.resolve('react/package.json')),'umd/react.development.js')});await page.addScriptTag({path:path.join(path.dirname(require.resolve('react-dom/package.json')),'umd/react-dom.development.js')});
 await page.evaluate(modules=>{
  window.notices=[];window.alert=message=>window.notices.push(message);window.confirm=()=>true;window.process={env:{}};
  const React=window.React,empty=()=>null,cache={};
  const context={project:{id:'synthetic-project'},album:[],inSituOrchestrationItems:[],registerSweep:async()=>{throw new Error('SWEEP_FORBIDDEN');}};
  const mocks={react:React,'@/context/AuthContext':{useAuth:()=>({user:{username:'synthetic-user'}})},'@/context/ProjectContext':{useProject:()=>context},
   '@/lib/institutionalGangActions':{saveInstitutionalGang:(...args)=>window.syntheticRpc('save',args),deleteInstitutionalGang:()=>{throw new Error('DELETE_FORBIDDEN');}},
   '@/lib/institutionalPandillasReadActions':{listInstitutionalPandillasLegacyView:()=>window.syntheticRpc('list'),readInstitutionalMasterGangPhotos:async()=>null},
   '@/lib/institutionalCollectionActions':{canWriteInstitutionalProject:async()=>true},
   '@react-google-maps/api':{useJsApiLoader:()=>({isLoaded:false})},
   '@/lib/providers/gangGISAnalysisLayer':{GangGISAnalysisLayer:{processGISData:()=>({nodes:[],zones:[],relationships:[]}),analyzeCrossInfluence:()=>[]}},
   '@/components/ui/CEIPOLButton':{CEIPOLButton:props=>React.createElement('button',props,props.children)},
  };
  function resolve(from,name){if(name.startsWith('@/'))return 'src/'+name.slice(2);if(name.startsWith('.')){const segments=(from.slice(0,from.lastIndexOf('/'))+'/'+name).split('/'),out=[];for(const p of segments){if(p==='..')out.pop();else if(p!=='.')out.push(p);}return out.join('/');}return name;}
  function load(id){if(cache[id])return cache[id];const exports={};cache[id]=exports;new Function('require','exports','module',modules[id])(name=>{if(mocks[name])return mocks[name];const target=resolve(id,name);if(modules[target])return load(target);
   // Non-territorial providers and inactive panels only; accidental invocation fails.
   if(target.endsWith('/components/GangOrganizationPrintView'))return {GANG_ROLE_OPTIONS:[],GangOrganizationPrintView:empty};
   if(target.includes('/components/'))return new Proxy({},{get:()=>empty});
   return new Proxy({},{get:(_,key)=>()=>{throw new Error('UNMOCKED_DEPENDENCY '+target+'.'+String(key));}});
  },exports,{exports});return exports;}
  const main=load('src/modules/pandillas/pandillas.ui');const mount=document.createElement('main');document.body.appendChild(mount);window.mount=(strict=false)=>{window.root=ReactDOM.createRoot(mount);const form=React.createElement(main.PandillasUI,{projectId:'synthetic-project'});window.root.render(strict?React.createElement(React.StrictMode,null,form):form);};window.unmount=()=>window.root.unmount();window.mount();
  window.fetch=async(url,options={})=>{if(!url.startsWith('/api/pandillas/territorio/'))throw new Error('NETWORK_FORBIDDEN');
   const municipality=new URL(url,'https://synthetic.invalid').searchParams.get('municipalityCode');const items=url.includes('/municipios')?Array.from({length:11},(_,i)=>({code:String(i+1).padStart(3,'0'),name:'Fixture municipality '+(i+1)})):[1,2,3].map(n=>({cvegeo:'01'+municipality+'0001000'+n,municipalityCode:municipality,name:'Fixture '+municipality+' '+n,originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED'},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}));return {ok:true,json:async()=>({items,nextAfterCvegeo:null})};};
 },JSON.parse(input));
 const text=()=>page.evaluate(()=>document.body.textContent);
 const click=async label=>{await page.waitForFunction(label=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes(label)),{},label);await page.evaluate(label=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes(label));if(b.disabled)throw new Error('DISABLED '+label);b.click();},label);};
 const waitText=async label=>{try{await page.waitForFunction(label=>document.body.textContent.includes(label),{timeout:8000},label);}catch(e){throw new Error('WAIT '+label+' '+JSON.stringify(pageErrors)+' '+(await text()).slice(-1500));}};
 await click('Reiniciar');await click('Registro Pandilla');await waitText('Captura General de Pandilla');
 await page.type('input[placeholder="Ej. Los Barrio"]','Synthetic Alpha').catch(async()=>{await page.evaluate(()=>{const label=Array.from(document.querySelectorAll('label')).find(l=>l.textContent.includes('Nombre Oficial'));const input=label.parentElement.querySelector('input');input.dataset.syntheticName='yes';});await page.type('[data-synthetic-name]','Synthetic Alpha');});
 const add=async(municipality,category,basis,index=0)=>{
  await page.waitForFunction(code=>Array.from(document.querySelector('section[aria-labelledby="dcah-title"] select').options).some(o=>o.value===code),{},municipality);
  await page.select('section[aria-labelledby="dcah-title"] select',municipality);
  try{await page.waitForFunction(()=>document.querySelectorAll('section[aria-labelledby="dcah-title"] input[type=checkbox]').length===3,{timeout:8000});}catch(e){throw new Error('CATALOG '+municipality+' '+JSON.stringify(pageErrors)+' '+(await text()).slice(-1800));}
  const boxes=await page.$$('section[aria-labelledby="dcah-title"] input[type=checkbox]');await boxes[index].click();
  await page.evaluate(category=>{const select=document.querySelectorAll('section[aria-labelledby="dcah-title"] select')[1];select.value=category;select.dispatchEvent(new Event('change',{bubbles:true}));},category);
  await page.type('section[aria-labelledby="dcah-title"] textarea',basis);await click('Añadir selecciones provisionales');
 };
 await add('001','ORIGEN','Synthetic basis A');await add('005','REUNION','Synthetic basis B');await add('001','DIVERSION_CONVIVENCIA','Synthetic basis C',1);
 await click('Confirmar & Guardar Ficha General');await page.waitForFunction(()=>window.notices.some(n=>n.includes('guardado correctamente')));
 const first=await rpc('inspect');assert.equal(first.gangs.length,2);const saved=first.gangs.find(g=>g.nombre==='Synthetic Alpha');assert.ok(saved);assert.match(saved.id,/^[a-f0-9-]{36}$/);assert.equal(saved.asociacionesTerritorialesNominalesPendientes.items.length,3);
 assert.equal(saved.asociacionesTerritorialesNominalesPendientes.contentRevision,1);assert.equal(first.audits.length,1);assert.deepEqual(first.audits[0].differences.map(item=>item.action),['ADD','ADD','ADD']);
 for(const association of saved.asociacionesTerritorialesNominalesPendientes.items){assert.equal(association.masterGangId,saved.id);assert.equal(association.lifecycleStatus,'ACTIVE');assert.equal(association.reviewStatus,'PENDING');assert.equal(association.provenance.datasetAccreditationStatus,'UNACCREDITED');assert.equal(association.analysisEligibility,'BLOCKED');}
 await page.evaluate(()=>{window.unmount();window.mount();});await click('Panel');
 try{await waitText('Synthetic Alpha');}catch(error){
  const persisted=await rpc('inspect');assert.ok(persisted.gangs.some(g=>g.id===saved.id));
  throw new Error('REOPEN_CATALOG_REGRESSION: simulated backend retains '+persisted.gangs.length+' gangs, but real mounted form cannot reopen '+saved.id+'. '+error.message);
 }
 assert.equal(await page.$$('[data-gang-id]').then(nodes=>nodes.length),2);
 await page.evaluate(id=>Array.from(document.querySelectorAll('[data-gang-id]')).find(n=>n.dataset.gangId===id).click(),saved.id);await click('Registro Pandilla');await waitText('Guardada — pendiente de validación');
 await click('Editar selección 1');await page.evaluate(()=>{const ta=document.querySelector('section[aria-labelledby="dcah-title"] textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,'Updated synthetic basis');ta.dispatchEvent(new Event('input',{bubbles:true}));});await click('Aplicar modificación provisional');await click('Retirar selección 2');await add('005','ORIGEN','Synthetic new basis',2);
 for(const mode of ['WRITE','SESSION','STALE','REVISION','DCAH','TRANSACTION']){
  await rpc('mode',[mode,saved.id]);const before=await rpc('inspect'),draft=await page.$eval('section[aria-labelledby="dcah-title"]',node=>node.textContent);const count=await page.evaluate(()=>window.notices.length);await click('Confirmar & Guardar Ficha General');await page.waitForFunction(n=>window.notices.length>n,{},count);assert.equal(await page.evaluate(()=>window.notices.at(-1).includes('guardado correctamente')),false);await waitText('Modificación provisional');assert.equal(await page.$eval('section[aria-labelledby="dcah-title"]',node=>node.textContent),draft);assert.deepEqual(await rpc('inspect'),before);await rpc('mode',['OK',saved.id]);
 }
 // Reject an outstanding save after the operator has changed the draft.
 await rpc('mode',['DELAY']);const noticesBeforeLate=await page.evaluate(()=>window.notices.length);await click('Confirmar & Guardar Ficha General');await page.waitForFunction(async()=>await window.syntheticRpc('pendingSave'));
 await click('Editar selección 1');await page.evaluate(()=>{const ta=document.querySelector('section[aria-labelledby="dcah-title"] textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,'Late provisional basis');ta.dispatchEvent(new Event('input',{bubbles:true}));});await click('Aplicar modificación provisional');
 await rpc('mode',['WRITE']);await rpc('release');await page.waitForFunction(async()=>!await window.syntheticRpc('pendingSave'));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await page.evaluate(()=>window.notices.length),noticesBeforeLate);await waitText('Late provisional basis');
 await rpc('mode',['OK']);await click('Editar selección 1');await page.evaluate(()=>{const ta=document.querySelector('section[aria-labelledby="dcah-title"] textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,'Updated synthetic basis');ta.dispatchEvent(new Event('input',{bubbles:true}));});await click('Aplicar modificación provisional');
 await click('Confirmar & Guardar Ficha General');await waitText('Revisión territorial guardada: 2');const final=await rpc('inspect');const updated=final.gangs.find(g=>g.id===saved.id);assert.equal(updated.asociacionesTerritorialesNominalesPendientes.items.filter(i=>i.lifecycleStatus==='ACTIVE').length,3);assert.equal(updated.asociacionesTerritorialesNominalesPendientes.items.filter(i=>i.lifecycleStatus==='RETIRED').length,1);assert.equal(final.audits.length,2);assert.deepEqual(final.audits[1].differences.map(d=>d.action),['MODIFY','RETIRE','ADD']);
 const selectGang=async name=>{await click('Panel');await waitText(name);await page.evaluate(name=>Array.from(document.querySelectorAll('h4')).find(n=>n.textContent===name).closest('[class*="cursor-pointer"]').click(),name);await click('Registro Pandilla');};
 // Re-send the identical independently submitted request, not a transaction retry.
 await assert.rejects(rpc('replay'),/NOMINAL_TERRITORY_VERSION_CONFLICT/);assert.deepEqual(await rpc('inspect'),final);
 await page.evaluate(()=>{window.unmount();window.mount();});await waitText('Synthetic Alpha');await page.evaluate(id=>document.querySelector('[data-gang-id="'+id+'"]').click(),saved.id);await click('Registro Pandilla');await waitText('Revisión territorial guardada: 2');await waitText('Historial de asociaciones retiradas (1)');await waitText('Updated synthetic basis');await waitText('Synthetic new basis');
 assert.equal(await page.$$('section[aria-labelledby="dcah-title"] li').then(nodes=>nodes.length),3);
 const active=updated.asociacionesTerritorialesNominalesPendientes.items.filter(i=>i.lifecycleStatus==='ACTIVE');assert.deepEqual(active.map(i=>[i.municipalityCode,i.categoryCode,i.operatorDocumentaryBasis]),[['001','ORIGEN','Updated synthetic basis'],['001','DIVERSION_CONVIVENCIA','Synthetic basis C'],['005','ORIGEN','Synthetic new basis']]);
 const retired=updated.asociacionesTerritorialesNominalesPendientes.items.find(i=>i.lifecycleStatus==='RETIRED');assert.equal(retired.associationId,saved.asociacionesTerritorialesNominalesPendientes.items[1].associationId);assert.equal(retired.municipalityCode,'005');assert.equal(retired.categoryCode,'REUNION');assert.equal(retired.operatorDocumentaryBasis,'Synthetic basis B');assert.equal(retired.retirement.retiredBy,'synthetic-actor');assert.ok(retired.retirement.retiredAt);assert.ok(retired.retirement.reason);
 await selectGang('Synthetic Other');assert.equal(await page.$$('section[aria-labelledby="dcah-title"] li').then(x=>x.length),0);
 await selectGang('Synthetic Alpha');await waitText('Revisión territorial guardada: 2');await waitText('Historial de asociaciones retiradas (1)');
 // Strict Mode starts overlapping initial loads; deliver the newest first.
 await rpc('mode',['LIST_DELAY']);await page.evaluate(()=>{window.unmount();window.mount(true);});
 await page.waitForFunction(async()=>await window.syntheticRpc('pendingLists')>=2);
 await rpc('releaseList',[1]);await waitText('Synthetic Alpha');await rpc('releaseList',[0]);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await page.waitForFunction(()=>!document.body.textContent.includes('Cargando catálogo'));
 assert.equal((await text()).includes('STALE CATALOG'),false);
 // An old instance's outstanding response cannot populate a new instance.
 await page.evaluate(()=>{window.unmount();window.mount();});await page.waitForFunction(async()=>await window.syntheticRpc('pendingLists')>=1);
 await page.evaluate(()=>window.unmount());await rpc('mode',['OK']);await page.evaluate(()=>window.mount());await waitText('Synthetic Alpha');await rpc('releaseList',[0]);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal((await text()).includes('STALE CATALOG'),false);
 await rpc('mode',['LIST_ERROR']);await page.evaluate(()=>{window.unmount();window.mount();});await waitText('No se pudo cargar el catálogo');assert.equal((await text()).includes('No hay pandillas disponibles'),false);assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('p')).find(p=>p.textContent==='Gangs Registradas').nextElementSibling.textContent),'—');
 await rpc('mode',['LIST_EMPTY']);await page.evaluate(()=>{window.unmount();window.mount();});await waitText('No hay pandillas disponibles en el catálogo autorizado');assert.equal((await text()).includes('No se pudo cargar'),false);
 await rpc('mode',['OK']);await page.evaluate(()=>{window.unmount();window.mount();});await waitText('Synthetic Alpha');await selectGang('Synthetic Alpha');await waitText('Historial de asociaciones retiradas (1)');
 await rpc('evidence',[{browser:'Chrome',form:'FULL_PANDILLAS_UI',positive:'create/save/unmount/reopen/edit/save/unmount/reopen',successfulSaves:2,reopened:{first:{active:3,retired:0,revision:1},second:{active:3,retired:1,revision:2}},negative:['WRITE','SESSION','STALE','REVISION','DCAH','TRANSACTION','REPLAY_VERSION_CONFLICT','LATE_REJECTION_IGNORED','DRAFT_PRESERVED','GANG_SEPARATION'],independentResend:'REJECTED_BY_CONCURRENCY_NOT_DEDUPLICATED',reload:['STRICT_MODE_OVERLAP','OUT_OF_ORDER','GANG_SWITCH','UNMOUNT_PENDING','CATALOG_ERROR','EMPTY_CATALOG','ACTIVE_RETIRED_PRESERVED'],id:saved.id,revision:2}]);
 }catch(e){console.error(e.stack);process.exitCode=1;}finally{if(browser)await browser.close();process.disconnect();}
 });`;
 await new Promise<void>((resolve,reject)=>{
  const child=spawn(process.execPath,['-e',script],{cwd:process.cwd(),windowsHide:true,stdio:['pipe','pipe','pipe','ipc']});let output='';child.stdout!.on('data',chunk=>output+=chunk);child.stderr!.on('data',chunk=>output+=chunk);
  let prior:any;
  child.on('message',async(message:any)=>{try{let value:any;
   if(message.action==='list'){
    if(mode==='LIST_ERROR')throw new Error('SYNTHETIC_CATALOG_UNAVAILABLE');
    value=mode==='LIST_EMPTY'?[]:records.entries().filter(([p])=>p.startsWith('pandillas/')).map(([p,data])=>({id:p.split('/')[1],...data}));
    if(mode==='LIST_DELAY'){const index=pendingLists.length;await new Promise<void>(yes=>pendingLists.push(yes));if(index===0)value=[{id:'stale-id',nombre:'STALE CATALOG',projectId:'synthetic-project',integrantes:[]}];}
   }
   else if(message.action==='pendingLists')value=pendingLists.length;
   else if(message.action==='pendingSave')value=pendingSave;
   else if(message.action==='replay'){
    if(!lastSuccessfulArgs)throw new Error('NO_SAVED_REQUEST');
    value=await saveInstitutionalGang(...structuredClone(lastSuccessfulArgs) as [any,any,any]);
   }
   else if(message.action==='releaseList'){pendingLists[message.args[0]]?.();if(message.args[0]===0)pendingLists.length=0;value=true;}
   else if(message.action==='save'){
    pendingSave=true;
    try{
     if(mode==='DELAY')await new Promise<void>(yes=>release=yes);
     const args=structuredClone(message.args);if(mode==='REVISION')args[2].expectedContentRevision--;
     const result=await saveInstitutionalGang(...args as [any,any,any]);value=typeof result==='string'?result:result.masterGangId;
     successfulSaves++;lastSuccessfulArgs=structuredClone(args);
    }catch(error){rejectedSaves.push({mode,error:(error as Error).message});throw error;}finally{pendingSave=false;}
   }else if(message.action==='mode'){
    if(prior){records.seed('pandillas/'+message.args[1],prior);prior=null;}mode=message.args[0];records.failCommit(mode==='TRANSACTION');
    if(mode==='STALE'){prior=records.get('pandillas/'+message.args[1]);records.seed('pandillas/'+message.args[1],{...prior,updatedAt:9999});}value=true;
   }else if(message.action==='inspect')value={gangs:records.entries().filter(([p])=>p.startsWith('pandillas/')).map(([p,data])=>({id:p.split('/')[1],...data})),audits:records.entries().filter(([p])=>p.startsWith('audit_logs/')).map(([,data])=>data)};
   else if(message.action==='evidence'){evidence.push(message.args[0]);value=true;}else if(message.action==='release'){release?.();value=true;}else throw new Error('TEST_ACTION_INVALID');
   child.send!({id:message.id,value});
  }catch(error){child.send!({id:message.id,error:(error as Error).message});}});
  child.stdin!.end(JSON.stringify(modules));child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error(output)));
 });
 expect(evidence).toHaveLength(1);expect(getInstitutionalAdminDb).not.toHaveBeenCalled();expect(getPool).not.toHaveBeenCalled();jest.restoreAllMocks();
 expect(successfulSaves).toBe(2);expect(rejectedSaves.map(item=>item.mode)).toEqual(['WRITE','SESSION','STALE','REVISION','DCAH','TRANSACTION','WRITE']);
 console.info('BROWSER_SYNTHETIC_EVIDENCE',JSON.stringify(evidence));
},180000);
