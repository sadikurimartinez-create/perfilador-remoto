import {readFileSync} from 'fs';
import * as ts from 'typescript';
import {mapGangNominalTerritory,type GangEntity} from '../src/modules/pandillas/pandillas.mapper';
import {NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,type PendingNominalAssociation} from '../src/types/pandillasInfluenceZones';
const source=readFileSync('src/modules/pandillas/pandillas.ui.tsx','utf8');
const section=source.slice(source.indexOf('type DcahNominalChoice'),source.indexOf('const CRIME_TYPES_MAP'));
const compiled=ts.transpileModule(section,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exported:any={};new Function('React','useState','useEffect','useRef','mapGangNominalTerritory','exports',compiled)({},null,null,null,mapGangNominalTerritory,exported);
const item=(id='a',municipalityCode='001'):PendingNominalAssociation=>({associationId:id,masterGangId:'gang-a',municipalityCode,cvegeo:`01${municipalityCode}00010001`,settlementName:'Settlement '+id,originalSettlementType:'COLONIA',categoryCode:'ORIGEN',operatorDocumentaryBasis:'  Original basis '+id+'  ',reviewStatus:'PENDING',lifecycleStatus:'ACTIVE',declaredSource:{product:'DCAH',relation:'public.dcah_asentamientos_2025_ags'},createdAt:1,createdBy:'actor',updatedAt:2,updatedBy:'actor',contentRevision:1,provenance:{datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',nominalEvidence:'Fixture',limitations:'Unaccredited'},visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',reportEligibility:'BLOCKED'});
const gang=():GangEntity=>({id:'gang-a',nombre:'Fixture',zonaInfluencia:'Legacy',coloniasAsociadas:['Legacy settlement'],municipiosAsociados:['Legacy municipality'],integrantes:[],asociacionesTerritorialesNominalesPendientes:{schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:4,items:[item(),{...item('b','005'),categoryCode:'REUNION'},{...item('retired','007'),lifecycleStatus:'RETIRED',retirement:{retiredAt:2,retiredBy:'actor',reason:'Historic retirement'}}]}});
test('new and legacy MASTER hydrate empty without converting legacy fields',()=>{
 expect(exported.hydrateNominalTerritoryEditor(null)).toMatchObject({active:[],retired:[],contentRevision:null,error:''});
 const legacy=gang();delete legacy.asociacionesTerritorialesNominalesPendientes;const before=structuredClone(legacy);
 expect(exported.hydrateNominalTerritoryEditor(legacy)).toMatchObject({active:[],retired:[]});expect(legacy).toEqual(before);
});
test('active multiple municipalities/categories/bases hydrate verbatim; retired remains history',()=>{
 const input=gang(),before=structuredClone(input),result=exported.hydrateNominalTerritoryEditor(input);
 expect(result.active.map((x:any)=>x.municipalityCode)).toEqual(['001','005']);expect(result.active.map((x:any)=>x.category)).toEqual(['ORIGEN','REUNION']);
 expect(result.active[0]).toMatchObject({basis:'  Original basis a  ',state:'SAVED',saved:item()});expect(result.contentRevision).toBe(4);expect(result.retired).toEqual([input.asociacionesTerritorialesNominalesPendientes!.items[2]]);expect(input).toEqual(before);
 result.active[0].saved.createdBy='Local';expect(input).toEqual(before);
});
test('malformed recovery fails closed with visible error state',()=>{const input=gang();(input.asociacionesTerritorialesNominalesPendientes!.items[0] as any).reviewStatus='APPROVED';expect(exported.hydrateNominalTerritoryEditor(input)).toMatchObject({active:[],retired:[],contentRevision:null});expect(exported.hydrateNominalTerritoryEditor(input).error).toContain('Error de recuperación');});
test('loadGangIntoState sets territorial snapshot and advances generation alongside legacy setters',()=>{
 const ast=ts.createSourceFile('ui.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let node:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(ast)==='loadGangIntoState'&&n.initializer&&ts.isArrowFunction(n.initializer))node=n.initializer;ts.forEachChild(n,visit);}visit(ast);expect(node).toBeDefined();
 const expression=ts.transpileModule('const load='+node!.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const names=Array.from(new Set(expression.match(/\bset[A-Z]\w*/g))),calls:Record<string,any>={};
 const setters=names.map(name=>(value:any)=>{calls[name]=typeof value==='function'?value(name==='setStoredGangs'?[]:3):value;});
 new Function(...names,expression+';return load;')(...setters)(gang());
 expect(calls.setTerritoryGang).toEqual(gang());expect(calls.setTerritoryGeneration).toBe(4);expect(calls.setZonaInfluencia).toBe('Legacy');expect(calls.setColoniasAsociadas).toBe('Legacy settlement');
});

test('browser hydration, provisional edit/retirement, gang switch, empty new editor and late response isolation; GET only',async()=>{
 const {spawn}=require('child_process');
 const mapperCode=ts.transpileModule(readFileSync('src/modules/pandillas/pandillas.mapper.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const contractCode=ts.transpileModule(readFileSync('src/types/pandillasInfluenceZones.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const script=`
 const puppeteer=require('puppeteer-core'),path=require('path'),assert=require('node:assert/strict');
 (async()=>{const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox','--disable-gpu']});try{
 const page=await browser.newPage();
 await page.addScriptTag({path:path.join(path.dirname(require.resolve('react/package.json')),'umd/react.development.js')});
 await page.addScriptTag({path:path.join(path.dirname(require.resolve('react-dom/package.json')),'umd/react-dom.development.js')});
 await page.evaluate(({compiled,mapperCode,contractCode,gang})=>{
 const contract={};new Function('exports',contractCode)(contract);const mapper={};new Function('require','exports',mapperCode)(()=>contract,mapper);
 const exp={};new Function('React','useState','useEffect','useRef','mapGangNominalTerritory','exports',compiled)(React,React.useState,React.useEffect,React.useRef,mapper.mapGangNominalTerritory,exp);
 window.calls=[];window.pending=[];window.requests=[];window.fetch=(url,options)=>{window.calls.push({url,method:options.method||'GET'});if(url.includes('/municipios'))return Promise.resolve({ok:true,json:async()=>({items:Array.from({length:11},(_,i)=>({code:String(i+1).padStart(3,'0'),name:'Municipality '+(i+1)}))})});return new Promise(resolve=>window.pending.push({resolve,signal:options.signal}));};
 const mount=document.createElement('div');document.body.append(mount);window.root=ReactDOM.createRoot(mount);window.renderEditor=(key,record)=>window.root.render(React.createElement(exp.DcahProvisionalSelector,{key,gang:record,onRequestChange:request=>window.requests.push(request)}));window.fixtureGang=gang;window.renderEditor('A',gang);
 },${JSON.stringify({compiled,mapperCode,contractCode,gang:gang()})});
 await page.waitForFunction(()=>document.body.textContent.includes('Guardada — pendiente de validación'));
 assert.equal(await page.evaluate(()=>document.querySelectorAll('li').length),2);
 assert.ok(await page.evaluate(()=>document.body.textContent.includes('Historial de asociaciones retiradas (1)')));
 await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Editar selección 1').click());
 await page.waitForFunction(()=>window.pending.length===1);
 await page.evaluate(()=>{const ta=document.querySelector('textarea');const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;setter.call(ta,'Modified basis');ta.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Aplicar modificación provisional').click());
 await page.waitForFunction(()=>document.body.textContent.includes('Modificación provisional — no guardada'));
 assert.equal(await page.evaluate(()=>window.requests.at(-1).changes[0].action),'MODIFY');
 assert.equal(await page.evaluate(()=>window.requests.at(-1).expectedContentRevision),4);
 await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Retirar selección 1').click());
 await page.waitForFunction(()=>document.body.textContent.includes('Retirada provisional, no guardada'));
 assert.equal(await page.evaluate(()=>window.requests.at(-1).changes[0].action),'RETIRE');
 await page.evaluate(()=>{const next=structuredClone(window.fixtureGang);next.id='gang-b';next.asociacionesTerritorialesNominalesPendientes.items=next.asociacionesTerritorialesNominalesPendientes.items.slice(0,1).map(x=>({...x,masterGangId:'gang-b',settlementName:'Only gang B'}));window.renderEditor('B',next);});
 await page.waitForFunction(()=>document.body.textContent.includes('Only gang B'));
 await page.waitForFunction(()=>window.requests.at(-1)===null);
 assert.equal(await page.evaluate(()=>window.pending[0].signal.aborted),true);
 await page.evaluate(()=>window.pending[0].resolve({ok:true,json:async()=>({items:[],nextAfterCvegeo:null})}));
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Modified basis')),false);
 assert.equal(await page.evaluate(()=>document.querySelectorAll('li').length),1);
 await page.evaluate(()=>window.renderEditor('NEW',null));await page.waitForFunction(()=>document.querySelectorAll('li').length===0);
 assert.ok(await page.evaluate(()=>document.body.textContent.includes('sin colección guardada')));
 await page.select('select','005');await page.waitForFunction(()=>window.pending.length===2);
 await page.evaluate(()=>window.pending[1].resolve({ok:true,json:async()=>({items:[{cvegeo:'0100500010001',municipalityCode:'005',name:'New selection',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED'},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}],nextAfterCvegeo:null})}));
 await page.waitForSelector('input[type=checkbox]');await page.click('input[type=checkbox]');await page.type('textarea','New draft basis');
 await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Añadir selecciones provisionales').click());
 await page.waitForFunction(()=>document.body.textContent.includes('Selección nueva — no guardada'));
 assert.deepEqual(await page.evaluate(()=>window.requests.at(-1)),{expectedUpdatedAt:null,expectedContentRevision:0,changes:[{action:'ADD',cvegeo:'0100500010001',municipalityCode:'005',categoryCode:'ORIGEN',operatorDocumentaryBasis:'New draft basis'}]});
 assert.equal(await page.evaluate(()=>document.querySelectorAll('li').length),1);
 assert.ok(await page.evaluate(()=>window.calls.every(call=>call.method==='GET'&&call.url.startsWith('/api/pandillas/territorio/'))));
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});`;
 await new Promise<void>((resolve,reject)=>{const child=spawn(process.execPath,[],{cwd:process.cwd(),windowsHide:true});let output='';child.stdout.on('data',(chunk:Buffer)=>output+=chunk);child.stderr.on('data',(chunk:Buffer)=>output+=chunk);child.stdin.end(script);child.on('error',reject);child.on('exit',(code:number)=>code===0?resolve():reject(new Error(output)));});
},60000);

test('new-gang reset clears territorial snapshot and remounts editor',()=>{
 const ast=ts.createSourceFile('ui.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let node:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(ast)==='handleResetForm'&&n.initializer&&ts.isArrowFunction(n.initializer))node=n.initializer;ts.forEachChild(n,visit);}visit(ast);
 const expression=ts.transpileModule('const reset='+node!.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const names=Array.from(new Set(expression.match(/\bset[A-Z]\w*/g))),calls:Record<string,any>={};
 const setters=names.map(name=>(value:any)=>{calls[name]=typeof value==='function'?value(3):value;});
 new Function('confirm',...names,expression+';return reset;')(()=>true,...setters)();
 expect(calls.setTerritoryGang).toBeNull();expect(calls.setTerritoryGeneration).toBe(4);expect(calls.setSelectedGangId).toBe('');
});
