import 'server-only';
import {createHash} from 'crypto';
import authorization from '@/data/dcah/limited-trial-authorization-20261018.json';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {getInstitutionalAccessPool} from '@/lib/db';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {createPandillasDcahCandidateReader} from './pandillasDcahCandidateReader';
import {parsePandillasReportPlan} from '@/modules/pandillas/pandillasReportPlan';
import {calculateTerritorySweepEnvelope,territoryDistanceMeters} from '@/modules/pandillas/pandillasTerritoryGeometry';
import type {createPandillasReportExecutionContext} from './pandillasReportExecutionContext';
import type {ReportAcquisitionScope} from './pandillasReportAcquisitionCoordinator';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export const limitedTrialAuthorizationHash=()=>createHash('sha256').update(canonical(authorization)).digest('hex');
type Context=Awaited<ReturnType<ReturnType<typeof createPandillasReportExecutionContext>['read']>>;
type Territory=typeof authorization.territories[number];
type ResolvedGeometry=Extract<Awaited<ReturnType<ReturnType<typeof createPandillasDcahCandidateReader>['readBaseCartographyGeometry']>>,{status:'BASE_CARTOGRAPHY_RESOLVED'}>;
export function limitedTrialReferenceProofMatches(row:any,t:Territory){
 return !!row&&row.release_id===authorization.datasetVersionId&&row.status==='CANDIDATE'&&row.source_package_sha256===authorization.sourcePackageSha256
  &&row.asset_sha256==='eb0a67b6ece07b64f387c1562f1bc895c8633d56ab92252ad505fe578d45f485'&&row.compressed_sha256==='c51b2d60d9be667c839562a5c78fb1a370cf325aef21680209522f0e23cf2d57'
  &&row.official_correspondence==='UNVERIFIED'&&row.production_eligible===false&&row.cvegeo===t.cvegeo&&row.municipality_code===t.municipalityCode
  &&row.geometry_srid===4326&&row.geometry_valid===true&&row.geometry_empty===false&&row.geometry_matches_json===true
  &&!!row.feature_json?.geometry&&createHash('sha256').update(canonical(row.feature_json.geometry)).digest('hex')===t.geometryFingerprint;
}
/** A separate, revocable trial decision. The candidate/base source retains its
 * original labels. No global admission, paid provider or certification follows. */
export function createPandillasLimitedTrialService(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;identity:typeof resolveInstitutionalSessionIdentity;
 reader:ReturnType<typeof createPandillasDcahCandidateReader>;
 referenceIsCurrent:(territory:Territory)=>Promise<boolean>;
}>={}){
 const deps={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity,
  reader:createPandillasDcahCandidateReader({query:async(_sql,values)=>getInstitutionalAccessPool().query('SELECT * FROM public.ceipol_dcah_candidate_read($1,$2)',values)}),
  referenceIsCurrent:async(t:Territory)=>{
   const result=await getInstitutionalAccessPool().query('SELECT release_id,status,source_package_sha256,asset_sha256,compressed_sha256,official_correspondence,production_eligible,cvegeo,municipality_code,feature_json,geometry_srid,geometry_valid,geometry_empty,geometry_matches_json FROM public.ceipol_dcah_candidate_read($1,$2)',[authorization.datasetVersionId,t.cvegeo]);
   return result.rows.length===1&&limitedTrialReferenceProofMatches(result.rows[0],t);
  },...overrides};
 // Per coordinator instance only. Authority/context are never cached. On every
 // reuse the restricted SQL function rechecks current source and geometry proof.
 const verifiedGeometry=new Map<string,ResolvedGeometry>();
 return {async resolve(token:unknown,context:Context):Promise<ReportAcquisitionScope|null>{
  const a=authorization;
  if(a.scope!=='LIMITED_TRIAL_ONLY'||JSON.stringify(a.allowedSources)!=='["scince","denue"]'||a.maximumGangsPerRun!==1||a.maximumSourcesPerRun!==1
   ||[a.automaticExecutionAuthorized,a.paidProviderQueriesAuthorized,a.finalReportIncorporationAuthorized,a.certificationAuthorized].some(v=>v!==false))throw Error('REPORT_TRIAL_AUTHORIZATION_INVALID');
  if(context.projectId!==a.projectId||context.selectedGangIds.length!==1||context.gangs.length!==1||context.plan.selectedSources.length!==1
   ||!a.allowedSources.includes(context.plan.selectedSources[0]))return null;
  const selected=context.gangs[0]?.selectedInfluence;
  const territory=a.territories.find(t=>t.gangId===context.selectedGangIds[0]);if(!territory)return null;
  // A saved visual selection cannot broaden the revocable trial authorization.
  if(selected&&(selected.cvegeo!==territory.cvegeo||selected.municipalityCode!==territory.municipalityCode
   ||selected.datasetVersionId!==a.datasetVersionId||selected.geometryFingerprint!==territory.geometryFingerprint
   ||selected.sourcePackageSha256!==a.sourcePackageSha256||selected.decisionReference!==territory.visualDecisionReference))return null;
  let plan;try{plan=parsePandillasReportPlan(context.plan);}catch{return null;}
  const actor=await deps.identity(token);
  if(actor.institutionalUserId!==context.actorId||!['ADMIN','SUPER_ADMIN'].includes(actor.role))return null;
  const gang=context.gangs[0],link=gang.visualReference;
  if(gang.nominal?.items?.length||gang.documented?.items?.length)return null;
  if(!link||gang.id!==territory.gangId||link.cvegeo!==territory.cvegeo||link.datasetVersionId!==a.datasetVersionId
   ||link.geometryFingerprint!==territory.geometryFingerprint||link.decisionReference!==territory.visualDecisionReference)return null;
  const decisionPath=`projects/${a.projectId}/pandillasTrialAuthorizations/${a.decisionReference}`;
  const activeDecision=async()=>{
   const value=(await deps.database().doc(decisionPath).get()).data();
   if(!value||Object.keys(value).sort().join()!=='authorization,authorizationSha256,status'||value.status!=='ACTIVE'
    ||value.authorizationSha256!==limitedTrialAuthorizationHash()||canonical(value.authorization)!==canonical(a))throw Error('REPORT_TRIAL_DECISION_UNAVAILABLE');
  };
  await activeDecision();
  let result=verifiedGeometry.get(territory.cvegeo);
  if(result){if(!await deps.referenceIsCurrent(territory)){verifiedGeometry.delete(territory.cvegeo);throw Error('REPORT_TRIAL_GEOMETRY_UNAVAILABLE');}}
  else{
   const read=await deps.reader.readBaseCartographyGeometry({datasetVersionId:a.datasetVersionId,cvegeo:territory.cvegeo,municipalityCode:territory.municipalityCode});
   if(read.status!=='BASE_CARTOGRAPHY_RESOLVED')throw Error('REPORT_TRIAL_GEOMETRY_UNAVAILABLE');result=read;
  }
  if(result.status!=='BASE_CARTOGRAPHY_RESOLVED'||result.value.geometryFingerprint!==territory.geometryFingerprint
   ||createHash('sha256').update(canonical(result.value.geometry)).digest('hex')!==territory.geometryFingerprint
   ||result.value.sourcePackageSha256!==a.sourcePackageSha256||result.value.productionEligible!==false||result.value.analysisEligibility!=='BLOCKED')throw Error('REPORT_TRIAL_GEOMETRY_UNAVAILABLE');
  const envelope=calculateTerritorySweepEnvelope(result.value.geometry,{interiorReference:territory.center});
  if(territoryDistanceMeters(envelope.center,territory.center)>0.01||envelope.radiusMeters>territory.radiusMeters)throw Error('REPORT_TRIAL_COVERAGE_INVALID');
  verifiedGeometry.set(territory.cvegeo,structuredClone(result));
  await activeDecision();const currentActor=await deps.identity(token);
  if(currentActor.institutionalUserId!==actor.institutionalUserId||currentActor.role!==actor.role)throw Error('REPORT_TRIAL_IDENTITY_CHANGED');
  const snapshotKey=createHash('sha256').update(canonical({context:context.contextFingerprint,authorization:limitedTrialAuthorizationHash(),role:actor.role})).digest('hex');
  return {actorId:context.actorId,projectId:context.projectId,draftVersion:context.draftVersion,snapshotKey,plan,selectedGangIds:[...context.selectedGangIds],
   territories:[{referenceId:a.decisionReference+'-'+territory.cvegeo,datasetVersionId:a.datasetVersionId,geometryFingerprint:territory.geometryFingerprint,
    colonyName:territory.colonyName,gangIds:[territory.gangId],geometry:structuredClone(result.value.geometry),coverage:{center:{...territory.center},radiusMeters:territory.radiusMeters}}]};
 }};
}
