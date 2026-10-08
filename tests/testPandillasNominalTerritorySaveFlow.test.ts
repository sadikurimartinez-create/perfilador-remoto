jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('next/headers',()=>({cookies:()=>({get:()=>({value:'fixture-session'})})}));
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/lib/institutionalCollectionActions',()=>({readInstitutionalCollection:jest.fn()}));
jest.mock('@/lib/institutionalPandillasReadActions',()=>({listInstitutionalPandillasLegacyView:jest.fn()}));
import * as boundary from '../src/services/institutionalGangBoundary';
import type {NominalTerritoryRequest,NominalTerritoryPreparationResult} from '../src/services/institutionalGangBoundary';
import {PandillasService} from '../src/modules/pandillas/pandillas.service';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {getPool} from '../src/lib/db';
import {mapGangNominalTerritory,type GangEntity} from '../src/modules/pandillas/pandillas.mapper';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {readFileSync} from 'fs';
import * as ts from 'typescript';
const realMutate=boundary.mutateInstitutionalGang;
const field='asociacionesTerritorialesNominalesPendientes';
const source=readFileSync('src/modules/pandillas/pandillas.ui.tsx','utf8');
const compiled=ts.transpileModule(source.slice(source.indexOf('type DcahNominalChoice'),source.indexOf('const CRIME_TYPES_MAP')),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ui:any={};new Function('React','useState','useEffect','useRef','mapGangNominalTerritory','exports',compiled)({},null,null,null,mapGangNominalTerritory,ui);
const data=():GangEntity=>({projectId:'project-fixture',nombre:'Synthetic gang',zonaInfluencia:'Legacy',coloniasAsociadas:['Historical'],municipiosAsociados:['Historical municipality'],integrantes:[]});
const request=():NominalTerritoryRequest=>({expectedUpdatedAt:null,expectedContentRevision:0,changes:[{action:'ADD',cvegeo:'0100100010001',municipalityCode:'001',categoryCode:'ORIGEN',operatorDocumentaryBasis:'Documented basis'},{action:'ADD',cvegeo:'0100500010001',municipalityCode:'005',categoryCode:'REUNION',operatorDocumentaryBasis:'Independent basis'}]});
let current:Record<string,unknown>|null;let clock:number;
let deps:NonNullable<Parameters<typeof realMutate>[2]>['nominalSimulation'];
beforeEach(()=>{
 jest.restoreAllMocks();jest.clearAllMocks();current=null;clock=50;
 deps={identity:jest.fn().mockResolvedValue({institutionalUserId:'server-actor',username:'server-user',role:'USER'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'server-actor'}}),readGang:jest.fn(async()=>current?structuredClone(current):null),now:()=>clock,catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical '+ref.municipalityCode,originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}};
});
afterEach(()=>{expect(getInstitutionalAdminDb).not.toHaveBeenCalled();expect(getPool).not.toHaveBeenCalled();});
function simulate(){return jest.spyOn(boundary,'mutateInstitutionalGang').mockImplementation((session,input)=>realMutate(session,input,{nominalSimulation:deps}));}
function prepared(value:unknown):asserts value is NominalTerritoryPreparationResult{expect(value).toMatchObject({status:'PREPARED',activation:'BLOCKED',writesPerformed:0});}
function handler(context:Record<string,unknown>={},functionName='handleSaveGangToCloud'){
 const ast=ts.createSourceFile('ui.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let node:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(ast)===functionName&&n.initializer&&ts.isArrowFunction(n.initializer))node=n.initializer;ts.forEachChild(n,visit);}visit(ast);
 const code=ts.transpileModule('const handler='+node!.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const env:Record<string,unknown>={caseEnabled:true,legacyWriteEnabled:true,selectedGangId:'',nombre:'Synthetic gang',username:'client-label',coloniasAsociadas:'Historical',municipiosAsociados:'Historical municipality',geometrias:[],geoReportId:'',storedGangs:[],aliasConocidos:'',estatus:undefined,zonaInfluencia:'Legacy',ilicitos:[],especificarOtroIlicito:'',drogasConsumidas:[],modusOperandi:'',simbolosIdentificacion:'',peligrosidad:undefined,integrantes:[],relaciones:[],cronologiaEventos:[],imagenesGrafiti:[],archivos:[],projectId:'project-fixture',activeProject:null,territoryRequest:request(),PandillasService,alert:jest.fn(),setSelectedGangId:jest.fn(),setGeoReportId:jest.fn(),loadSavedGangs:jest.fn(),gangReloadSequence:{current:0},gangSaveSequence:{current:0},gangSaveContext:{current:'synthetic-context'},setStoredGangs:jest.fn(),loadGangIntoState:jest.fn(),calculateCentroid:jest.fn(),PANDILLAS_LEGACY_EDIT_MESSAGE:'Denied',...context};
 return {run:new Function(...Object.keys(env),code+';return handler;')(...Object.values(env)) as ()=>Promise<void>,env};
}
test('UI produces minimal serializable intent, never stored server metadata',()=>{
 const saved:any={associationId:'old',documentaryReference:{documentId:'fixture-doc',documentVersion:'v1',locator:'p1'},createdBy:'server',updatedAt:10};
 const dto=ui.buildNominalTerritoryRequest([{cvegeo:'0100100010001',municipalityCode:'001',category:'ORIGEN',basis:'Basis',state:'MODIFIED',saved}],[],10,2);
 expect(JSON.parse(JSON.stringify(dto))).toEqual(dto);expect(dto.changes[0]).toEqual({action:'MODIFY',associationId:'old',cvegeo:'0100100010001',municipalityCode:'001',categoryCode:'ORIGEN',operatorDocumentaryBasis:'Basis',documentaryReference:saved.documentaryReference});
 expect(ui.buildNominalTerritoryRequest([{state:'SAVED'}],[],10,2)).toBeNull();
});
test('button traverses service, cookie action, boundary and reports preparation without claiming persistence',async()=>{
 const spy=simulate(),service=jest.spyOn(PandillasService,'saveGang'),h=handler();await h.run();expect(service).toHaveBeenCalled();expect(spy).toHaveBeenCalledWith('fixture-session',expect.objectContaining({operation:'SAVE',projectId:'project-fixture',territoryRequest:request()}));expect(h.env.setSelectedGangId).not.toHaveBeenCalled();expect(h.env.loadSavedGangs).not.toHaveBeenCalled();expect(h.env.alert).toHaveBeenCalledWith(expect.stringContaining('sin guardar'));
});
test('create/reopen/edit/reopen preserves legacy, canonicals, revision and retired history with zero writes',async()=>{
 simulate();const first=await PandillasService.saveGang(data(),'untrusted-label',request());prepared(first);
 expect(first.masterGangId).toMatch(/^[a-f0-9-]{36}$/);expect(first.document).toMatchObject({nombre:'Synthetic gang',createdBy:'server-user'});
 const reopened=mapGangNominalTerritory({id:first.masterGangId,...first.document} as unknown as GangEntity);
 expect(reopened[field]!.items.every(x=>x.masterGangId===first.masterGangId)).toBe(true);expect(ui.hydrateNominalTerritoryEditor(reopened).active).toHaveLength(2);
 current=structuredClone(first.document);clock=60;
 const [a,b]=reopened[field]!.items;
 const edit:NominalTerritoryRequest={expectedUpdatedAt:50,expectedContentRevision:1,changes:[{action:'MODIFY',associationId:a.associationId,cvegeo:a.cvegeo,municipalityCode:a.municipalityCode,categoryCode:'REUNION',operatorDocumentaryBasis:'Changed category basis'},{action:'RETIRE',associationId:b.associationId}]};
 const result=await PandillasService.saveGang({...data(),id:first.masterGangId,nombre:'Edited synthetic gang'},'client-label',edit);prepared(result);
 expect(result.document).toMatchObject({nombre:'Edited synthetic gang',zonaInfluencia:'Legacy',coloniasAsociadas:['Historical']});expect(result.history).toHaveLength(2);expect(result.differences.map(x=>x.action)).toEqual(['MODIFY','RETIRE']);
 const again=mapGangNominalTerritory({id:result.masterGangId,...result.document} as unknown as GangEntity),editor=ui.hydrateNominalTerritoryEditor(again);
 expect(editor.active).toHaveLength(1);expect(editor.active[0].category).toBe('REUNION');expect(editor.retired).toHaveLength(1);expect(editor.contentRevision).toBe(2);
 expect(current).toEqual(first.document); // canonical read snapshot was never written
 expect(JSON.parse(JSON.stringify(result))).toEqual(result);expect(result).not.toHaveProperty('apply');expect(result).not.toHaveProperty('referencePaths');
});
test('stale revision rejects without preparation result or DCAH query',async()=>{
 simulate();const first=await PandillasService.saveGang(data(),'fixture',request());prepared(first);current=first.document;(deps!.catalog!.resolveSettlement as jest.Mock).mockClear();
 await expect(PandillasService.saveGang({...data(),id:first.masterGangId},'fixture',{...request(),expectedUpdatedAt:50,expectedContentRevision:0})).rejects.toThrow('VERSION_CONFLICT');expect(deps!.catalog!.resolveSettlement).not.toHaveBeenCalled();
});
test('WRITE denial stops canonical acquisition',async()=>{simulate();(deps!.authorize as jest.Mock).mockResolvedValue({allowed:false});await expect(PandillasService.saveGang(data(),'fixture',request())).rejects.toThrow('GANG_ACCESS_DENIED');expect(deps!.catalog!.resolveSettlement).not.toHaveBeenCalled();});
test.each([{actor:'fake'},{datasetVersionId:'fake'},{activation:true},{apply:()=>{}},{expectedUpdatedAt:new Date()}])('client cannot inject metadata, callbacks or classes %j',async patch=>{
 simulate();await expect(PandillasService.saveGang(data(),'fixture',{...request(),...patch} as any)).rejects.toThrow(/NOMINAL_REQUEST/);
});
test('productive request rejected before identity, DCAH or database; button explains block',async()=>{
 await expect(PandillasService.saveGang(data(),'fixture',request())).rejects.toThrow('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
 const h=handler();await h.run();expect(h.env.alert).toHaveBeenCalledWith(expect.stringContaining('todavía no está activado'));expect(h.env.setSelectedGangId).not.toHaveBeenCalled();expect(deps!.identity).not.toHaveBeenCalled();
});
test('raw institutional collection and client-supplied simulation flags cannot activate write',async()=>{
 await expect(PandillasService.saveGang({...data(),[field]:{} } as any,'fixture',request())).rejects.toThrow('NOT_ACTIVATED');
 await expect(PandillasService.saveGang(data(),'fixture',{...request(),nominalSimulation:deps} as any)).rejects.toThrow('NOT_ACTIVATED');
});
test('simulation requires complete injected mocks, never default live fallbacks',async()=>{
 await expect(realMutate('fixture',{operation:'SAVE',projectId:'project-fixture',data:data(),territoryRequest:request()},{nominalSimulation:{}})).rejects.toThrow('DEPENDENCIES_REQUIRED');
});
test('legacy no-request path remains original writer and preserves omitted territorial field',async()=>{
 const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},'pandillas/gang-fixture':{projectId:'project-fixture',updatedAt:1,[field]:{historical:'unchanged'}}});
 const spy=jest.spyOn(boundary,'mutateInstitutionalGang').mockImplementation((session,input)=>realMutate(session,input,{authorize:deps!.authorize,database:()=>fixture.db}));
 expect(await PandillasService.saveGang({...data(),id:'gang-fixture'},'fixture')).toBe('gang-fixture');expect(spy.mock.calls[0][1]).not.toHaveProperty('territoryRequest');expect(fixture.get('pandillas/gang-fixture')[field]).toEqual({historical:'unchanged'});
});

function deferred<T>(){let resolve!:(value:T)=>void;let reject!:(error:Error)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function confirmedGang(id='confirmed-master'):GangEntity{
 return {id,...data(),updatedAt:70,asociacionesTerritorialesNominalesPendientes:{schemaVersion:'1.0',contentRevision:4,items:[]}} as any;
}
afterEach(()=>jest.restoreAllMocks());
test.each(['','existing-master'])('post-save create/edit %s hydrates exclusively the returned MASTER ID',async selected=>{
 const id=selected||'new-server-master',saved=confirmedGang(id),other=confirmedGang('nearby-other');
 jest.spyOn(PandillasService,'saveGang').mockResolvedValue(id);jest.spyOn(PandillasService,'getAllGangs').mockResolvedValue([other,saved]);
 const h=handler({selectedGangId:selected,territoryRequest:null});await h.run();
 expect(h.env.setStoredGangs).toHaveBeenCalledWith([other,saved]);expect(h.env.loadGangIntoState).toHaveBeenCalledWith(saved);expect(h.env.loadSavedGangs).not.toHaveBeenCalled();
 expect((h.env.loadGangIntoState as jest.Mock).mock.calls[0][0].updatedAt).toBe(70);expect((h.env.loadGangIntoState as jest.Mock).mock.calls[0][0][field].contentRevision).toBe(4);
 expect(h.env.alert).toHaveBeenCalledWith(expect.stringContaining('guardado correctamente'));
});
test('post-save recovery uses real hydration and keeps ACTIVE/RETIRED and confirmed revision',async()=>{
 simulate();const preview=await PandillasService.saveGang(data(),'fixture',request());prepared(preview);jest.restoreAllMocks();
 const saved={id:preview.masterGangId,...preview.document} as unknown as GangEntity;
 const b=saved[field]!.items[1];b.lifecycleStatus='RETIRED';b.retirement={retiredAt:b.updatedAt,retiredBy:b.updatedBy,reason:'Synthetic retirement'};
 jest.spyOn(PandillasService,'saveGang').mockResolvedValue(saved.id!);jest.spyOn(PandillasService,'getAllGangs').mockResolvedValue([saved]);
 let recovered:any;const h=handler({loadGangIntoState:jest.fn((gang: GangEntity)=>{recovered=ui.hydrateNominalTerritoryEditor(gang);})});await h.run();
 expect(recovered.active).toHaveLength(1);expect(recovered.retired).toHaveLength(1);expect(recovered.contentRevision).toBe(saved[field]!.contentRevision);expect(recovered.active[0].basis).toBe(saved[field]!.items[0].operatorDocumentaryBasis);
});
test.each(['NOMINAL_TERRITORY_VERSION_CONFLICT','GANG_ACCESS_DENIED','INVALID_SESSION','NOMINAL_DCAH_VALIDATION_FAILED','NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED','internal secret SQL host'])('rejected %s preserves selection and drafts with sanitized message',async code=>{
 jest.spyOn(PandillasService,'saveGang').mockRejectedValue(new Error(code));const read=jest.spyOn(PandillasService,'getAllGangs');
 const pending=request(),h=handler({selectedGangId:'existing-master',territoryRequest:pending});await h.run();
 expect(h.env.loadGangIntoState).not.toHaveBeenCalled();expect(h.env.setSelectedGangId).not.toHaveBeenCalled();expect(h.env.setStoredGangs).not.toHaveBeenCalled();expect(read).not.toHaveBeenCalled();expect(h.env.territoryRequest).toBe(pending);
 const notice=(h.env.alert as jest.Mock).mock.calls[0][0];expect(notice).not.toContain('guardado correctamente');expect(notice).not.toContain('internal secret SQL host');if(code==='NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED')expect(notice).toContain('todavía no está activado');
});
test.each(['missing','ambiguous','read-error'])('commit followed by %s recovery remains pending without clearing drafts',async mode=>{
 jest.spyOn(PandillasService,'saveGang').mockResolvedValue('server-id');const read=jest.spyOn(PandillasService,'getAllGangs');if(mode==='read-error')read.mockRejectedValue(new Error('private SQL details'));else read.mockResolvedValue(mode==='missing'?[]:[confirmedGang('server-id'),confirmedGang('server-id')]);
 const h=handler();await h.run();expect(h.env.setSelectedGangId).toHaveBeenCalledWith('server-id');expect(h.env.loadGangIntoState).not.toHaveBeenCalled();expect(h.env.alert).toHaveBeenCalledWith(expect.stringContaining('Sincronización pendiente'));expect(h.env.alert).not.toHaveBeenCalledWith(expect.stringContaining('guardado correctamente'));
});
test('PREPARED never triggers reload, hydration or success',async()=>{
 jest.spyOn(PandillasService,'saveGang').mockResolvedValue({status:'PREPARED',activation:'BLOCKED',writesPerformed:0} as any);const read=jest.spyOn(PandillasService,'getAllGangs');const h=handler();await h.run();expect(read).not.toHaveBeenCalled();expect(h.env.loadGangIntoState).not.toHaveBeenCalled();expect(h.env.setSelectedGangId).not.toHaveBeenCalled();expect(h.env.alert).toHaveBeenCalledWith(expect.stringContaining('sin guardar'));
});
test.each(['selection','draft','newer-reload'])('late recovery after %s change cannot overwrite active editor',async mode=>{
 const late=deferred<GangEntity[]>();jest.spyOn(PandillasService,'saveGang').mockResolvedValue('server-id');const read=jest.spyOn(PandillasService,'getAllGangs').mockReturnValue(late.promise);const h=handler(),work=h.run();await Promise.resolve();expect(read).toHaveBeenCalled();
 if(mode==='newer-reload')(h.env.gangReloadSequence as any).current++;else(h.env.gangSaveContext as any).current=mode;
 late.resolve([confirmedGang('server-id')]);await work;expect(h.env.loadGangIntoState).not.toHaveBeenCalled();expect(h.env.setStoredGangs).not.toHaveBeenCalled();expect(h.env.setSelectedGangId).not.toHaveBeenCalled();expect(h.env.alert).not.toHaveBeenCalled();
});
test('old save response cannot overwrite a later save',async()=>{
 const old=deferred<string>();const save=jest.spyOn(PandillasService,'saveGang').mockReturnValueOnce(old.promise).mockResolvedValueOnce('new-id');jest.spyOn(PandillasService,'getAllGangs').mockResolvedValue([confirmedGang('new-id')]);const h=handler();const first=h.run();await h.run();old.resolve('old-id');await first;expect(save).toHaveBeenCalledTimes(2);expect(h.env.loadGangIntoState).toHaveBeenCalledTimes(1);expect(h.env.loadGangIntoState).toHaveBeenCalledWith(confirmedGang('new-id'));
});

test.each(['loadSavedGangs','loadGangForProject'])('late %s response cannot replace selection or confirmed snapshot',async functionName=>{
 const late=deferred<any>();jest.spyOn(PandillasService,'getAllGangs').mockReturnValue(late.promise);jest.spyOn(PandillasService,'getGangByProjectId').mockReturnValue(late.promise);
 const h=handler({},functionName),work=h.run();(h.env.gangSaveContext as any).current='another-master';late.resolve(functionName==='loadSavedGangs'?[confirmedGang('old-id')]:confirmedGang('old-id'));await work;expect(h.env.loadGangIntoState).not.toHaveBeenCalled();expect(h.env.setStoredGangs).not.toHaveBeenCalled();expect(h.env.setSelectedGangId).not.toHaveBeenCalled();
});

test('editing cannot hydrate a different MASTER returned unexpectedly by save',async()=>{
 jest.spyOn(PandillasService,'saveGang').mockResolvedValue('different-master');const read=jest.spyOn(PandillasService,'getAllGangs');const h=handler({selectedGangId:'existing-master'});await h.run();expect(read).not.toHaveBeenCalled();expect(h.env.setSelectedGangId).not.toHaveBeenCalled();expect(h.env.loadGangIntoState).not.toHaveBeenCalled();expect(h.env.alert).toHaveBeenCalledWith(expect.stringContaining('identidad MASTER esperada'));
});
