import { mapGangNominalTerritory, type GangEntity } from '../src/modules/pandillas/pandillas.mapper';
import { NOMINAL_ASSOCIATIONS_SCHEMA_VERSION, type PendingNominalAssociation } from '../src/types/pandillasInfluenceZones';
const field = 'asociacionesTerritorialesNominalesPendientes' as const;
const association = (id = 'association-one', municipalityCode = '001'): PendingNominalAssociation => ({
 associationId:id,masterGangId:'gang-fixture',municipalityCode,cvegeo:`01${municipalityCode}00010001`,
 settlementName:'Synthetic settlement',originalSettlementType:'COLONIA',categoryCode:'ORIGEN',
 operatorDocumentaryBasis:'  Documentary basis, preserved verbatim  ',documentaryReference:{documentId:'doc-fixture',documentVersion:'v1',locator:'page 1'},
 reviewStatus:'PENDING',lifecycleStatus:'ACTIVE',declaredSource:{product:'DCAH',relation:'public.dcah_asentamientos_2025_ags'},
 createdAt:1,createdBy:'server-creator',updatedAt:2,updatedBy:'server-editor',contentRevision:3,
 provenance:{datasetAccreditationStatus:'UNACCREDITED',transformationProvenanceStatus:'UNKNOWN',nominalEvidence:'Server canonical lookup',limitations:'Unaccredited source'},
 visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',reportEligibility:'BLOCKED',
});
const legacy = (): GangEntity => ({id:'gang-fixture',projectId:'custody-fixture',nombre:'Synthetic gang',zonaInfluencia:'Historical zone',coloniasAsociadas:['Legacy settlement'],municipiosAsociados:['Legacy municipality'],geometrias:[{id:'shape-fixture',nombre:'Historical shape',tipo:'poligono',puntos:[{lat:21,lng:-102}],fechaActualizacion:'2020-01-01'}],integrantes:[],createdAt:1,updatedAt:2,createdBy:'creator',updatedBy:'editor'});
const populated = (): GangEntity => ({...legacy(),[field]:{schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:4,items:[association(),{...association('association-two','005'),categoryCode:'REUNION',operatorDocumentaryBasis:'Independent documentary basis'}]}});

test('legacy MASTER stays unchanged with no artificial territory collection',()=>{
 const input=legacy(),before=structuredClone(input),mapped=mapGangNominalTerritory(input);
 expect(mapped).toEqual(before);expect(mapped).not.toHaveProperty(field);expect(input).toEqual(before);expect(mapped).not.toBe(input);
});
test('multiple municipalities, independent categories, bases and all server metadata survive',()=>{
 const input=populated(),before=structuredClone(input),mapped=mapGangNominalTerritory(input);
 expect(mapped).toEqual(before);expect(input).toEqual(before);expect(mapped[field]).not.toBe(input[field]);
 expect(mapped[field]!.items.map(item=>item.municipalityCode)).toEqual(['001','005']);
 expect(mapped[field]!.items.map(item=>item.categoryCode)).toEqual(['ORIGEN','REUNION']);
 expect(mapped[field]!.items[0].operatorDocumentaryBasis).toBe('  Documentary basis, preserved verbatim  ');
});
test('retired historical association and retirement metadata remain intact',()=>{
 const input=populated();Object.assign(input[field]!.items[0],{lifecycleStatus:'RETIRED',retirement:{retiredAt:2,retiredBy:'server-editor',reason:'Documented retirement'}});
 expect(mapGangNominalTerritory(input)).toEqual(input);
});
test('legacy omission retains prior associations without modifying legacy updates',()=>{
 const previous=populated(),update={...legacy(),nombre:'Edited legacy',zonaInfluencia:'Edited zone'};
 const mapped=mapGangNominalTerritory(update,previous);
 expect(mapped[field]).toEqual(previous[field]);expect(mapped).toMatchObject({nombre:'Edited legacy',zonaInfluencia:'Edited zone'});
 expect(update).not.toHaveProperty(field);expect(previous).toEqual(populated());
});
test('undefined omission retains prior data and absent optional value stays absent',()=>{
 expect(mapGangNominalTerritory({...legacy(),[field]:undefined},populated())[field]).toEqual(populated()[field]);
 expect(mapGangNominalTerritory({...legacy(),[field]:undefined})).not.toHaveProperty(field);
});
test('explicit empty snapshot is preserved only when it does not remove history',()=>{
 const empty={...legacy(),[field]:{schemaVersion:NOMINAL_ASSOCIATIONS_SCHEMA_VERSION,contentRevision:0,items:[]}};
 expect(mapGangNominalTerritory(empty)).toEqual(empty);
 expect(()=>mapGangNominalTerritory(empty,populated())).toThrow('HISTORY_REMOVAL_FORBIDDEN');
});
test('mapping is idempotent and does not generate IDs, dates, revisions or approvals',()=>{
 const input=populated();expect(mapGangNominalTerritory(mapGangNominalTerritory(input))).toEqual(input);
 const output=mapGangNominalTerritory(input);output[field]!.items[0].operatorDocumentaryBasis='Local mutation';expect(input).toEqual(populated());
});
test.each([{id:undefined},{id:'other-master'},{id:'static-gang-fixture'}])('invalid MASTER identity is rejected %j',patch=>{
 expect(()=>mapGangNominalTerritory({...populated(),...patch})).toThrow();
});
test('previous MASTER mismatch is rejected',()=>expect(()=>mapGangNominalTerritory({...legacy(),id:'other'},populated())).toThrow('MASTER_MISMATCH'));
test.each([{reviewStatus:'APPROVED'},{analysisEligibility:'ELIGIBLE'},{municipalityCode:'007'},{createdBy:''},{contentRevision:-1}])('malformed or approved client claims are not normalized %j',patch=>{
 const input=populated();Object.assign(input[field]!.items[0],patch);expect(()=>mapGangNominalTerritory(input)).toThrow();
});
test('accredited source claims are not promoted or silently downgraded',()=>{
 const input=populated(),item=input[field]!.items[0];Object.assign(item,{datasetVersionId:'claimed-version',sourceFingerprint:{algorithm:'SHA-256',value:'a'.repeat(64),scope:'claimed'}});item.provenance.datasetAccreditationStatus='ACCREDITED';
 expect(()=>mapGangNominalTerritory(input)).toThrow('PROVENANCE_UNSUPPORTED');
});
test('reconstruction preserves prepared creation and subsequent revision snapshots',()=>{
 const created=populated();created[field]!.contentRevision=1;created[field]!.items.forEach(item=>{item.contentRevision=0;});
 const edited=structuredClone(created);edited[field]!.contentRevision=2;edited[field]!.items[0].contentRevision=1;edited[field]!.items[0].updatedAt=3;
 expect(mapGangNominalTerritory(created)).toEqual(created);expect(mapGangNominalTerritory(edited,created)).toEqual(edited);
});
