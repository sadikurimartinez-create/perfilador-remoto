/** Synthetic integration, not a browser or live E2E certification.
 * Service/action/boundary are real; only server dependencies are injected.
 * The production button remains blocked: PARTIAL_PASS — PRODUCTIVE_PATH_BLOCKED.
 */
jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('next/headers',()=>({cookies:()=>({get:()=>({value:'synthetic-session'})})}));
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/lib/institutionalCollectionActions',()=>({readInstitutionalCollection:jest.fn()}));
jest.mock('@/lib/institutionalPandillasReadActions',()=>({listInstitutionalPandillasLegacyView:jest.fn()}));
import * as boundary from '../src/services/institutionalGangBoundary';
import {PandillasService} from '../src/modules/pandillas/pandillas.service';
import {mapGangNominalTerritory,type GangEntity} from '../src/modules/pandillas/pandillas.mapper';
import type {NominalTerritoryPreparationResult,NominalTerritoryRequest} from '../src/services/institutionalGangBoundary';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {getPool} from '../src/lib/db';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {readFileSync} from 'fs';
import * as ts from 'typescript';
const field='asociacionesTerritorialesNominalesPendientes';
const realMutate=boundary.mutateInstitutionalGang;
const source=readFileSync('src/modules/pandillas/pandillas.ui.tsx','utf8');
// Reuse actual pure editor functions, not a reimplementation of their behavior.
const compiled=ts.transpileModule(source.slice(source.indexOf('type DcahNominalChoice'),source.indexOf('const CRIME_TYPES_MAP')),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ui:any={};new Function('React','useState','useEffect','useRef','mapGangNominalTerritory','exports',compiled)({},null,null,null,mapGangNominalTerritory,ui);
const general=(name='Synthetic Alpha'):GangEntity=>({projectId:'synthetic-project',nombre:name,zonaInfluencia:'Historical fixture',coloniasAsociadas:['Legacy fixture'],municipiosAsociados:['Legacy municipality'],integrantes:[]});
const drafts=()=>[
 {cvegeo:'0100100010001',municipalityCode:'001',category:'ORIGEN',basis:'Synthetic document A',state:'NEW'},
 {cvegeo:'0100500010001',municipalityCode:'005',category:'REUNION',basis:'Synthetic document B',state:'NEW'},
 {cvegeo:'0100100010002',municipalityCode:'001',category:'DIVERSION_CONVIVENCIA',basis:'Synthetic document C',state:'NEW'},
];
let records:ReturnType<typeof adminFixture>,clock:number;
let deps:NonNullable<NonNullable<Parameters<typeof realMutate>[2]>['nominalSimulation']>;
let runner:any;
beforeEach(()=>{
 jest.restoreAllMocks();jest.clearAllMocks();clock=100;
 records=adminFixture({'projects/synthetic-project':{estado:'ABIERTO'}});runner=records.db;
 deps={identity:jest.fn().mockResolvedValue({institutionalUserId:'synthetic-actor',username:'synthetic-user',role:'USER'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'synthetic-actor'}}),now:()=>clock,
 readGang:async id=>records.get('pandillas/'+id)??null,
 catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical '+ref.cvegeo,originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}};
});
afterEach(()=>{expect(getInstitutionalAdminDb).not.toHaveBeenCalled();expect(getPool).not.toHaveBeenCalled();});
function inject(){return jest.spyOn(boundary,'mutateInstitutionalGang').mockImplementation((session,input)=>{
 expect(session).toBe('synthetic-session');
 return realMutate(session,input,{nominalSimulation:deps,nominalTransactionSimulation:runner,authorize:deps.authorize,database:()=>records.db});
});}
function prepared(value:unknown):asserts value is NominalTerritoryPreparationResult{expect(value).toMatchObject({status:'PREPARED',activation:'BLOCKED',writesPerformed:0});}
async function create(name='Synthetic Alpha',choices=drafts()){
 const intent=ui.buildNominalTerritoryRequest(choices,[],null,0);
 const result=await PandillasService.saveGang(general(name),'untrusted-client-label',intent);prepared(result);
 expect(result).not.toHaveProperty('apply');expect(result).not.toHaveProperty('referencePaths');return result.masterGangId;
}
function reopen(id:string){
 // Recover COMMITTED mock storage, never the preparation result's preview document.
 const saved=records.get('pandillas/'+id);expect(saved).toBeDefined();
 const gang=mapGangNominalTerritory({id,...structuredClone(saved)} as GangEntity);
 return {gang,editor:ui.hydrateNominalTerritoryEditor(gang)};
}
function requestFor(gang:GangEntity,active:any[],retiring:any[]=[]):NominalTerritoryRequest{
 return ui.buildNominalTerritoryRequest(active,retiring,gang.updatedAt,gang[field]!.contentRevision);
}
const audits=()=>records.entries().filter(([path])=>path.startsWith('audit_logs/')).map(([,value])=>value);

test('create/save/reset/reopen/edit/save/recover crosses real service, cookie action and validated transactional boundary',async()=>{
 const spy=inject();let form:any=ui.hydrateNominalTerritoryEditor(null);expect(form.active).toEqual([]);
 const id=await create();expect(id).toMatch(/^[a-f0-9-]{36}$/);
 form=null; // discard editor state; reconstruct solely from committed simulated storage
 const opened=reopen(id);form=opened.editor;
 expect(form.active.map((x:any)=>[x.municipalityCode,x.category,x.basis])).toEqual(drafts().map(x=>[x.municipalityCode,x.category,x.basis]));
 expect(form.contentRevision).toBe(1);expect(form.retired).toEqual([]);
 const [a,b,c]=form.active;const originalId=a.saved.associationId;
 clock=200;
 const intent=requestFor(opened.gang,[{...a,category:'REUNION',basis:'Revised synthetic foundation',state:'MODIFIED'},c],[b]);
 const result=await PandillasService.saveGang({...general(),id,nombre:'Synthetic Alpha edited'},'untrusted',intent);prepared(result);
 form=null;const final=reopen(id);form=final.editor;
 expect(final.gang.nombre).toBe('Synthetic Alpha edited');expect(final.gang.zonaInfluencia).toBe('Historical fixture');
 expect(form.active).toHaveLength(2);expect(form.retired).toHaveLength(1);expect(form.contentRevision).toBe(2);
 expect(form.active[0]).toMatchObject({category:'REUNION',basis:'Revised synthetic foundation',saved:{associationId:originalId,contentRevision:1}});
 expect(form.retired[0].associationId).toBe(b.saved.associationId);
 expect(audits()).toHaveLength(2);expect(audits()[1].differences.map((x:any)=>x.action)).toEqual(['MODIFY','RETIRE']);
 expect(audits()[1].history.map((x:any)=>x.previous.associationId)).toEqual([a.saved.associationId,b.saved.associationId]);
 for(const association of final.gang[field]!.items)expect(association).toMatchObject({masterGangId:id,reviewStatus:'PENDING',provenance:{datasetAccreditationStatus:'UNACCREDITED'},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED',reportEligibility:'BLOCKED'});
 expect(spy).toHaveBeenCalledTimes(2);expect(deps.authorize).toHaveBeenCalledWith(expect.objectContaining({action:'WRITE',projectId:'synthetic-project'}));
});

test('gang without associations and legacy-only editing retain the original institutional path',async()=>{
 inject();const id=await PandillasService.saveGang(general(),'fixture');expect(typeof id).toBe('string');
 expect(reopen(id).editor.active).toEqual([]);expect(records.get('pandillas/'+id)).not.toHaveProperty(field);
 await PandillasService.saveGang({...general('Legacy edited'),id},'fixture');expect(reopen(id).gang.nombre).toBe('Legacy edited');expect(deps.catalog!.resolveSettlement).not.toHaveBeenCalled();
});
test('legacy-only edit preserves existing associations exactly',async()=>{inject();const id=await create(),before=structuredClone(records.get('pandillas/'+id)[field]);await PandillasService.saveGang({...general('Only legacy changed'),id},'fixture');expect(reopen(id).gang[field]).toEqual(before);});
test('two gangs and reset hydration never share association identity or mutable editor state',async()=>{
 inject();const a=await create('Synthetic Alpha'),b=await create('Synthetic Beta',[drafts()[1]]);
 const first=reopen(a),second=reopen(b);expect(first.editor.active).toHaveLength(3);expect(second.editor.active).toHaveLength(1);
 expect(second.gang[field]!.items.every(x=>x.masterGangId===b)).toBe(true);
 expect(new Set([...first.gang[field]!.items,...second.gang[field]!.items].map(x=>x.associationId)).size).toBe(4);
 first.editor.active[0].basis='Unsaved local edit';expect(reopen(a).editor.active[0].basis).toBe('Synthetic document A');expect(ui.hydrateNominalTerritoryEditor(null).active).toEqual([]);
});
test('same settlement with distinct categories and foundations is allowed',async()=>{inject();const a=drafts()[0],id=await create('Synthetic multi-category',[a,{...a,category:'REUNION',basis:'Independent documentary foundation'}]);expect(reopen(id).editor.active.map((x:any)=>x.category)).toEqual(['ORIGEN','REUNION']);});
test('exact active duplicates are rejected without partial state',async()=>{inject();const before=records.entries();await expect(create('Duplicate fixture',[drafts()[0],drafts()[0]])).rejects.toThrow();expect(records.entries()).toEqual(before);});
test('canonical DCAH failure blocks before transaction',async()=>{inject();(deps.catalog!.resolveSettlement as jest.Mock).mockResolvedValue({status:'NOT_FOUND'});const before=records.entries();await expect(create()).rejects.toThrow('DCAH');expect(records.entries()).toEqual(before);});
test('WRITE denial blocks canonical acquisition and all writes',async()=>{inject();(deps.authorize as jest.Mock).mockResolvedValue({allowed:false});const before=records.entries();await expect(create()).rejects.toThrow('ACCESS_DENIED');expect(deps.catalog!.resolveSettlement).not.toHaveBeenCalled();expect(records.entries()).toEqual(before);});
test.each(['expectedUpdatedAt','expectedContentRevision'])('stale %s fails with unchanged committed state',async key=>{
 inject();const id=await create(),{gang,editor}=reopen(id),intent=requestFor(gang,[{...editor.active[0],state:'MODIFIED',basis:'Changed foundation'},...editor.active.slice(1)]);
 (intent as any)[key]=0;const before=records.entries();await expect(PandillasService.saveGang({...general(),id},'fixture',intent)).rejects.toThrow('VERSION_CONFLICT');expect(records.entries()).toEqual(before);
});
test('audit error rolls back gang, associations and general fields together',async()=>{
 inject();const id=await create(),{gang,editor}=reopen(id),before=records.entries();clock=200;records.failWrite('audit_logs/');
 await expect(PandillasService.saveGang({...general('Must not persist'),id},'fixture',requestFor(gang,[{...editor.active[0],state:'MODIFIED',basis:'Must not persist'},...editor.active.slice(1)]))).rejects.toThrow();expect(records.entries()).toEqual(before);
});
test('executor retries the same prepared callback with stable IDs, no repeated acquisition and one audit',async()=>{
 inject();let acquisition=0;runner={doc:records.db.doc.bind(records.db),runTransaction:async(work:any)=>{
 acquisition=(deps.catalog!.resolveSettlement as jest.Mock).mock.calls.length;const before=records.entries();records.failCommit(true);await expect(records.db.runTransaction(work)).rejects.toThrow();expect(records.entries()).toEqual(before);records.failCommit(false);return records.db.runTransaction(work);
 }};const id=await create();expect(reopen(id).editor.active).toHaveLength(3);expect(audits()).toHaveLength(1);expect(deps.catalog!.resolveSettlement).toHaveBeenCalledTimes(acquisition);
});
test('retired historical associations survive subsequent edit and reopen',async()=>{
 inject();const id=await create();let opened=reopen(id);clock=200;
 await PandillasService.saveGang({...general(),id},'fixture',requestFor(opened.gang,opened.editor.active.slice(1),[opened.editor.active[0]]));
 opened=reopen(id);const retired=structuredClone(opened.editor.retired);clock=300;
 await PandillasService.saveGang({...general(),id},'fixture',requestFor(opened.gang,[{...opened.editor.active[0],state:'MODIFIED',basis:'Third revision'},opened.editor.active[1]]));
 expect(reopen(id).editor.retired).toEqual(retired);expect(reopen(id).editor.contentRevision).toBe(3);expect(audits()).toHaveLength(3);
});
test('uninjected productive service/action/boundary remains blocked: PARTIAL_PASS — PRODUCTIVE_PATH_BLOCKED',async()=>{
 const before=records.entries();await expect(PandillasService.saveGang(general(),'fixture',ui.buildNominalTerritoryRequest(drafts(),[],null,0))).rejects.toThrow('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');expect(records.entries()).toEqual(before);expect(deps.identity).not.toHaveBeenCalled();
});
