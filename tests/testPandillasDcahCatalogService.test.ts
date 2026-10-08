jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/db',()=>({getPool:jest.fn(()=>{throw new Error('LIVE_FORBIDDEN');})}));
import {createPandillasDcahCatalogService,DCAH_FULL_GEOMETRY_SQL,DCAH_LIST_SQL,listPandillasDcahMunicipalities} from '../src/services/pandillasDcahCatalogService';
const row=(cvegeo='0100100010001',cve_mun='001')=>({cvegeo,cve_ent:'01',cve_mun,nom_asen:'Fictional settlement',tipo:'COLONIA',fecha_act:'11/2023',institucio:'Fictional institution',identity_count:'1'});
const fixture=(rows:Record<string,unknown>[]=[] )=>{const query=jest.fn(async()=>({rows}));return {query,service:createPandillasDcahCatalogService({query})};};
test('uses all 11 existing municipal codes',()=>{const m=listPandillasDcahMunicipalities();expect(m).toHaveLength(11);expect(m.map(x=>x.code)).toEqual(Array.from({length:11},(_,i)=>String(i+1).padStart(3,'0')));});
test('stable keyset pagination binds input and fetches one extra row',async()=>{const f=fixture([row(),row('0100100010002')]);const r=await f.service.listSettlements({municipalityCode:'001',limit:1});expect(r).toMatchObject({status:'RESOLVED',value:{nextAfterCvegeo:'0100100010001',items:[{cvegeo:'0100100010001'}]}});expect(f.query).toHaveBeenCalledWith(DCAH_LIST_SQL,['001',null,2]);});
test('empty first page is no coverage; exhausted later page is empty success',async()=>{const f=fixture();expect(await f.service.listSettlements({municipalityCode:'001',limit:10})).toEqual({status:'NO_COVERAGE'});expect(await f.service.listSettlements({municipalityCode:'001',limit:10,afterCvegeo:'0100100010001'})).toMatchObject({status:'RESOLVED',value:{items:[],nextAfterCvegeo:null}});});
test.each([{municipalityCode:'012',limit:1},{municipalityCode:'001',limit:0},{municipalityCode:'001',limit:101},{municipalityCode:'001',limit:1,afterCvegeo:'0100200010001'},{municipalityCode:'001',limit:1,geometry:{}}])('rejects manipulated list reference %j',async input=>{const f=fixture();expect(await f.service.listSettlements(input)).toEqual({status:'INVALID_REFERENCE'});expect(f.query).not.toHaveBeenCalled();});
test('resolves exact identity and preserves metadata without certifying version',async()=>{const f=fixture([row()]);expect(await f.service.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'001'})).toMatchObject({status:'RESOLVED',value:{provenance:{status:'UNACCREDITED',datasetVersionId:null,packageSha256:null},geometryEligible:false,geometryStatus:'UNVERIFIED'}});});
test('rejects inconsistent municipality before SQL',async()=>{const f=fixture();expect(await f.service.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'002'})).toEqual({status:'INVALID_REFERENCE'});expect(f.query).not.toHaveBeenCalled();});
test('cannot certify caller-supplied version',async()=>{const f=fixture();expect(await f.service.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'001',datasetVersionId:'2025'})).toEqual({status:'VERSION_CONFLICT'});expect(f.query).not.toHaveBeenCalled();});
test('unknown identity and duplicate identity differ',async()=>{expect(await fixture().service.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'001'})).toEqual({status:'NOT_FOUND'});expect(await fixture([row(),row()]).service.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'001'})).toEqual({status:'AMBIGUOUS'});expect(await fixture([{...row(),identity_count:2}]).service.listSettlements({municipalityCode:'001',limit:1})).toEqual({status:'AMBIGUOUS'});});
test.each([['0100502450001','005'],['0100700010003','007']])('known exception %s is package-bound warning, never eligible',async(cvegeo,municipalityCode)=>{const f=fixture([row(cvegeo,municipalityCode)]);expect(await f.service.resolveSettlement({cvegeo,municipalityCode})).toMatchObject({status:'RESOLVED',value:{geometryEligible:false,geometryStatus:'UNVERIFIED',knownPackageException:{tableVersionMatch:'NOT_VERIFIED',cause:'Ring Self-intersection'}}});expect(await f.service.getEligibleGeometry({cvegeo,municipalityCode})).toEqual({status:'PROVENANCE_UNACCREDITED'});});
test.each(['ST_Polygon','ST_MultiPolygon'])('full %s remains blocked without provenance; no truncated geometry SQL',async type=>{const f=fixture([{...row(),original_type:type,operational_type:type,original_valid:true,operational_valid:true,original_srid:4326,operational_srid:4326}]);expect(await f.service.getEligibleGeometry({cvegeo:'0100100010001',municipalityCode:'001'})).toEqual({status:'PROVENANCE_UNACCREDITED'});expect(f.query).toHaveBeenCalledTimes(1);expect(DCAH_FULL_GEOMETRY_SQL).toContain('ST_AsGeoJSON(geom, 15)');expect(DCAH_FULL_GEOMETRY_SQL).toContain('ST_AsGeoJSON(geom_operativa, 15)');expect(DCAH_FULL_GEOMETRY_SQL).not.toMatch(/GeometryN|MakeValid/i);});
test('invalid original and valid operational remain analytically blocked',async()=>{const f=fixture([{...row(),original_valid:false,operational_valid:true}]);expect(await f.service.getEligibleGeometry({cvegeo:'0100100010001',municipalityCode:'001'})).toEqual({status:'PROVENANCE_UNACCREDITED'});});
test('SQL failures are sanitized and never imply no coverage',async()=>{const query=jest.fn(async()=>{throw new Error('postgres://secret@host/private');});const s=createPandillasDcahCatalogService({query});expect(await s.listSettlements({municipalityCode:'001',limit:1})).toEqual({status:'TECHNICAL_FAILURE'});expect(await s.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'001'})).toEqual({status:'TECHNICAL_FAILURE'});});
test('inconsistent SQL rows fail closed',async()=>{expect(await fixture([row('0100200010001','002')]).service.resolveSettlement({cvegeo:'0100100010001',municipalityCode:'001'})).toEqual({status:'TECHNICAL_FAILURE'});});

const shape = (type='ST_Polygon') => ({original_valid:true,operational_valid:true,original_empty:false,operational_empty:false,original_srid:4326,operational_srid:4326,original_type:type,operational_type:type});
test.each(['ST_Polygon','ST_MultiPolygon'])('valid %s topology does not approve dataset, preview or analysis',async type=>{
  const f=fixture([{...row(),...shape(type)}]);
  const input={cvegeo:'0100100010001',municipalityCode:'001'};
  expect(await f.service.resolveSettlement(input)).toMatchObject({status:'RESOLVED',value:{
    topologyStatus:{original:'VALID',operational:'VALID'},datasetAccreditationStatus:'UNACCREDITED',
    transformationProvenanceStatus:'UNKNOWN',visualizationEligibility:'BLOCKED',analysisEligibility:'BLOCKED',institutionalReviewStatus:'PENDING',
  }});
  expect(await f.service.getTechnicalPreview(input)).toEqual({status:'TECHNICAL_PREVIEW_BLOCKED'});
  expect(await f.service.getEligibleGeometry(input)).toEqual({status:'PROVENANCE_UNACCREDITED'});
  expect(f.query.mock.calls.every(call=>call[0]!==DCAH_FULL_GEOMETRY_SQL)).toBe(true);
});
test.each([['0100502450001','005'],['0100700010003','007']])('historical exception %s separates original from operational validity',async(cvegeo,municipalityCode)=>{
  const f=fixture([{...row(cvegeo,municipalityCode),...shape(),original_valid:false}]);
  const input={cvegeo,municipalityCode};
  expect(await f.service.resolveSettlement(input)).toMatchObject({status:'RESOLVED',value:{topologyStatus:{original:'INVALID',operational:'VALID'},analysisEligibility:'BLOCKED',institutionalReviewStatus:'PENDING',transformationProvenanceStatus:'UNKNOWN',knownPackageException:{tableVersionMatch:'NOT_VERIFIED'}}});
  expect(await f.service.getTechnicalPreview(input)).toEqual({status:'TECHNICAL_PREVIEW_BLOCKED'});
  expect(await f.service.getEligibleGeometry(input)).toEqual({status:'PROVENANCE_UNACCREDITED'});
});
test.each([{operational_valid:false},{operational_empty:true},{operational_srid:6372},{operational_type:'ST_LineString'}])('rejects invalid operational observation %j',async invalid=>{
  const f=fixture([{...row(),...shape(),...invalid}]);
  const input={cvegeo:'0100100010001',municipalityCode:'001'};
  expect(await f.service.getTechnicalPreview(input)).toEqual({status:'INVALID_GEOMETRY'});
  expect(await f.service.getEligibleGeometry(input)).toEqual({status:'INVALID_GEOMETRY'});
});
test('missing topology stays unverified and preview is blocked',async()=>{
  const f=fixture([row()]);const input={cvegeo:'0100100010001',municipalityCode:'001'};
  expect(await f.service.resolveSettlement(input)).toMatchObject({status:'RESOLVED',value:{topologyStatus:{original:'UNVERIFIED',operational:'UNVERIFIED'}}});
  expect(await f.service.getTechnicalPreview(input)).toEqual({status:'TECHNICAL_PREVIEW_BLOCKED'});
});
test('client cannot approve preview or analysis',async()=>{
  const f=fixture([row()]);const input={cvegeo:'0100100010001',municipalityCode:'001',analysisEligibility:'APPROVED',authorized:true};
  expect(await f.service.getTechnicalPreview(input)).toEqual({status:'INVALID_REFERENCE'});
  expect(await f.service.getEligibleGeometry(input)).toEqual({status:'INVALID_REFERENCE'});
  expect(f.query).not.toHaveBeenCalled();
});
