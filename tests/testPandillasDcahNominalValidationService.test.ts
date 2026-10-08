jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/services/pandillasDcahCatalogService',()=>({createPandillasDcahCatalogService:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
import {validateCanonicalNominalTerritory} from '../src/services/pandillasDcahNominalValidationService';
import {NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,type PendingNominalAssociation} from '../src/types/pandillasInfluenceZones';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {getPool} from '../src/lib/db';
const item=():PendingNominalAssociation=>({
 associationId:'fixture-association',masterGangId:'fixture-gang',municipalityCode:'001',cvegeo:'0100100010001',
 settlementName:'Untrusted name',originalSettlementType:'Untrusted type',categoryCode:'ORIGEN',operatorDocumentaryBasis:'Fixture basis',
 reviewStatus:'PENDING',lifecycleStatus:'ACTIVE',createdAt:1,createdBy:'fixture-actor',updatedAt:1,updatedBy:'fixture-actor',contentRevision:0,
 declaredSource:{product:'DCAH',relation:'public.dcah_asentamientos_2025_ags'},
 provenance:{datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',nominalEvidence:'Untrusted evidence',limitations:'Untrusted limitations'},
 visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',reportEligibility:'BLOCKED',
});
const collection=(items=[item()])=>({schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:0,items});
const input=()=>({masterGangId:'fixture-gang',proposed:collection(),actualUpdatedAt:null,expectedUpdatedAt:null,expectedContentRevision:0,actorInstitutionalUserId:'server-actor',now:10,reason:'Fixture edit',auditCorrelationId:'fixture-audit'});
const row=()=>({cvegeo:'0100100010001',municipalityCode:'001',name:'Canonical name',originalSettlementType:'COLONIA',
 provenance:{status:'UNACCREDITED',relation:'public.dcah_asentamientos_2025_ags',datasetVersionId:null,packageSha256:null},
 analysisEligibility:'BLOCKED',visualizationEligibility:'BLOCKED'});
const reader=()=>({resolveSettlement:jest.fn().mockResolvedValue({status:'RESOLVED',value:row()})});
afterEach(()=>{expect(getPool).not.toHaveBeenCalled();expect(getInstitutionalAdminDb).not.toHaveBeenCalled();});
test('canonical name/type/provenance and server metadata replace caller claims without mutation',async()=>{
 const request=input(),before=structuredClone(request),catalog=reader();
 const result=await validateCanonicalNominalTerritory(request,catalog);
 expect(result.status).toBe('VALIDATED');
 if(result.status==='VALIDATED'){
  const value=result.preparation.collection.items[0];
  expect(value).toMatchObject({settlementName:'Canonical name',originalSettlementType:'COLONIA',createdBy:'server-actor',createdAt:10,reviewStatus:'PENDING',analysisEligibility:'BLOCKED'});
  expect(value.provenance.nominalEvidence).not.toBe('Untrusted evidence');
  expect(value).not.toHaveProperty('datasetVersionId');expect(value).not.toHaveProperty('sourceFingerprint');
  expect(result.preparation).toMatchObject({writesPerformed:0,activation:'BLOCKED'});
 }
 expect(catalog.resolveSettlement).toHaveBeenCalledWith({cvegeo:'0100100010001',municipalityCode:'001'});
 expect(request).toEqual(before);
});
test.each([['NOT_FOUND','NOT_FOUND'],['AMBIGUOUS','AMBIGUOUS'],['INVALID_REFERENCE','IDENTITY_CONFLICT'],['VERSION_CONFLICT','VERSION_CONFLICT'],['TECHNICAL_FAILURE','CATALOG_UNAVAILABLE']])('sanitized catalog status %s',async(status,expected)=>{
 const catalog=reader();catalog.resolveSettlement.mockResolvedValue({status});
 expect(await validateCanonicalNominalTerritory(input(),catalog)).toEqual({status:expected});
});
test('SQL exception is sanitized',async()=>{
 const catalog=reader();catalog.resolveSettlement.mockRejectedValue(new Error('INTERNAL_FIXTURE_DETAIL'));
 expect(await validateCanonicalNominalTerritory(input(),catalog)).toEqual({status:'CATALOG_UNAVAILABLE'});
});
test.each([{municipalityCode:'002'},{cvegeo:'0100100010002'}])('catalog identity contradiction %j',async patch=>{
 const catalog=reader();catalog.resolveSettlement.mockResolvedValue({status:'RESOLVED',value:{...row(),...patch}});
 expect(await validateCanonicalNominalTerritory(input(),catalog)).toEqual({status:'IDENTITY_CONFLICT'});
});
test('malformed identity, fake approval and duplicate request rejected before SQL',async()=>{
 for(const patch of [{municipalityCode:'002'},{reviewStatus:'APPROVED'},{analysisEligibility:'APPROVED'}]){
  const catalog=reader();await expect(validateCanonicalNominalTerritory({...input(),proposed:collection([{...item(),...patch} as PendingNominalAssociation])},catalog)).resolves.toEqual({status:'INVALID_REQUEST'});expect(catalog.resolveSettlement).not.toHaveBeenCalled();
 }
 const catalog=reader();expect(await validateCanonicalNominalTerritory({...input(),proposed:collection([item(),{...item(),associationId:'second'}])},catalog)).toEqual({status:'INVALID_REQUEST'});expect(catalog.resolveSettlement).not.toHaveBeenCalled();
});
test('independent categories resolve once per identity',async()=>{
 const catalog=reader();expect((await validateCanonicalNominalTerritory({...input(),proposed:collection([item(),{...item(),associationId:'second',categoryCode:'REUNION'}])},catalog)).status).toBe('VALIDATED');
 expect(catalog.resolveSettlement).toHaveBeenCalledTimes(1);
});
test('caller versions cannot become SQL accreditation',async()=>{
 const catalog=reader(),a={...item(),datasetVersionId:'fictional',provenance:{...item().provenance,datasetAccreditationStatus:'ACCREDITED' as const}};
 expect(await validateCanonicalNominalTerritory({...input(),proposed:collection([a])},catalog)).toEqual({status:'UNACCREDITED_SOURCE_REQUIRED'});expect(catalog.resolveSettlement).not.toHaveBeenCalled();
});
test('retirement preserves historical snapshot without requiring current catalog presence',async()=>{
 const previous=collection(),a={...item(),contentRevision:1,lifecycleStatus:'RETIRED' as const,updatedAt:2,retirement:{retiredAt:2,retiredBy:'fixture-actor',reason:'Request'}};
 const catalog=reader();const result=await validateCanonicalNominalTerritory({...input(),previous,proposed:collection([a])},catalog);
 expect(result.status).toBe('VALIDATED');expect(catalog.resolveSettlement).not.toHaveBeenCalled();
 if(result.status==='VALIDATED'){expect(result.preparation.differences[0].action).toBe('RETIRE');expect(result.preparation.history[0].previous).toEqual(item());}
 expect(await validateCanonicalNominalTerritory({...input(),previous,proposed:collection([{...a,cvegeo:'0100100010002'}])},catalog)).toEqual({status:'HISTORY_CONFLICT'});
});
test('modification is canonicalized; unchanged snapshot is not silently refreshed',async()=>{
 const previous=collection(),catalog=reader();
 const untouched=await validateCanonicalNominalTerritory({...input(),previous},catalog);
 expect(untouched.status).toBe('VALIDATED');if(untouched.status==='VALIDATED')expect(untouched.preparation.differences).toEqual([]);
 const updated=await validateCanonicalNominalTerritory({...input(),previous,proposed:collection([{...item(),contentRevision:1,operatorDocumentaryBasis:'Updated'}])},catalog);
 expect(updated.status).toBe('VALIDATED');if(updated.status==='VALIDATED')expect(updated.preparation.collection.items[0].settlementName).toBe('Canonical name');
});
test('omission and stale versions fail before resolution',async()=>{
 const catalog=reader();
 expect(await validateCanonicalNominalTerritory({...input(),previous:collection(),proposed:collection([])},catalog)).toEqual({status:'HISTORY_CONFLICT'});
 expect(await validateCanonicalNominalTerritory({...input(),expectedContentRevision:2},catalog)).toEqual({status:'VERSION_CONFLICT'});
 expect(catalog.resolveSettlement).not.toHaveBeenCalled();
});
