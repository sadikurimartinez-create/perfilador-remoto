import 'server-only';
import {createHash} from 'crypto';
import {gunzipSync} from 'zlib';
import sourceWitness from '../data/dcah/official-source-2025-01.json';
import {readDcahBaseCartographyAuthorization} from './pandillasDcahBaseCartographyAuthorization';
import {calculateTerritorySweepEnvelope,type ReportTerritoryGeometry} from '../modules/pandillas/pandillasTerritoryGeometry';
import {isStructurallyValidDcahIdentity,DCAH_2025_QUARANTINED_CVEGEOS,
 assertDocumentedInfluenceZones,assertPendingNominalAssociations} from '../types/pandillasInfluenceZones';

export const DCAH_CANDIDATE_RELEASE='dcah-2025-01-f97573fe50a0-eb0a67b6ece0';
const PACKAGE='f97573fe50a02254aa2ac781bfeba875ac6309cf4e89c4c1933e1a21e8b969a6';
const ASSET='eb0a67b6ece07b64f387c1562f1bc895c8633d56ab92252ad505fe578d45f485';
const COMPRESSED='c51b2d60d9be667c839562a5c78fb1a370cf325aef21680209522f0e23cf2d57';
const OFFICIAL='https://www.inegi.org.mx/contenidos/productos/prod_serv/contenidos/espanol/bvinegi/productos/geografia/delimitaciones/794551163078/01_aguascalientes.zip';
const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
/** Fixed identifiers and parameters only. No legacy table or name matching fallback. */
export const DCAH_CANDIDATE_READ_SQL=`SELECT r.release_id,r.status,r.source_package_sha256,r.asset_sha256,r.compressed_sha256,
 r.asset_gzip,r.manifest,r.official_correspondence,r.production_eligible,f.cvegeo,f.municipality_code,f.feature_json,f.envelope,
 ST_SRID(f.geometry_4326) AS geometry_srid,(ST_IsValidDetail(f.geometry_4326)).valid AS geometry_valid,
 ST_IsEmpty(f.geometry_4326) AS geometry_empty,
 ST_AsEWKB(f.geometry_4326)=ST_AsEWKB(ST_SetSRID(ST_GeomFromGeoJSON((f.feature_json->'geometry')::text),4326)) AS geometry_matches_json
 FROM pandillas_dcah_stage.releases r JOIN pandillas_dcah_stage.features f USING(release_id)
 WHERE r.release_id=$1 AND f.cvegeo=$2 LIMIT 2`;
export interface DcahCandidateQuery{query(sql:string,values:unknown[]):Promise<{rows:Record<string,any>[]}>}
type Failure='INVALID_REFERENCE'|'VERSION_CONFLICT'|'GEOMETRY_QUARANTINED'|'READ_CAPABILITY_REQUIRED'|'NOT_FOUND'|'AMBIGUOUS'|'INTEGRITY_FAILURE'|'TECHNICAL_FAILURE';
function canonical(value:any,depth=0):string{
 if(depth>40)throw Error('DCAH_CANDIDATE_INVALID');
 if(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(v=>canonical(v,depth+1)).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k],depth+1)).join(',')+'}';
 throw Error('DCAH_CANDIDATE_INVALID');
}
export function createPandillasDcahCandidateReader(query?:DcahCandidateQuery){
 const failure=(status:Failure)=>({status} as const);
 async function read(input:{datasetVersionId:string;cvegeo:string;municipalityCode:string}){
  if(!input||Object.keys(input).some(k=>!['datasetVersionId','cvegeo','municipalityCode'].includes(k))
   ||!isStructurallyValidDcahIdentity(input.cvegeo,input.municipalityCode))return failure('INVALID_REFERENCE');
  if(input.datasetVersionId!==DCAH_CANDIDATE_RELEASE)return failure('VERSION_CONFLICT');
  if(DCAH_2025_QUARANTINED_CVEGEOS.includes(input.cvegeo))return failure('GEOMETRY_QUARANTINED');
  // No inherited runtime/owner credential or automatic pool fallback.
  if(!query)return failure('READ_CAPABILITY_REQUIRED');
  try{
   const proof=sourceWitness;
   if(proof.status!=='OFFICIAL_SERVER_PACKAGE_BYTES_MATCH'||proof.localPackageSha256!==PACKAGE||proof.downloadedSha256!==PACKAGE
    ||proof.sourceCorrespondence!=='MATCHED'||proof.productionAdmission!==false||proof.publicDownloadChain.length!==1
    ||proof.publicDownloadChain[0].url!==OFFICIAL||proof.publicDownloadChain[0].status!==200
    ||!proof.comparison.containerBytesMatch||!proof.comparison.allEntryNamesAndPayloadsMatch
    ||proof.comparison.localEntries!==13||proof.comparison.downloadedEntries!==13
    ||[proof.comparison.missingEntries,proof.comparison.additionalEntries,proof.comparison.differentEntries].some(v=>v.length))return failure('INTEGRITY_FAILURE');
   const {rows}=await query.query(DCAH_CANDIDATE_READ_SQL,[DCAH_CANDIDATE_RELEASE,input.cvegeo]);
   if(!rows.length)return failure('NOT_FOUND');if(rows.length!==1)return failure('AMBIGUOUS');const r=rows[0];
   if(r.release_id!==DCAH_CANDIDATE_RELEASE||r.status!=='CANDIDATE'||r.source_package_sha256!==PACKAGE||r.asset_sha256!==ASSET
    ||r.compressed_sha256!==COMPRESSED||r.production_eligible!==false||r.official_correspondence!=='UNVERIFIED'
    ||r.cvegeo!==input.cvegeo||r.municipality_code!==input.municipalityCode||r.geometry_srid!==4326
    ||r.geometry_valid!==true||r.geometry_empty!==false||r.geometry_matches_json!==true||!Buffer.isBuffer(r.asset_gzip)
    ||r.asset_gzip.length>3*1024*1024||sha(r.asset_gzip)!==COMPRESSED)return failure('INTEGRITY_FAILURE');
   const raw=gunzipSync(r.asset_gzip,{maxOutputLength:16*1024*1024});if(sha(raw)!==ASSET)return failure('INTEGRITY_FAILURE');
   const collection=JSON.parse(raw.toString('utf8'));
   if(collection.type!=='FeatureCollection'||collection.features.length!==1683||r.manifest?.packageSha256!==PACKAGE
    ||r.manifest?.asset?.uncompressedSha256!==ASSET||r.manifest?.productionAdmission!==false)return failure('INTEGRITY_FAILURE');
   const features=collection.features.filter((f:any)=>f.id===input.cvegeo);
   if(features.length!==1||canonical(features[0])!==canonical(r.feature_json))return failure('INTEGRITY_FAILURE');
   const feature=features[0];
   if(feature.properties.cvegeo!==input.cvegeo||feature.properties.municipalityCode!==input.municipalityCode)return failure('INTEGRITY_FAILURE');
   const envelope=calculateTerritorySweepEnvelope(feature.geometry,{interiorReference:feature.properties.interiorReference});
   if(canonical(envelope)!==canonical(r.envelope))return failure('INTEGRITY_FAILURE');
   return {status:'CANDIDATE_RESOLVED' as const,value:{cvegeo:input.cvegeo,municipalityCode:input.municipalityCode,datasetVersionId:DCAH_CANDIDATE_RELEASE,
    name:feature.properties.name,originalSettlementType:feature.properties.settlementType,geometry:feature.geometry as ReportTerritoryGeometry,envelope,
    geometryFingerprint:sha(canonical(feature.geometry)),sourcePackageSha256:PACKAGE,derivedAssetSha256:ASSET,
    officialSourceCorrespondence:'MATCHED' as const,storedHistoricalSourceCorrespondence:'UNVERIFIED' as const,
    institutionalReviewStatus:'PENDING' as const,visualizationEligibility:'BLOCKED' as const,analysisEligibility:'BLOCKED' as const,productionEligible:false as const}};
  }catch{return failure('TECHNICAL_FAILURE');}
 }
 /** MASTER objects must originate in the caller's freshly authorized server read.
  * Returns migration/review proposals, never writes or an execution scope.
  * A stored VALIDATED label does not confer source or analysis eligibility.
  */
 async function resolveMasterReferences(masterGangId:string,master:any,purpose:'CANDIDATE_REVIEW'|'BASE_CARTOGRAPHY'='CANDIDATE_REVIEW'){
  try{
   if(!master||typeof master!=='object'||Array.isArray(master)||typeof masterGangId!=='string'||!masterGangId.trim()||master.id!==undefined&&master.id!==masterGangId)throw Error();
   if(master?.asociacionesTerritorialesNominalesPendientes?.items?.length>100||master?.zonasInfluenciaDocumentadas?.items?.length>100)throw Error();
   assertPendingNominalAssociations(master?.asociacionesTerritorialesNominalesPendientes,masterGangId);
   assertDocumentedInfluenceZones(master?.zonasInfluenciaDocumentadas,masterGangId);
   const references=[...(master?.asociacionesTerritorialesNominalesPendientes?.items??[]).filter((r:any)=>r.lifecycleStatus==='ACTIVE').map((r:any)=>({kind:'NOMINAL_MIGRATION_PROPOSAL',id:r.associationId,...r})),
    ...(master?.zonasInfluenciaDocumentadas?.items??[]).filter((r:any)=>['PENDING','VALIDATED'].includes(r.reviewStatus)).map((r:any)=>({kind:'DOCUMENTED_REFERENCE_REVIEW',id:r.zoneReferenceId,...r}))];
   if(references.length>100)throw Error();
   const items=[];
   for(const ref of references){
    const binding={referenceId:ref.id,kind:ref.kind,storedDatasetVersionBound:ref.datasetVersionId!==undefined,
      ...(ref.datasetVersionId===undefined?{proposedDatasetVersionId:DCAH_CANDIDATE_RELEASE}:{})};
    if(ref.datasetVersionId!==undefined&&ref.datasetVersionId!==DCAH_CANDIDATE_RELEASE){items.push({...binding,status:'VERSION_CONFLICT' as const});continue;}
    const input={datasetVersionId:DCAH_CANDIDATE_RELEASE,cvegeo:ref.cvegeo,municipalityCode:ref.municipalityCode};
    const result=purpose==='BASE_CARTOGRAPHY'?await readBaseCartographyGeometry(input):await read(input);
    // Reference review remains a candidate review, even when base-map use is authorized.
    items.push({...binding,...result,status:result.status==='BASE_CARTOGRAPHY_RESOLVED'?'CANDIDATE_RESOLVED' as const:result.status});
   }
   return {status:'REVIEW_PROPOSALS_ONLY' as const,masterGangId,items,masterWrites:0 as const,productionEligible:false as const};
  }catch{return {status:'INVALID_MASTER_REFERENCES' as const};}
 }
 /** Limited base-map reader: caller still enforces project access. Does not
  * approve MASTER relations, radii, analyses, final reports or acquisitions. */
 async function readBaseCartographyGeometry(input:Parameters<typeof read>[0]){
  let authorization:ReturnType<typeof readDcahBaseCartographyAuthorization>;
  try{authorization=readDcahBaseCartographyAuthorization();}catch{return {status:'BASE_CARTOGRAPHY_NOT_AUTHORIZED' as const};}
  if(input?.datasetVersionId!==authorization.datasetVersionId)return failure('VERSION_CONFLICT');
  const candidate=await read(input);if(candidate.status!=='CANDIDATE_RESOLVED')return candidate;
  if(candidate.value.sourcePackageSha256!==authorization.sourcePackageSha256||candidate.value.derivedAssetSha256!==authorization.derivedAssetSha256)
   return failure('INTEGRITY_FAILURE');
  return {status:'BASE_CARTOGRAPHY_RESOLVED' as const,value:{...candidate.value,
   visualizationEligibility:'BASE_CARTOGRAPHY_ONLY' as const,
   baseCartographyAuthorization:{decisionReference:authorization.decisionReference,scope:'BASE_CARTOGRAPHY_ONLY' as const},
   gangAssociationsAuthorized:false as const,sweepRadiiAuthorized:false as const,finalReportIncorporationAuthorized:false as const}};
 }
 /** Scoped to colony diagnostics and their phase-two supplements, requested on 2026-10-21.
  * Does not admit this source for other sweeps or modify MASTER associations.
  * Caller must enforce project READ/WRITE/GENERATE_REPORT/ANALYZE_SCINCE. */
 async function readPolygonDiagnosticGeometry(input:Parameters<typeof read>[0]){
  const candidate=await read(input);if(candidate.status!=='CANDIDATE_RESOLVED')return candidate;
  return {status:'DIAGNOSTIC_GEOMETRY_RESOLVED' as const,value:{...candidate.value,
   analysisEligibility:'POLYGON_DIAGNOSTIC_ONLY' as const,
   diagnosticAuthorization:{decisionReference:'polygon-diagnostic-phase1-user-request-20261021',scope:'POLYGON_DIAGNOSTIC_ONLY' as const},
   sweepRadiiAuthorized:false as const,gangAssociationsAuthorized:false as const}};
 }
 /** Phase-two source use is confined to supplementary evidence of an existing
  * colony diagnostic. It does not activate general sweep radii or MASTER claims. */
 async function readPolygonSupplementGeometry(input:Parameters<typeof read>[0]){
  const candidate=await readPolygonDiagnosticGeometry(input);if(candidate.status!=='DIAGNOSTIC_GEOMETRY_RESOLVED')return candidate;
  return {status:'SUPPLEMENT_GEOMETRY_RESOLVED' as const,value:{...candidate.value,
   supplementAuthorization:{decisionReference:'polygon-diagnostic-phase2-user-request-20261021',scope:'POLYGON_DIAGNOSTIC_SUPPLEMENTS_ONLY' as const,
    sources:['DENUE','RSS','GOOGLE','STREETVIEW'] as const,coveringWindowsWithExactPolygonFilter:true as const}}};
 }
 /** Explicit 2026-10-27 user-approved unified sweep scope. Does not admit other
  * analyses, MASTER control claims or persisted radius configurations. The
  * caller must verify current custody READ for every selected MASTER. */
 async function readTerritorialSweepGeometry(input:Parameters<typeof read>[0]){
  const candidate=await read(input);if(candidate.status!=='CANDIDATE_RESOLVED')return candidate;
  return {status:'TERRITORIAL_SWEEP_GEOMETRY_RESOLVED' as const,value:{...candidate.value,
   analysisEligibility:'TERRITORIAL_SWEEP_ONLY' as const,
   territorialSweepAuthorization:{decisionReference:'territorial-sweep-user-request-20261027',scope:'TERRITORIAL_SWEEP_ONLY' as const},
   gangAssociationsAuthorized:false as const,sweepRadiiAuthorized:false as const}};
 }
 return {readCandidateGeometry:read,readBaseCartographyGeometry,readPolygonDiagnosticGeometry,readPolygonSupplementGeometry,readTerritorialSweepGeometry,resolveMasterReferences};
}
