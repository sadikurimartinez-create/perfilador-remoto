import { assertDocumentedInfluenceZones, assertInfluenceGeometryRestriction, DCAH_2025_QUARANTINED_CVEGEOS, INFLUENCE_ZONES_SCHEMA_VERSION } from '../src/types/pandillasInfluenceZones';
import { assertPendingNominalAssociations, assertNominalAssociationRevision, NOMINAL_ASSOCIATIONS_SCHEMA_VERSION, type PendingNominalAssociation } from '../src/types/pandillasInfluenceZones';
const zone = (): any => ({zoneReferenceId:'zone-fixture',masterGangId:'gang-fixture',cvegeo:'0100100010001',municipalityCode:'001',datasetVersionId:'dataset-fixture-v1',originalSettlementType:'COLONIA',categoryCode:'ORIGEN',categoryCatalogVersion:'category-fixture-v1',documentaryBasis:{documentId:'doc-fixture',documentVersion:'v1',locator:'page-1',rationale:'Fictional documentary basis'},registeredAt:100,reviewStatus:'PENDING'});
const collection = (items: any[] = [zone()]): any => ({schemaVersion:INFLUENCE_ZONES_SCHEMA_VERSION,contentRevision:0,items});
const validate = (v: unknown) => assertDocumentedInfluenceZones(v,'gang-fixture');
test('optional absent collection and empty structured collection remain compatible',()=>{expect(()=>validate(undefined)).not.toThrow();expect(()=>validate(collection([]))).not.toThrow();});
test('accepts a structural reference without claiming DCAH existence',()=>expect(()=>validate(collection())).not.toThrow());
test.each(['','01001','0200100010001','010010001000x'])('rejects malformed cvegeo %s',cvegeo=>expect(()=>validate(collection([{...zone(),cvegeo}]))).toThrow());
test.each(['002','000','012'])('rejects inconsistent/unsupported municipality %s',municipalityCode=>expect(()=>validate(collection([{...zone(),municipalityCode}]))).toThrow());
test.each(['datasetVersionId','categoryCatalogVersion'])('requires %s',field=>{const z=zone();delete z[field];expect(()=>validate(collection([z]))).toThrow();});
test.each(['schemaVersion','contentRevision'])('requires envelope %s',field=>{const c=collection();delete c[field];expect(()=>validate(c)).toThrow();});
test('rejects unknown review state and wrong MASTER',()=>{expect(()=>validate(collection([{...zone(),reviewStatus:'APPROVED'}]))).toThrow();expect(()=>validate(collection([{...zone(),masterGangId:'other'}]))).toThrow();});
test.each(['VALIDATED','REJECTED','RETIRED'])('reviewed %s requires functional decision metadata',reviewStatus=>{const z={...zone(),reviewStatus};expect(()=>validate(collection([z]))).toThrow();expect(()=>validate(collection([{...z,validation:{institutionalUserId:'actor-fixture',validatedAt:101,decisionReference:'decision-fixture'}}]))).not.toThrow();});
test('rejects premature or backdated validation',()=>{const validation={institutionalUserId:'actor-fixture',validatedAt:99,decisionReference:'decision-fixture'};expect(()=>validate(collection([{...zone(),validation}]))).toThrow();expect(()=>validate(collection([{...zone(),reviewStatus:'VALIDATED',validation}]))).toThrow();});
test('active duplication cannot be bypassed by changing rationale or reference ID',()=>{const b=zone();b.zoneReferenceId='second';b.documentaryBasis.rationale='Different prose';expect(()=>validate(collection([zone(),b]))).toThrow('INFLUENCE_ZONE_ACTIVE_DUPLICATE');});
test('allows independent documentary basis or category for same settlement',()=>{const b=zone();b.zoneReferenceId='second';b.documentaryBasis.locator='page-2';expect(()=>validate(collection([zone(),b]))).not.toThrow();b.documentaryBasis.locator='page-1';b.categoryCode='REUNION';expect(()=>validate(collection([zone(),b]))).not.toThrow();});
test('retired reference is not an active duplicate but reference IDs stay unique',()=>{const b={...zone(),zoneReferenceId:'retired',reviewStatus:'RETIRED',validation:{institutionalUserId:'actor-fixture',validatedAt:101,decisionReference:'retirement-fixture'}};expect(()=>validate(collection([zone(),b]))).not.toThrow();expect(()=>validate(collection([zone(),{...b,zoneReferenceId:'zone-fixture'}]))).toThrow();});
test('accepts only versioned radius references, never arbitrary meters',()=>{expect(()=>validate(collection([{...zone(),radiusMeters:500}]))).toThrow();expect(()=>validate(collection([{...zone(),radiusConfigurationRef:{meters:500}}]))).toThrow();expect(()=>validate(collection([{...zone(),radiusConfigurationRef:{configurationId:'config-fixture',version:'v1',approvalReference:'approval-fixture'}}]))).not.toThrow();});
test.each(DCAH_2025_QUARANTINED_CVEGEOS)('represents quarantine for %s without granting eligibility',cvegeo=>{expect(()=>assertInfluenceGeometryRestriction({cvegeo,datasetVersionId:'fixture-artifact-version',geometryStatus:'QUARANTINED',reason:'Ring Self-intersection'})).not.toThrow();expect(()=>assertInfluenceGeometryRestriction({cvegeo,datasetVersionId:'fixture-artifact-version',geometryStatus:'QUARANTINED'})).toThrow();});
test.each(['VALID','UNVERIFIED'])('represents %s as untrusted structural metadata',geometryStatus=>{expect(()=>assertInfluenceGeometryRestriction({cvegeo:'0100100010001',datasetVersionId:'fixture-version',geometryStatus})).not.toThrow();expect(()=>assertInfluenceGeometryRestriction({cvegeo:'0100100010001',datasetVersionId:'fixture-version',geometryStatus,geometryEligible:true})).toThrow();});
test('rejects invalid envelope, basis, revision and client permissions',()=>{for(const v of [null,[],{...collection(),contentRevision:-1},{...collection(),contentRevision:1.5},collection([{...zone(),documentaryBasis:{rationale:'Only prose'}}]),collection([{...zone(),permissions:['WRITE']}])])expect(()=>validate(v)).toThrow();});

const nominal = (): PendingNominalAssociation => ({
  associationId:'association-fixture',masterGangId:'gang-fixture',municipalityCode:'001',cvegeo:'0100100010001',
  settlementName:'Example',originalSettlementType:null,categoryCode:'ORIGEN',operatorDocumentaryBasis:' Declaración sintética ',
  reviewStatus:'PENDING',declaredSource:{product:'DCAH',relation:'public.dcah_asentamientos_2025_ags'},
  createdAt:100,createdBy:'actor-fixture',updatedAt:100,updatedBy:'actor-fixture',contentRevision:0,lifecycleStatus:'ACTIVE',
  provenance:{datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',nominalEvidence:'Fixture nominal',limitations:'Sin acreditación cartográfica'},
  visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',reportEligibility:'BLOCKED',
});
const nominalCollection = (items: unknown[] = [nominal()]) => ({schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:0,items});
const validateNominal = (value: unknown) => assertPendingNominalAssociations(value,'gang-fixture');
test('nominal collection absent or empty is compatible without inventing source versions',()=>{
  expect(()=>validateNominal(undefined)).not.toThrow();expect(()=>validateNominal(nominalCollection([]))).not.toThrow();
  expect(()=>validateNominal(nominalCollection())).not.toThrow();
  expect(nominal()).not.toHaveProperty('datasetVersionId');
});
test.each([
  {associationId:''},{masterGangId:'other'},{municipalityCode:'002'},{cvegeo:'invalid'},{settlementName:''},
  {originalSettlementType:undefined},{categoryCode:'INVENTED'},{categoryCatalogVersion:''},{datasetVersionId:'invented'},
  {operatorDocumentaryBasis:'  '},{reviewStatus:'APPROVED'},{lifecycleStatus:'DELETED'},
  {createdAt:-1},{updatedAt:99},{createdBy:''},{contentRevision:0.5},{analysisEligibility:'APPROVED'},
  {visualizationEligibility:'TECHNICAL_PREVIEW_ONLY'},{reportEligibility:'APPROVED'},{geometry:{}},{permissions:['WRITE']},
  {declaredSource:{product:'DCAH',relation:'arbitrary'}},{documentaryReference:{documentId:'only'}},
  {retirement:{retiredAt:100,retiredBy:'actor-fixture',reason:'unexpected'}},
])('rejects invalid pending association %j',patch=>{
  expect(()=>validateNominal(nominalCollection([{...nominal(),...patch}]))).toThrow();
});
test('nominal pending does not weaken documented requirements',()=>{
  expect(()=>validate(collection([{...zone(),datasetVersionId:undefined}]))).toThrow();
  expect(()=>validate(nominalCollection())).toThrow();expect(()=>validateNominal(collection())).toThrow();
});
test('NFC and exterior spaces prevent text duplicate while preserving input',()=>{
  const a={...nominal(),operatorDocumentaryBasis:' Café '};
  const b={...nominal(),associationId:'second',operatorDocumentaryBasis:'Cafe\u0301'};
  expect(()=>validateNominal(nominalCollection([a,b]))).toThrow('NOMINAL_ASSOCIATION_ACTIVE_DUPLICATE');
  expect(a.operatorDocumentaryBasis).toBe(' Café ');
});
test('canonical documentary reference takes precedence over changed prose',()=>{
  const a={...nominal(),documentaryReference:{documentId:'doc',documentVersion:'v1',locator:'page-1'}};
  const b={...a,associationId:'second',operatorDocumentaryBasis:'Changed prose'};
  expect(()=>validateNominal(nominalCollection([a,b]))).toThrow('NOMINAL_ASSOCIATION_ACTIVE_DUPLICATE');
});
test('independent category, foundation and municipalities are allowed',()=>{
  const a=nominal();
  expect(()=>validateNominal(nominalCollection([a,{...a,associationId:'second',categoryCode:'REUNION'}]))).not.toThrow();
  expect(()=>validateNominal(nominalCollection([a,{...a,associationId:'second',operatorDocumentaryBasis:'Independent basis'}]))).not.toThrow();
  expect(()=>validateNominal(nominalCollection([a,{...a,associationId:'second',municipalityCode:'011',cvegeo:'0101100010001'}]))).not.toThrow();
});
test('retirement needs traceable metadata, preserves ID uniqueness and is not active duplicate',()=>{
  const a=nominal();
  const b={...a,associationId:'retired',lifecycleStatus:'RETIRED',retirement:{retiredAt:101,retiredBy:'actor-fixture',reason:'Fixture withdrawal'},updatedAt:101};
  expect(()=>validateNominal(nominalCollection([{...b,retirement:undefined}]))).toThrow();
  expect(()=>validateNominal(nominalCollection([a,b]))).not.toThrow();
  expect(()=>validateNominal(nominalCollection([a,{...b,associationId:a.associationId}]))).toThrow('NOMINAL_ASSOCIATION_ID_DUPLICATE');
});
test.each(DCAH_2025_QUARANTINED_CVEGEOS)('nominal exception %s remains blocked',cvegeo=>{
  expect(()=>validateNominal(nominalCollection([{...nominal(),cvegeo,municipalityCode:cvegeo.slice(2,5)}]))).not.toThrow();
});
test('accreditation is only structural metadata and cannot remove eligibility gates',()=>{
  const a={...nominal(),datasetVersionId:'fixture-version',provenance:{...nominal().provenance,datasetAccreditationStatus:'ACCREDITED'},sourceFingerprint:{algorithm:'SHA-256',value:'a'.repeat(64),scope:'fixture SQL snapshot'}};
  expect(()=>validateNominal(nominalCollection([a]))).not.toThrow();
  expect(()=>validateNominal(nominalCollection([{...a,datasetVersionId:undefined}]))).toThrow();
  expect(()=>validateNominal(nominalCollection([{...a,analysisEligibility:'APPROVED'}]))).toThrow();
});
test('revision requires preserved creation, increment and exact historical snapshot',()=>{
  const a=nominal(),b={...a,contentRevision:1,updatedAt:101,operatorDocumentaryBasis:'Updated basis'};
  const record={previous:a,actorInstitutionalUserId:'actor-fixture',recordedAt:101,reason:'Fixture edit',auditCorrelationId:'audit-fixture'};
  expect(()=>assertNominalAssociationRevision(a,b,record,'gang-fixture')).not.toThrow();
  for(const patch of [{contentRevision:0},{createdBy:'other'},{associationId:'other'},{createdAt:99}]){
    expect(()=>assertNominalAssociationRevision(a,{...b,...patch},record,'gang-fixture')).toThrow();
  }
  expect(()=>assertNominalAssociationRevision(a,b,{...record,previous:b},'gang-fixture')).toThrow();
  expect(()=>assertNominalAssociationRevision(a,b,{...record,reason:''},'gang-fixture')).toThrow();
});
