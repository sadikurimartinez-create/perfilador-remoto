import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportReviewedInputService} from './pandillasReportReviewedInputService';
import {createPandillasReportOriginalFileVerificationService} from './pandillasReportOriginalFileVerificationService';
import {createPandillasReportFinalSourceService} from './pandillasReportFinalSourceService';
import {assessSelectedReportLineage} from './pandillasReportSelectedLineageAssessment';
import {assessSelectedInstitutionalContracts} from './pandillasReportSelectedInstitutionalContracts';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {parseSelectedGenerationRequest} from '@/modules/pandillas/pandillasReportSelectedGenerationContract';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {createPandillasReportSelectedFinalContentService} from './pandillasReportSelectedFinalContentService';
import {createPandillasReportSelectedFinalModelsService} from './pandillasReportSelectedFinalModelsService';
import {createPandillasReportSelectedFinalPackageService} from './pandillasReportSelectedFinalPackageService';
import {createPandillasReportSelectedFinalPersistenceService} from './pandillasReportSelectedFinalPersistenceService';
import {materializeAuthorizedVisualSnapshot} from './institutionalVisualAuthorityService';

export function createPandillasReportSelectedGenerationService(overrides:Partial<{
 authorize:typeof authorizeInstitutionalProjectAccess;
 reviewed:ReturnType<typeof createPandillasReportReviewedInputService>;
 originals:ReturnType<typeof createPandillasReportOriginalFileVerificationService>;
 finalSource:ReturnType<typeof createPandillasReportFinalSourceService>;
 persist:(token:unknown,request:ReturnType<typeof parseSelectedGenerationRequest>,actor:string,assessment:ReturnType<typeof assessSelectedInstitutionalContracts>,source:ReturnType<typeof createPandillasReportFinalSourceService>)=>ReturnType<ReturnType<typeof createPandillasReportSelectedFinalPersistenceService>['persist']>;
}>={}){
 const reviewed=overrides.reviewed??createPandillasReportReviewedInputService(),originals=overrides.originals??createPandillasReportOriginalFileVerificationService({inputs:reviewed});
 const authorize=overrides.authorize??authorizeInstitutionalProjectAccess,finalSource=overrides.finalSource??createPandillasReportFinalSourceService();
 const persist=overrides.persist??(async(token,request,actor,assessment,source)=>{
  const content=createPandillasReportSelectedFinalContentService({finalSource:source}),models=createPandillasReportSelectedFinalModelsService({content});
  const packages=createPandillasReportSelectedFinalPackageService({models,visuals:(models,at,source)=>materializeAuthorizedVisualSnapshot(source,at,{models:async()=>models})});
  return createPandillasReportSelectedFinalPersistenceService({packages}).persist(token,request.projectId,request.expectedVersion,actor,assessment,request.analysisIds);
 });
 return {async listAnalyses(token:unknown,projectId:string,version:number){try{
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)throw Error();
  const grant=await authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!grant.allowed||grant.projectId!==projectId||!grant.actor.institutionalUserId)throw Error();
  const bound=await finalSource.prepare(token,projectId,version,grant.actor.institutionalUserId);
  if(bound.status==='BLOCKED')return {projectId,draftVersion:version,status:'BLOCKED' as const,analyses:[],omittedCount:0};
  const rows=bound.input.analyses.map((record,index)=>({id:record.analysisId??record.id??record.outputId,title:typeof record.title==='string'&&record.title.trim()?record.title.slice(0,160):`Análisis revisado ${index+1}`}));
  if(rows.some(row=>typeof row.id!=='string'||!row.id.trim()||row.id!==row.id.trim()||row.id.length>1500)||new Set(rows.map(row=>row.id)).size!==rows.length)throw Error();
  await bound.revalidate();
  return {projectId,draftVersion:version,status:'AVAILABLE' as const,analyses:rows.slice(0,100),omittedCount:Math.max(0,rows.length-100)};
 }catch{throw Error('REPORT_SELECTED_ANALYSES_UNAVAILABLE');}},async generate(token:unknown,raw:unknown){try{
  const request=parseSelectedGenerationRequest(raw),{projectId,expectedVersion,reviewedRefs}=request;
  const grant=await authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});
  if(!grant.allowed||grant.projectId!==projectId||!grant.actor.institutionalUserId)throw Error();const actor=grant.actor.institutionalUserId;
  const selected=await reviewed.prepare(token,projectId,expectedVersion,reviewedRefs,actor),baseline=reviewedMetadataHash(selected);
  if(selected.projectId!==projectId||selected.draftVersion!==expectedVersion||selected.metadataReviewVerified!==true||selected.publicationAllowed!==false
   ||JSON.stringify(selected.items.map(i=>i.reference))!==JSON.stringify(reviewedRefs))throw Error();
  const proof=await originals.verify(token,projectId,expectedVersion,reviewedRefs,actor);if(proof.sourceFingerprint!==baseline)throw Error();
  const assessment=assessSelectedInstitutionalContracts(selected.items,proof.checks,assessSelectedReportLineage(selected.items,proof.checks));
  // The proof already re-reads reviewed metadata around its pinned-file checks;
  // avoid a redundant third full read at every generation checkpoint.
  const checkpoint=async()=>{await proof.revalidate();
   const fresh=await authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!fresh.allowed||fresh.projectId!==projectId||fresh.actor.institutionalUserId!==actor)throw Error();};
  await checkpoint();
  const guarded:typeof finalSource={prepare:async(...args)=>{await checkpoint();const bound=await finalSource.prepare(...args);if(bound.status==='BLOCKED')return bound;
   return {...bound,revalidate:async()=>{await checkpoint();const fresh=await bound.revalidate();await checkpoint();return fresh;}};}};
  // No retry: persistence may have completed even if transport later fails.
  return await persist(token,request,actor,assessment,guarded);
 }catch{throw Error('REPORT_SELECTED_GENERATION_UNCONFIRMED');}}};
}
