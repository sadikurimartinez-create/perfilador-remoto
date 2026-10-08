jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/services/institutionalSessionIdentityService',()=>({resolveInstitutionalSessionIdentity:jest.fn()}));
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
import {mutateInstitutionalGang,prepareNominalTerritoryRevision,prepareAuthorizedNominalTerritory,prepareNominalTerritoryTransaction,prepareNominalTerritoryCreation} from '../src/services/institutionalGangBoundary';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {resolveInstitutionalSessionIdentity} from '../src/services/institutionalSessionIdentityService';
import * as dcahCatalog from '../src/services/pandillasDcahCatalogService';
import {getPool} from '../src/lib/db';
import {NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,type PendingNominalAssociation} from '../src/types/pandillasInfluenceZones';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
const field='asociacionesTerritorialesNominalesPendientes';
const item=():PendingNominalAssociation=>({
 associationId:'association-fixture',masterGangId:'gang-fixture',municipalityCode:'001',cvegeo:'0100100010001',
 settlementName:'Example',originalSettlementType:'COLONIA',categoryCode:'ORIGEN',operatorDocumentaryBasis:'Fixture basis',
 reviewStatus:'PENDING',lifecycleStatus:'ACTIVE',createdAt:1,createdBy:'actor-fixture',updatedAt:1,updatedBy:'actor-fixture',contentRevision:0,
 declaredSource:{product:'DCAH',relation:'public.dcah_asentamientos_2025_ags'},
 provenance:{datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',nominalEvidence:'Fixture',limitations:'Unaccredited'},
 visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',reportEligibility:'BLOCKED',
});
const collection=(items=[item()])=>({schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:0,items});
const context=()=>({masterGangId:'gang-fixture',previous:collection(),proposed:collection(),actualUpdatedAt:10,expectedUpdatedAt:10,expectedContentRevision:0,actorInstitutionalUserId:'actor-server',now:20,reason:'Fixture edit',auditCorrelationId:'audit-fixture'});
beforeEach(()=>{jest.clearAllMocks();(authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:true,actor:{username:'fixture-user',institutionalUserId:'actor-server'}});});
test.each([undefined,collection(),null,[]])('productive route rejects every explicit territorial payload %j',async value=>{
 await expect(mutateInstitutionalGang('fixture-session',{operation:'SAVE',projectId:'project-fixture',id:'gang-fixture',data:{projectId:'project-fixture',[field]:value}})).rejects.toThrow('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
 expect(authorizeInstitutionalProjectAccess).not.toHaveBeenCalled();expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
});
test('legacy omission preserves territory exactly without changing policy for other fields',async()=>{
 const oldTerritory={...collection(),unknownHistoricalMetadata:'preserve'};
 const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},'pandillas/gang-fixture':{projectId:'project-fixture',updatedAt:10,[field]:oldTerritory,legacyUnknown:'old'}});
 await mutateInstitutionalGang('fixture-session',{operation:'SAVE',projectId:'project-fixture',id:'gang-fixture',data:{projectId:'project-fixture',nombre:'Example',zonaInfluencia:'Legacy',coloniasAsociadas:['Example'],municipiosAsociados:['Example']}},{database:()=>fixture.db as any});
 expect(fixture.get('pandillas/gang-fixture')[field]).toEqual(oldTerritory);
 expect(fixture.get('pandillas/gang-fixture')).toMatchObject({nombre:'Example',zonaInfluencia:'Legacy',coloniasAsociadas:['Example'],municipiosAsociados:['Example']});
 expect(authorizeInstitutionalProjectAccess).toHaveBeenCalledWith({sessionToken:'fixture-session',projectId:'project-fixture',action:'WRITE'});
});
test('denied legacy write cannot preserve through bypass',async()=>{
 (authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:false});
 await expect(mutateInstitutionalGang('fixture',{operation:'SAVE',projectId:'project-fixture',data:{projectId:'project-fixture'}})).rejects.toThrow('GANG_ACCESS_DENIED');
 expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
});
test('isolated add assigns server identity, actor, time and prepares minimal diff',()=>{
 const input={...context(),previous:undefined,proposed:collection()};
 const result=prepareNominalTerritoryRevision(input);
 expect(result.collection.items[0]).toMatchObject({createdBy:'actor-server',updatedBy:'actor-server',createdAt:20,updatedAt:20,reviewStatus:'PENDING',analysisEligibility:'BLOCKED'});
 expect(result.collection.items[0].associationId).not.toBe(item().associationId);
 expect(result.differences[0]).toMatchObject({action:'ADD',previousRevision:null,nextRevision:0});
 expect(result).toMatchObject({writesPerformed:0,activation:'BLOCKED'});
 expect(getInstitutionalAdminDb).not.toHaveBeenCalled();expect(authorizeInstitutionalProjectAccess).not.toHaveBeenCalled();
});
test('isolated unchanged preparation has no diff and no revision increment',()=>{
 const input=context(),before=structuredClone(input);
 const result=prepareNominalTerritoryRevision(input);
 expect(result.differences).toEqual([]);expect(result.collection.contentRevision).toBe(0);expect(input).toEqual(before);
});
test('modify and retire preserve previous snapshot and server audit context',()=>{
 const input=context();
 input.proposed.items=[{...item(),contentRevision:1,operatorDocumentaryBasis:'Updated'}];
 const modified=prepareNominalTerritoryRevision(input);
 expect(modified.differences[0].action).toBe('MODIFY');expect(modified.history[0].previous).toEqual(item());
 expect(modified.history[0]).toMatchObject({actorInstitutionalUserId:'actor-server',auditCorrelationId:'audit-fixture',reason:'Fixture edit'});
 const retirement={...item(),contentRevision:1,lifecycleStatus:'RETIRED' as const,updatedAt:2,retirement:{retiredAt:2,retiredBy:'actor-fixture',reason:'Request'}};
 const retired=prepareNominalTerritoryRevision({...context(),proposed:collection([retirement])});
 expect(retired.differences[0].action).toBe('RETIRE');
 expect(retired.collection.items[0].retirement).toEqual({retiredAt:20,retiredBy:'actor-server',reason:'Fixture edit'});
 expect(retired.history[0].previous.lifecycleStatus).toBe('ACTIVE');
});
test.each([{expectedUpdatedAt:9},{expectedContentRevision:1}])('conflict fails without any DB operation %j',patch=>{
 expect(()=>prepareNominalTerritoryRevision({...context(),...patch})).toThrow('NOMINAL_TERRITORY_VERSION_CONFLICT');
 expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
});
test('omission cannot delete historical association',()=>{
 expect(()=>prepareNominalTerritoryRevision({...context(),proposed:collection([])})).toThrow('NOMINAL_TERRITORY_HISTORY_REMOVAL_FORBIDDEN');
});
test.each([{masterGangId:'other'},{reviewStatus:'APPROVED'},{analysisEligibility:'APPROVED'},{municipalityCode:'002'}])('rejects incongruent or approved fields %j',patch=>{
 expect(()=>prepareNominalTerritoryRevision({...context(),proposed:collection([{...item(),...patch} as PendingNominalAssociation])})).toThrow();
});
test('active duplicates are rejected before ID regeneration',()=>{
 expect(()=>prepareNominalTerritoryRevision({...context(),proposed:collection([item(),{...item(),associationId:'second'}])})).toThrow('NOMINAL_ASSOCIATION_ACTIVE_DUPLICATE');
});

describe('authorized isolated canonical preparation',()=>{
 const request=()=>({custodyProjectId:'project-fixture',masterGangId:'gang-fixture',expectedUpdatedAt:10,expectedContentRevision:0,reason:'Fixture edit',changes:[{action:'ADD' as const,cvegeo:'0100100010002',municipalityCode:'001',categoryCode:'ORIGEN' as const,operatorDocumentaryBasis:'Document fixture'}]});
 const dependencies=()=>({identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:jest.fn().mockResolvedValue({projectId:'project-fixture',updatedAt:10,[field]:collection()}),now:()=>20,catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}});
 test('ordered identity/write/read/canonical preparation leaves MASTER unchanged',async()=>{
  const deps=dependencies(),before=structuredClone(await deps.readGang());deps.readGang.mockClear();
  const result=await prepareAuthorizedNominalTerritory('fixture',request(),deps);
  expect(result.status).toBe('VALIDATED');
  if(result.status==='VALIDATED') {expect(result.preparation).toMatchObject({activation:'BLOCKED',writesPerformed:0});expect(result.preparation.differences[0].action).toBe('ADD');expect(result.preparation.collection.items[1]).toMatchObject({settlementName:'Canonical',createdBy:'actor-server',reviewStatus:'PENDING'});expect(result.preparation.collection.items[0]).toEqual(item());}
  expect(await deps.readGang()).toEqual(before);
  expect(deps.identity.mock.invocationCallOrder[0]).toBeLessThan(deps.authorize.mock.invocationCallOrder[0]);
  expect(deps.authorize.mock.invocationCallOrder[0]).toBeLessThan(deps.readGang.mock.invocationCallOrder[0]);
  expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 });
 test('WRITE denial prevents read and catalog',async()=>{const deps=dependencies();deps.authorize.mockResolvedValue({allowed:false} as any);await expect(prepareAuthorizedNominalTerritory('fixture',request(),deps)).rejects.toThrow('GANG_ACCESS_DENIED');expect(deps.readGang).not.toHaveBeenCalled();expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test.each([{expectedUpdatedAt:9},{expectedContentRevision:2}])('stale snapshot %j prevents catalog',async patch=>{const deps=dependencies();await expect(prepareAuthorizedNominalTerritory('fixture',{...request(),...patch},deps)).rejects.toThrow('VERSION_CONFLICT');expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test('false administrative metadata is rejected',async()=>{const deps=dependencies(),req=request();Object.assign(req.changes[0],{createdBy:'fake'});await expect(prepareAuthorizedNominalTerritory('fixture',req,deps)).rejects.toThrow('NOMINAL_REQUEST_INVALID');expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test('municipal contradiction fails closed',async()=>{const deps=dependencies();deps.catalog.resolveSettlement.mockResolvedValue({status:'INVALID_REFERENCE'} as any);await expect(prepareAuthorizedNominalTerritory('fixture',request(),deps)).rejects.toThrow('NOMINAL_DCAH_VALIDATION_FAILED');});
 test('catalog exception is sanitized',async()=>{const deps=dependencies();deps.catalog.resolveSettlement.mockRejectedValue(new Error('internal SQL detail'));await expect(prepareAuthorizedNominalTerritory('fixture',request(),deps)).rejects.toThrow('NOMINAL_DCAH_VALIDATION_FAILED');});
 test('duplicate active additions rejected without write',async()=>{const deps=dependencies(),req=request();req.changes.push({...req.changes[0]});expect((await prepareAuthorizedNominalTerritory('fixture',req,deps)).status).toBe('INVALID_REQUEST');expect(getInstitutionalAdminDb).not.toHaveBeenCalled();});
 test('retirement preserves history and does not resolve retired reference',async()=>{const deps=dependencies();const result=await prepareAuthorizedNominalTerritory('fixture',{...request(),changes:[{action:'RETIRE',associationId:item().associationId}]},deps);expect(result.status).toBe('VALIDATED');if(result.status==='VALIDATED'){expect(result.preparation.differences[0].action).toBe('RETIRE');expect(result.preparation.history[0].previous).toEqual(item());}expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test('omitted changes preserve all associations',async()=>{const deps=dependencies();const result=await prepareAuthorizedNominalTerritory('fixture',{...request(),changes:[]},deps);expect(result.status).toBe('VALIDATED');if(result.status==='VALIDATED'){expect(result.preparation.differences).toEqual([]);expect(result.preparation.collection).toEqual(collection());}});
});

test('authorized modification prepares canonical diff and audit snapshot',async()=>{
 const old=collection();
 const result=await prepareAuthorizedNominalTerritory('fixture',{custodyProjectId:'project-fixture',masterGangId:'gang-fixture',expectedUpdatedAt:10,expectedContentRevision:0,reason:'Document update',changes:[{action:'MODIFY',associationId:item().associationId,cvegeo:item().cvegeo,municipalityCode:'001',categoryCode:'REUNION',operatorDocumentaryBasis:'New basis'}]}, {
 identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:async()=>({projectId:'project-fixture',updatedAt:10,[field]:old}),now:()=>20,
 catalog:{resolveSettlement:jest.fn().mockResolvedValue({status:'RESOLVED',value:{cvegeo:item().cvegeo,municipalityCode:'001',name:'Canonical',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}})}});
 expect(result.status).toBe('VALIDATED');
 if(result.status==='VALIDATED'){expect(result.preparation.differences[0].action).toBe('MODIFY');expect(result.preparation.history[0].previous).toEqual(item());expect(result.preparation.collection.items[0]).toMatchObject({contentRevision:1,updatedBy:'actor-server',categoryCode:'REUNION',settlementName:'Canonical'});}
 expect(old).toEqual(collection());expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
});

describe('isolated transaction plan',()=>{
 const req=()=>({custodyProjectId:'project-fixture',masterGangId:'gang-fixture',expectedUpdatedAt:10,expectedContentRevision:0,reason:'Fixture transaction',changes:[{action:'ADD' as const,cvegeo:'0100100010002',municipalityCode:'001',categoryCode:'ORIGEN' as const,operatorDocumentaryBasis:'Basis'}]});
 const setup=()=>{
  const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},'pandillas/gang-fixture':{projectId:'project-fixture',updatedAt:10,nombre:'Legacy',zonaInfluencia:'Historical',[field]:collection()}});
  const catalog={resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))};
  const deps={identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:async()=>fixture.get('pandillas/gang-fixture'),catalog,now:()=>20};
  return {fixture,deps};
 };
 const apply=async(plan:any,fixture:ReturnType<typeof adminFixture>)=>fixture.db.runTransaction((tx:any)=>plan.apply(tx,Object.fromEntries(Object.entries(plan.referencePaths).map(([key,path])=>[key,fixture.db.doc(path)]))));
 test('atomic add preserves definitive MASTER identity and legacy fields; preparation alone writes nothing',async()=>{
  const {fixture,deps}=setup(),before=fixture.entries();const plan=await prepareNominalTerritoryTransaction('fixture',req(),deps);
  expect(plan.status).toBe('PREPARED');expect(fixture.entries()).toEqual(before);await apply(plan,fixture);
  const saved=fixture.get('pandillas/gang-fixture');expect(saved).toMatchObject({nombre:'Legacy',zonaInfluencia:'Historical',projectId:'project-fixture',updatedAt:20});
  expect(saved[field].items[0]).toEqual(item());expect(saved[field].items[1]).toMatchObject({masterGangId:'gang-fixture',reviewStatus:'PENDING',analysisEligibility:'BLOCKED'});
  const audits=fixture.entries().filter(([path])=>path.startsWith('audit_logs/'));expect(audits).toHaveLength(1);expect(audits[0][1].differences[0].action).toBe('ADD');
  expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 });
 test.each(['updatedAt','revision','territory','custody','missing','legacy'])('concurrent %s fails without partial writes',async mode=>{
  const {fixture,deps}=setup(),plan=await prepareNominalTerritoryTransaction('fixture',req(),deps),old=fixture.get('pandillas/gang-fixture');
  if(mode==='legacy') old.nombre='Concurrent legacy';if(mode==='updatedAt') old.updatedAt=11;if(mode==='revision') old[field].contentRevision=1;if(mode==='territory') old[field].items[0].operatorDocumentaryBasis='Concurrent';if(mode==='custody') old.projectId='other';
  if(mode==='missing') fixture.seed('pandillas/gang-fixture',undefined);else fixture.seed('pandillas/gang-fixture',old);
  const before=fixture.entries();await expect(apply(plan,fixture)).rejects.toThrow();expect(fixture.entries()).toEqual(before);
 });
 test('audit failure rolls back territorial write',async()=>{const {fixture,deps}=setup(),plan=await prepareNominalTerritoryTransaction('fixture',req(),deps),before=fixture.entries();fixture.failWrite('audit_logs/');await expect(apply(plan,fixture)).rejects.toThrow();expect(fixture.entries()).toEqual(before);});
 test('retry reuses prepared IDs, timestamps, audit and canonical acquisition',async()=>{
  const {fixture,deps}=setup(),plan=await prepareNominalTerritoryTransaction('fixture',req(),deps);const calls=deps.catalog.resolveSettlement.mock.calls.length;
  fixture.failCommit(true);await expect(apply(plan,fixture)).rejects.toThrow();fixture.failCommit(false);await apply(plan,fixture);
  expect(deps.catalog.resolveSettlement).toHaveBeenCalledTimes(calls);expect(fixture.entries().filter(([path])=>path.startsWith('audit_logs/'))).toHaveLength(1);
  await expect(apply(plan,fixture)).rejects.toThrow('VERSION_CONFLICT');
 });
 test.each(['MODIFY','RETIRE'] as const)('atomic %s preserves prior history',async action=>{
  const {fixture,deps}=setup();const changes=action==='RETIRE'?[{action,associationId:item().associationId}]:[{...req().changes[0],action,associationId:item().associationId,cvegeo:item().cvegeo}];
  const plan=await prepareNominalTerritoryTransaction('fixture',{...req(),changes},deps);await apply(plan,fixture);
  const audit=fixture.entries().find(([path])=>path.startsWith('audit_logs/'))![1];expect(audit.differences[0].action).toBe(action);expect(audit.history[0].previous).toEqual(item());
  if(action==='RETIRE')expect(fixture.get('pandillas/gang-fixture')[field].items[0].retirement).toMatchObject({retiredBy:'actor-server',reason:'Fixture transaction'});
 });
 test('stale preparation rejected before transaction or catalog',async()=>{const {fixture,deps}=setup(),before=fixture.entries();await expect(prepareNominalTerritoryTransaction('fixture',{...req(),expectedContentRevision:3},deps)).rejects.toThrow('VERSION_CONFLICT');expect(fixture.entries()).toEqual(before);expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test('no changes schedules no writes',async()=>{const {fixture,deps}=setup(),before=fixture.entries();const plan=await prepareNominalTerritoryTransaction('fixture',{...req(),changes:[]},deps);expect(await apply(plan,fixture)).toEqual({writesPrepared:0});expect(fixture.entries()).toEqual(before);});
});

describe('isolated atomic MASTER creation',()=>{
 const request=()=>({custodyProjectId:'project-fixture',data:{nombre:'Synthetic gang',zonaInfluencia:'Legacy',coloniasAsociadas:['Historical']},reason:'Synthetic creation',changes:[
  {action:'ADD' as const,cvegeo:'0100100010002',municipalityCode:'001',categoryCode:'ORIGEN' as const,operatorDocumentaryBasis:'Basis one'},
  {action:'ADD' as const,cvegeo:'0100500010001',municipalityCode:'005',categoryCode:'REUNION' as const,operatorDocumentaryBasis:'Basis two'},
 ]});
 const setup=()=>({identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server',username:'server-user',role:'USER'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),now:()=>20,catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical '+ref.municipalityCode,originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}});
 const fixture=()=>adminFixture({'projects/project-fixture':{estado:'ABIERTO'}});
 const apply=async(plan:any,db:any)=>db.runTransaction((tx:any)=>plan.apply(tx,Object.fromEntries(Object.entries(plan.referencePaths).map(([key,path])=>[key,db.doc(path)]))));
 afterEach(()=>expect(getInstitutionalAdminDb).not.toHaveBeenCalled());
 test('definitive server ID, multiple municipalities and atomic audit',async()=>{
  const deps=setup(),records=fixture(),before=records.entries(),plan=await prepareNominalTerritoryCreation('session',request(),deps);
  expect(plan.status).toBe('PREPARED');expect(records.entries()).toEqual(before);
  if(plan.status!=='PREPARED')throw new Error('expected preparation');
  expect(plan.masterGangId).toMatch(/^[a-f0-9-]{36}$/);await apply(plan,records.db);
  const saved=records.get(plan.referencePaths.gang),audit=records.get(plan.referencePaths.audit);
  expect(saved).toMatchObject({nombre:'Synthetic gang',zonaInfluencia:'Legacy',coloniasAsociadas:['Historical'],projectId:'project-fixture',createdBy:'server-user',updatedBy:'server-user',createdAt:20});
  expect(saved[field].items).toHaveLength(2);expect(saved[field].items.map((x:any)=>x.municipalityCode)).toEqual(['001','005']);
  for(const association of saved[field].items)expect(association).toMatchObject({masterGangId:plan.masterGangId,reviewStatus:'PENDING',provenance:{datasetAccreditationStatus:'UNACCREDITED'},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED',reportEligibility:'BLOCKED'});
  expect(audit).toMatchObject({entityId:plan.masterGangId,actorInstitutionalUserId:'actor-server',action:'GANG_SAVE'});expect(audit.differences.map((x:any)=>x.action)).toEqual(['ADD','ADD']);expect(records.entries()).toHaveLength(3);
 });
 test.each(['id','projectId','createdBy','updatedAt',field])('client cannot supply administrative field %s',async key=>{const deps=setup(),req=request();Object.assign(req.data,{[key]:'fake'});await expect(prepareNominalTerritoryCreation('session',req,deps)).rejects.toThrow('NOMINAL_CREATE_INPUT_INVALID');expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test('client cannot supply root MASTER ID',async()=>{const deps=setup();await expect(prepareNominalTerritoryCreation('session',{...request(),masterGangId:'client-id'} as any,deps)).rejects.toThrow('NOMINAL_CREATE_INPUT_INVALID');});
 test('WRITE denial prevents DCAH acquisition',async()=>{const deps=setup();deps.authorize.mockResolvedValue({allowed:false} as any);await expect(prepareNominalTerritoryCreation('session',request(),deps)).rejects.toThrow('GANG_ACCESS_DENIED');expect(deps.catalog.resolveSettlement).not.toHaveBeenCalled();});
 test('DCAH failure cannot prepare a transaction or mutate records',async()=>{const deps=setup(),records=fixture(),before=records.entries();deps.catalog.resolveSettlement.mockResolvedValue({status:'NOT_FOUND'} as any);await expect(prepareNominalTerritoryCreation('session',request(),deps)).rejects.toThrow('NOMINAL_DCAH_VALIDATION_FAILED');expect(records.entries()).toEqual(before);});
 test('ID collision fails before any writes',async()=>{const records=fixture(),plan=await prepareNominalTerritoryCreation('session',request(),setup());if(plan.status!=='PREPARED')throw new Error('plan');records.seed(plan.referencePaths.gang,{nombre:'Existing'});const before=records.entries();await expect(apply(plan,records.db)).rejects.toThrow('GANG_IDENTITY_COLLISION');expect(records.entries()).toEqual(before);});
 test('audit error rolls back entire creation',async()=>{const records=fixture(),before=records.entries(),plan=await prepareNominalTerritoryCreation('session',request(),setup());records.failWrite('audit_logs/');await expect(apply(plan,records.db)).rejects.toThrow();expect(records.entries()).toEqual(before);});
 test('retry retains IDs and acquisition; committed repetition collides without duplicates',async()=>{const records=fixture(),deps=setup(),plan=await prepareNominalTerritoryCreation('session',request(),deps);const calls=deps.catalog.resolveSettlement.mock.calls.length;records.failCommit(true);await expect(apply(plan,records.db)).rejects.toThrow();expect(records.entries()).toHaveLength(1);records.failCommit(false);await apply(plan,records.db);const before=records.entries();await expect(apply(plan,records.db)).rejects.toThrow('GANG_IDENTITY_COLLISION');expect(records.entries()).toEqual(before);expect(deps.catalog.resolveSettlement).toHaveBeenCalledTimes(calls);});
 test('archived project blocks atomic creation',async()=>{const records=fixture(),plan=await prepareNominalTerritoryCreation('session',request(),setup());records.seed('projects/project-fixture',{estado:'ARCHIVADO'});const before=records.entries();await expect(apply(plan,records.db)).rejects.toThrow('GANG_PROJECT_UNAVAILABLE');expect(records.entries()).toEqual(before);});
});

describe('internal executor through the existing MASTER boundary (mock transactions only)',()=>{
 const setup=(editing=true)=>{
  const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},...(editing?{'pandillas/gang-fixture':{projectId:'project-fixture',updatedAt:10,nombre:'Legacy',zonaInfluencia:'Historical',unknownLegacy:{keep:true},[field]:collection()}}:{})});
  const deps={identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server',username:'server-user'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:async()=>fixture.get('pandillas/gang-fixture'),now:()=>20,
   catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}};
  const input={operation:'SAVE' as const,projectId:'project-fixture',...(editing?{id:'gang-fixture'}:{}),data:{projectId:'project-fixture',nombre:'Edited'},territoryRequest:{expectedUpdatedAt:editing?10:null,expectedContentRevision:0,changes:[{action:'ADD' as const,cvegeo:'0100100010002',municipalityCode:'001',categoryCode:'ORIGEN' as const,operatorDocumentaryBasis:'Independent basis'}]}};
  const run=(runner=fixture.db)=>mutateInstitutionalGang('fixture',input,{nominalSimulation:deps,nominalTransactionSimulation:runner});
  return {fixture,deps,input,run};
 };
 afterEach(()=>expect(getInstitutionalAdminDb).not.toHaveBeenCalled());
 test.each([false,true])('executor integrates create/edit=%s and audit atomically without returning callbacks',async editing=>{
  const {fixture,run}=setup(editing);const result=await run();if(typeof result==='string')throw new Error('expected DTO');
  const saved=fixture.get('pandillas/'+result.masterGangId),audits=fixture.entries().filter(([p])=>p.startsWith('audit_logs/'));
  expect(saved).toMatchObject({nombre:'Edited',projectId:'project-fixture',updatedAt:20});
  expect(saved[field].items).toHaveLength(editing?2:1);expect(audits).toHaveLength(1);
  expect(audits[0][1]).toMatchObject({entityId:result.masterGangId,nextRevision:1,differences:[expect.objectContaining({action:'ADD'})]});
  expect(saved[field].items.at(-1)).toMatchObject({masterGangId:result.masterGangId,reviewStatus:'PENDING',analysisEligibility:'BLOCKED'});
  if(editing)expect(saved).toMatchObject({zonaInfluencia:'Historical',unknownLegacy:{keep:true}});
  expect(JSON.parse(JSON.stringify(result))).toEqual(result);expect(result).not.toHaveProperty('apply');expect(result).not.toHaveProperty('referencePaths');
  expect(result).toMatchObject({activation:'BLOCKED',writesPerformed:0}); // zero institutional writes, only mock state changed
 });
 test.each(['MODIFY','RETIRE'] as const)('executor applies %s with previous revision and traceable history',async action=>{
  const {fixture,input,run}=setup();input.territoryRequest.changes=(action==='RETIRE'?[{action,associationId:item().associationId}]:[{action,associationId:item().associationId,cvegeo:item().cvegeo,municipalityCode:'001',categoryCode:'REUNION',operatorDocumentaryBasis:'Changed basis'}]) as any;
  await run();const saved=fixture.get('pandillas/gang-fixture')[field].items[0],audit=fixture.entries().find(([p])=>p.startsWith('audit_logs/'))![1];
  expect(saved.contentRevision).toBe(1);expect(audit.history[0].previous).toEqual(item());expect(audit.differences[0].action).toBe(action);
  if(action==='MODIFY')expect(saved).toMatchObject({categoryCode:'REUNION',operatorDocumentaryBasis:'Changed basis',settlementName:'Canonical'});
  else expect(saved).toMatchObject({lifecycleStatus:'RETIRED',retirement:{retiredBy:'actor-server'}});
 });
 test.each(['snapshot','revision','custody'])('executor aborts concurrent %s before all writes',async mode=>{
  const {fixture,run}=setup();const runner={doc:fixture.db.doc.bind(fixture.db),runTransaction:async(work:any)=>{
   const old=fixture.get('pandillas/gang-fixture');if(mode==='snapshot')old.nombre='Concurrent';if(mode==='revision')old[field].contentRevision++;if(mode==='custody')old.projectId='other-project';fixture.seed('pandillas/gang-fixture',old);
   const before=fixture.entries();try{return await fixture.db.runTransaction(work);}finally{expect(fixture.entries()).toEqual(before);}
  }};await expect(run(runner)).rejects.toThrow();
 });
 test.each([false,true])('audit failure rolls back whole create/edit=%s including general fields',async editing=>{
  const {fixture,run}=setup(editing),before=fixture.entries();fixture.failWrite('audit_logs/');await expect(run()).rejects.toThrow();expect(fixture.entries()).toEqual(before);
 });
 test.each([false,true])('retry of same prepared transaction is idempotent create/edit=%s',async editing=>{
  const {fixture,deps,run}=setup(editing);let firstCalls=0;
  const runner={doc:fixture.db.doc.bind(fixture.db),runTransaction:async(work:any)=>{
   firstCalls=deps.catalog.resolveSettlement.mock.calls.length;fixture.failCommit(true);
   const before=fixture.entries();await expect(fixture.db.runTransaction(work)).rejects.toThrow();expect(fixture.entries()).toEqual(before);
   fixture.failCommit(false);return fixture.db.runTransaction(work);
  }};
  await run(runner);expect(deps.catalog.resolveSettlement).toHaveBeenCalledTimes(firstCalls);
  expect(fixture.entries().filter(([p])=>p.startsWith('audit_logs/'))).toHaveLength(1);
  expect(fixture.entries().filter(([p])=>p.startsWith('pandillas/'))).toHaveLength(1);
  expect(deps.identity).toHaveBeenCalledTimes(1);expect(deps.authorize).toHaveBeenCalledTimes(1);
 });
 test('runner injection alone cannot bypass the productive rejection',async()=>{
  const {fixture,input}=setup(),before=fixture.entries();
  await expect(mutateInstitutionalGang('fixture',input,{nominalTransactionSimulation:fixture.db})).rejects.toThrow('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
  expect(fixture.entries()).toEqual(before);expect(authorizeInstitutionalProjectAccess).not.toHaveBeenCalled();
 });
});

describe('general changes independent of territorial differences',()=>{
 function setup(){
  const original={projectId:'project-fixture',nombre:'Legacy',zonaInfluencia:'Historical',updatedAt:10,unknownLegacy:{keep:true},[field]:collection()};
  const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},'pandillas/gang-fixture':original});
  const deps={identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server',username:'server-user'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:async()=>fixture.get('pandillas/gang-fixture'),now:()=>20,catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Canonical',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}};
  const input={operation:'SAVE' as const,projectId:'project-fixture',id:'gang-fixture',data:{projectId:'project-fixture',nombre:'Legacy'} as Record<string,any>,territoryRequest:{expectedUpdatedAt:10,expectedContentRevision:0,changes:[] as any[]}};
  const run=()=>mutateInstitutionalGang('fixture',input,{nominalSimulation:deps,nominalTransactionSimulation:fixture.db});
  return {fixture,deps,input,run,original};
 }
 afterEach(()=>expect(getInstitutionalAdminDb).not.toHaveBeenCalled());
 test.each([{nombre:'Renamed'},{zonaInfluencia:'Changed historical field',aliasConocidos:'Synthetic alias'}])('general-only patch %j commits without changing territory',async patch=>{
  const {fixture,input,run,original}=setup();Object.assign(input.data,patch);const result=await run();
  const saved=fixture.get('pandillas/gang-fixture');expect(saved).toMatchObject({...patch,updatedAt:20,updatedBy:'actor-server',unknownLegacy:{keep:true}});
  expect(saved[field]).toEqual(original[field]);expect(saved[field].contentRevision).toBe(0);
  const audit=fixture.entries().find(([p])=>p.startsWith('audit_logs/'))![1];expect(audit).toMatchObject({action:'GANG_SAVE',actorInstitutionalUserId:'actor-server',differences:[],history:[],previousRevision:0,nextRevision:0});expect(audit.generalFields.sort()).toEqual(Object.keys(patch).sort());
  if(typeof result==='string')throw new Error('DTO');expect(result.document).toEqual(saved);
 });
 test('mixed change is one atomic revision with general and territorial audit',async()=>{
  const {fixture,input,run}=setup();input.data.nombre='Mixed';input.territoryRequest.changes=[{action:'RETIRE',associationId:item().associationId}];await run();
  const saved=fixture.get('pandillas/gang-fixture'),audit=fixture.entries().find(([p])=>p.startsWith('audit_logs/'))![1];expect(saved.nombre).toBe('Mixed');expect(saved[field].items[0].lifecycleStatus).toBe('RETIRED');expect(saved[field].contentRevision).toBe(1);expect(audit.generalFields).toEqual(['nombre']);expect(audit.differences[0].action).toBe('RETIRE');expect(audit.history[0].previous).toEqual(item());
 });
 test('complete no-op schedules no writes or audit, preserves absent and retired collections, and may repeat',async()=>{
  const {fixture,input,run}=setup();const before=fixture.entries();await run();await run();expect(fixture.entries()).toEqual(before);
  const old=fixture.get('pandillas/gang-fixture');delete old[field];fixture.seed('pandillas/gang-fixture',old);const absent=fixture.entries();await run();expect(fixture.entries()).toEqual(absent);expect(fixture.get('pandillas/gang-fixture')).not.toHaveProperty(field);
 });
 test('general edit preserves retired historical entries exactly',async()=>{
  const {fixture,input,run}=setup();const old=fixture.get('pandillas/gang-fixture');old[field].items.push({...item(),associationId:'retired-fixture',updatedAt:2,lifecycleStatus:'RETIRED',retirement:{retiredAt:2,retiredBy:'actor-fixture',reason:'Historic retirement'}});fixture.seed('pandillas/gang-fixture',old);input.data.nombre='Renamed';await run();expect(fixture.get('pandillas/gang-fixture')[field]).toEqual(old[field]);
 });
 test.each(['timestamp','revision','snapshot'])('stale %s rejects general-only save without partial writes',async mode=>{
  const {fixture,input,run}=setup();input.data.nombre='Not saved';if(mode==='timestamp')input.territoryRequest.expectedUpdatedAt=9;if(mode==='revision')input.territoryRequest.expectedContentRevision=1;
  if(mode==='snapshot'){const read=fixture.db.runTransaction;fixture.db.runTransaction=async(work:any)=>{const old=fixture.get('pandillas/gang-fixture');old.zonaInfluencia='Concurrent';fixture.seed('pandillas/gang-fixture',old);const before=fixture.entries();try{return await read(work);}finally{expect(fixture.entries()).toEqual(before);}};}
  const before=fixture.entries();await expect(run()).rejects.toThrow('VERSION_CONFLICT');if(mode!=='snapshot')expect(fixture.entries()).toEqual(before);
 });
 test('WRITE denial prevents general-only changes',async()=>{const {fixture,input,deps,run}=setup();input.data.nombre='Denied';deps.authorize.mockResolvedValue({allowed:false} as any);const before=fixture.entries();await expect(run()).rejects.toThrow('ACCESS_DENIED');expect(fixture.entries()).toEqual(before);});
 test.each(['audit','commit'])('general-only %s failure rolls back atomically',async mode=>{const {fixture,input,run}=setup();input.data.nombre='Rollback';const before=fixture.entries();if(mode==='audit')fixture.failWrite('audit_logs/');else fixture.failCommit(true);await expect(run()).rejects.toThrow();expect(fixture.entries()).toEqual(before);});
 test('productive empty territorial intent remains blocked',async()=>{const {fixture,input}=setup();input.data.nombre='Blocked';const before=fixture.entries();await expect(mutateInstitutionalGang('fixture',input)).rejects.toThrow('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');expect(fixture.entries()).toEqual(before);expect(getInstitutionalAdminDb).not.toHaveBeenCalled();});
});

describe('snapshot representation regression',()=>{
 const reverse=(value:any):any=>Array.isArray(value)?value.map(reverse):value && typeof value==='object'?Object.fromEntries(Object.entries(value).reverse().map(([key,child])=>[key,reverse(child)])):value;
 test('equivalent property order must not create a concurrency conflict',async()=>{
  const before={projectId:'project-fixture',updatedAt:10,nombre:'Legacy',nested:{a:1,b:2},[field]:collection()};
  const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},'pandillas/gang-fixture':before});
  const plan=await prepareNominalTerritoryTransaction('fixture',{custodyProjectId:'project-fixture',masterGangId:'gang-fixture',expectedUpdatedAt:10,expectedContentRevision:0,reason:'Fixture',changes:[]},{identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:async()=>fixture.get('pandillas/gang-fixture'),now:()=>20,catalog:{resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Example',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))}});
  if(plan.status!=='PREPARED')throw new Error('plan');fixture.seed('pandillas/gang-fixture',reverse(before));
  await expect(fixture.db.runTransaction((tx:any)=>plan.apply(tx,{project:fixture.db.doc(plan.referencePaths.project),gang:fixture.db.doc(plan.referencePaths.gang),audit:fixture.db.doc(plan.referencePaths.audit)}))).resolves.toEqual({writesPrepared:0});
 });
});

describe('canonical Firestore snapshot semantics (no live database)',()=>{
 const {Timestamp}=require('firebase-admin/firestore');
 async function check(before:Record<string,any>,after:Record<string,any>,general:Record<string,unknown>={}){
  const catalog={resolveSettlement:jest.fn().mockImplementation(async(ref:any)=>({status:'RESOLVED',value:{...ref,name:'Example',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}}))};
  const plan=await prepareNominalTerritoryTransaction('fixture',{custodyProjectId:'project-fixture',masterGangId:'gang-fixture',expectedUpdatedAt:10,expectedContentRevision:0,reason:'Snapshot fixture',changes:[]},{identity:jest.fn().mockResolvedValue({institutionalUserId:'actor-server'}),authorize:jest.fn().mockResolvedValue({allowed:true,actor:{institutionalUserId:'actor-server'}}),readGang:async()=>before,catalog,now:()=>20},general);
  if(plan.status!=='PREPARED')throw new Error('plan');
  const tx={get:jest.fn(async(ref:any)=>({exists:true,data:()=>ref.path.startsWith('projects/')?{estado:'ABIERTO'}:after})),set:jest.fn(),create:jest.fn()};
  const refs=Object.fromEntries(Object.entries(plan.referencePaths).map(([key,path])=>[key,{path}])) as any;
  return {plan,tx,apply:()=>plan.apply(tx as any,refs)};
 }
 const base=()=>({projectId:'project-fixture',updatedAt:10,nombre:'Legacy',[field]:collection()});
 afterEach(()=>expect(getInstitutionalAdminDb).not.toHaveBeenCalled());
 test('equal native Timestamps retain nanosecond precision despite structuredClone losing prototypes',async()=>{
  const a={...base(),sourceTime:new Timestamp(100,123456789)},b={...base(),sourceTime:new Timestamp(100,123456789)};
  const {apply,tx}=await check(a,b);expect(await apply()).toEqual({writesPrepared:0});expect(tx.set).not.toHaveBeenCalled();expect(tx.create).not.toHaveBeenCalled();
 });
 test.each(['nanosecond','millisecond','plain-object','date','number','string'])('Timestamp %s difference remains material',async mode=>{
  const timestamp=new Timestamp(100,123456789);const value=mode==='nanosecond'?new Timestamp(100,123456790):mode==='millisecond'?new Timestamp(100,124456789):mode==='plain-object'?{_seconds:100,_nanoseconds:123456789}:mode==='date'?timestamp.toDate():mode==='number'?timestamp.toMillis():timestamp.toDate().toISOString();
  const {apply,tx}=await check({...base(),sourceTime:timestamp},{...base(),sourceTime:value});await expect(apply()).rejects.toThrow('VERSION_CONFLICT');expect(tx.set).not.toHaveBeenCalled();expect(tx.create).not.toHaveBeenCalled();
 });
 test('equivalent native Dates compare by time, without coercing numeric contract dates',async()=>{
  const {apply}=await check({...base(),legacyDate:new Date(1000)},{...base(),legacyDate:new Date(1000)});expect(await apply()).toEqual({writesPrepared:0});
  const numeric=await check({...base(),legacyDate:1000},{...base(),legacyDate:new Date(1000)});await expect(numeric.apply()).rejects.toThrow('VERSION_CONFLICT');
 });
 test.each([null,undefined,'',false,0])('absent optional field differs from explicit %j',async value=>{
  const {apply,tx}=await check(base(),{...base(),optional:value});await expect(apply()).rejects.toThrow('VERSION_CONFLICT');expect(tx.set).not.toHaveBeenCalled();
 });
 test('identical explicit optional undefined is retained and compares equal',async()=>{const {apply}=await check({...base(),optional:undefined},{...base(),optional:undefined});expect(await apply()).toEqual({writesPrepared:0});});
 test.each(['array-order','revision','category','basis','retirement','state','reference'])('material %s change conflicts even if timestamp did not change',async mode=>{
  const before:any={...base(),ordered:['first','second']},after=structuredClone(before);
  if(mode==='array-order')after.ordered.reverse();if(mode==='revision')after[field].contentRevision++;
  const association=after[field].items[0];if(mode==='category')association.categoryCode='REUNION';if(mode==='basis')association.operatorDocumentaryBasis='Changed';
  if(mode==='retirement'){association.lifecycleStatus='RETIRED';association.retirement={retiredAt:1,retiredBy:'actor-fixture',reason:'Changed'};}
  if(mode==='state')association.reviewStatus='APPROVED';if(mode==='reference')association.cvegeo='0100100010002';
  const {apply,tx}=await check(before,after);await expect(apply()).rejects.toThrow('VERSION_CONFLICT');expect(tx.set).not.toHaveBeenCalled();expect(tx.create).not.toHaveBeenCalled();
 });
 test('reordering associations is material because arrays retain order',async()=>{
  const before=base();before[field].items.push({...item(),associationId:'second-fixture',cvegeo:'0100100010002',operatorDocumentaryBasis:'Second basis'});const after=structuredClone(before);after[field].items.reverse();const {apply}=await check(before,after);await expect(apply()).rejects.toThrow('VERSION_CONFLICT');
 });
 test('numeric concurrency timestamp is not coerced from Date or Timestamp',async()=>{
  for(const updatedAt of [new Date(10),Timestamp.fromMillis(10),'10']){
   const {apply}=await check(base(),{...base(),updatedAt});await expect(apply()).rejects.toThrow('VERSION_CONFLICT');
  }
 });
 test('field order cannot invent a general change or territorial history',async()=>{
  const before={...base(),legacyObject:{a:1,b:2}},after={...base(),legacyObject:{b:2,a:1}};
  const {apply,tx}=await check(before,after,{legacyObject:{b:2,a:1}});expect(await apply()).toEqual({writesPrepared:0});expect(tx.create).not.toHaveBeenCalled();
  const input=context();input.proposed.items[0]=Object.fromEntries(Object.entries(input.proposed.items[0]).reverse()) as any;const result=prepareNominalTerritoryRevision(input);expect(result.differences).toEqual([]);expect(result.history).toEqual([]);expect(result.collection.contentRevision).toBe(0);
 });
 test('unsupported class cannot silently serialize as an empty object',async()=>{
  await expect(check({...base(),unknown:new Map([['a',1]])},{...base(),unknown:{}})).rejects.toThrow('NOMINAL_SNAPSHOT_TYPE_UNSUPPORTED');
 });
});

describe('H.19 institutional dependency composition remains preparation-only',()=>{
 const change={action:'ADD' as const,cvegeo:'0100100010002',municipalityCode:'001',categoryCode:'ORIGEN' as const,operatorDocumentaryBasis:'Synthetic documented basis'};
 const request=()=>({custodyProjectId:'project-fixture',masterGangId:'gang-fixture',expectedUpdatedAt:10,expectedContentRevision:0,reason:'Synthetic preparation',changes:[change]});
 function defaults(){
  const order:string[]=[];
  (resolveInstitutionalSessionIdentity as jest.Mock).mockImplementation(async()=>{order.push('identity');return {institutionalUserId:'actor-server',username:'server-user'};});
  (authorizeInstitutionalProjectAccess as jest.Mock).mockImplementation(async()=>{order.push('WRITE');return {allowed:true,actor:{institutionalUserId:'actor-server'}};});
  const catalog={resolveSettlement:jest.fn(async(ref:any)=>{order.push('DCAH');return {status:'RESOLVED',value:{...ref,name:'Canonical fixture',originalSettlementType:'COLONIA',provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'}};})};
  const factory=jest.spyOn(dcahCatalog,'createPandillasDcahCatalogService').mockImplementation(()=>{order.push('catalog factory');return catalog as any;});
  jest.spyOn(Date,'now').mockReturnValue(20);
  return {order,catalog,factory};
 }
 afterEach(()=>{
  expect(getPool).not.toHaveBeenCalled();
  jest.restoreAllMocks();
  (getInstitutionalAdminDb as jest.Mock).mockImplementation(()=>{throw new Error('LIVE_FORBIDDEN');});
 });
 test('creation resolves institutional defaults after identity/WRITE without acquiring Firestore',async()=>{
  const {order,factory}=defaults();
  const plan=await prepareNominalTerritoryCreation('synthetic-session',{custodyProjectId:'project-fixture',data:{nombre:'Synthetic'},reason:'Synthetic creation',changes:[change]});
  expect(plan.status).toBe('PREPARED');if(plan.status!=='PREPARED')throw new Error('PLAN_REQUIRED');
  expect(plan.preview).toMatchObject({activation:'BLOCKED',writesPerformed:0});
  expect(plan.preview.document[field]).toMatchObject({contentRevision:1,items:[expect.objectContaining({masterGangId:plan.masterGangId,reviewStatus:'PENDING',analysisEligibility:'BLOCKED'})]});
  expect(order.slice(0,3)).toEqual(['identity','WRITE','catalog factory']);expect(factory).toHaveBeenCalledTimes(1);
  expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 });
 test('edit uses server canonical read and catalog defaults, preparing without transaction or mutation',async()=>{
  const {order}=defaults();const current={projectId:'project-fixture',updatedAt:10,nombre:'Historical',[field]:collection()},before=structuredClone(current);
  const get=jest.fn(async()=>{order.push('MASTER');return {exists:true,data:()=>structuredClone(current)};});
  const db={doc:jest.fn(()=>({get})),runTransaction:jest.fn()};(getInstitutionalAdminDb as jest.Mock).mockReturnValue(db);
  const plan=await prepareNominalTerritoryTransaction('synthetic-session',request(),{}, {nombre:'Changed'});
  expect(plan.status).toBe('PREPARED');if(plan.status!=='PREPARED')throw new Error('PLAN_REQUIRED');
  expect(order.slice(0,4)).toEqual(['identity','WRITE','MASTER','catalog factory']);expect(db.doc).toHaveBeenCalledWith('pandillas/gang-fixture');
  expect((plan.preview.document[field] as ReturnType<typeof collection>).items).toHaveLength(2);expect(plan.preview.differences[0].action).toBe('ADD');
  expect(current).toEqual(before);expect(db.runTransaction).not.toHaveBeenCalled();
 });
 test.each(['identity','WRITE'])('%s rejection never acquires database or catalog',async stage=>{
  const {factory}=defaults();
  if(stage==='identity')(resolveInstitutionalSessionIdentity as jest.Mock).mockRejectedValue(new Error('INVALID_SESSION'));
  else (authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:false});
  await expect(prepareNominalTerritoryTransaction('synthetic-session',request())).rejects.toThrow(stage==='identity'?'INVALID_SESSION':'GANG_ACCESS_DENIED');
  expect(getInstitutionalAdminDb).not.toHaveBeenCalled();expect(factory).not.toHaveBeenCalled();
 });
 test('productive gate precedes all default resolution even when legacy database override is available',async()=>{
  const {factory}=defaults(),database=jest.fn(()=>{throw new Error('MUST_NOT_ACQUIRE');});
  await expect(mutateInstitutionalGang('synthetic-session',{operation:'SAVE',projectId:'project-fixture',id:'gang-fixture',data:{projectId:'project-fixture'},territoryRequest:{expectedUpdatedAt:10,expectedContentRevision:0,changes:[change]}},{database})).rejects.toThrow('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
  expect(resolveInstitutionalSessionIdentity).not.toHaveBeenCalled();expect(authorizeInstitutionalProjectAccess).not.toHaveBeenCalled();expect(factory).not.toHaveBeenCalled();expect(database).not.toHaveBeenCalled();expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 });
});

test('private Dossier payload is rejected before authorization, catalog or Firestore access',async()=>{
 await expect(mutateInstitutionalGang('synthetic-session',{operation:'SAVE',projectId:'project-fixture',data:{projectId:'project-fixture',integrantes:[{domicilioPrivado:{memberIdentityId:'synthetic-member'}}]}})).rejects.toThrow('PRIVATE_DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
 expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
 expect(authorizeInstitutionalProjectAccess).not.toHaveBeenCalled();
 expect(getPool).not.toHaveBeenCalled();
});

test('legacy replacement cannot erase a private Dossier block hidden from general reads',async()=>{
 const original={projectId:'project-fixture',integrantes:[{nombre:'Ficticio',domicilioPrivado:{memberIdentityId:'synthetic-member'}}]};
 const fixture=adminFixture({'projects/project-fixture':{estado:'ABIERTO'},'pandillas/gang-fixture':original});
 await expect(mutateInstitutionalGang('synthetic-session',{operation:'SAVE',id:'gang-fixture',projectId:'project-fixture',data:{projectId:'project-fixture',integrantes:[]}}, {database:()=>fixture.db})).rejects.toThrow('PRIVATE_DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
 expect(fixture.get('pandillas/gang-fixture')).toEqual(original);
 expect(fixture.entries()).toHaveLength(2);
 expect(getInstitutionalAdminDb).not.toHaveBeenCalled();
});
