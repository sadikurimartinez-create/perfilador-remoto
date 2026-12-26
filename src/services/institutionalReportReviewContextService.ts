import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {AdminInstitutionalReportPackageRepository} from './institutionalReportAdminRepository';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {isCompleteInstitutionalReportPackage} from './institutionalReportPackageService';
import {readInstitutionalReviewSnapshot} from './institutionalPrivateReviewSnapshot';
import {assertInstitutionalDecisionSnapshot} from './institutionalReportDecisionSnapshot';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
export function createInstitutionalReportReviewContextService(overrides:Partial<{
 authorize:typeof authorizeInstitutionalProjectAccess;resolve:typeof resolveAuthorizedInstitutionalReportSource;
 manifest:(projectId:string,packageId:string)=>ReturnType<AdminInstitutionalReportPackageRepository['get']>;
 seals:(projectId:string,packageId:string)=>Promise<any>;
}>={}){
 const deps={authorize:authorizeInstitutionalProjectAccess,resolve:resolveAuthorizedInstitutionalReportSource,
  manifest:(p:string,id:string)=>new AdminInstitutionalReportPackageRepository().get(p,id),
  seals:async(p:string,id:string)=>(await getInstitutionalAdminDb().collection('projects').doc(p).collection('reportPackageInputs').doc(id).get()).data(),...overrides};
 return {async read(token:unknown,projectId:string,packageId:string){try{
  if(!reportContextId(projectId)||!reportContextId(packageId))throw Error();
  const grant=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!grant.allowed||grant.projectId!==projectId||!grant.actor.institutionalUserId)throw Error();
  const manifest=await deps.manifest(projectId,packageId),seals=await deps.seals(projectId,packageId);
  if(!manifest||manifest.projectId!==projectId||manifest.packageId!==packageId||!['GENERATED','CERTIFIED','PUBLISHED'].includes(manifest.state)||!isCompleteInstitutionalReportPackage(manifest))throw Error();
  const snapshot=await readInstitutionalReviewSnapshot(seals?.reviewSnapshot,projectId,packageId,manifest.version);
  const source=await deps.resolve({projectId,sessionToken:token,...(manifest.generationScope?{includeNativeReviewSources:true}:{})});
  if(source.projectId!==projectId||source.action!=='GENERATE_REPORT'||source.actor.uid!==`user:${grant.actor.institutionalUserId}`)throw Error();
  // Historical review is allowed for the currently authorized reader. Verify
  // the stored snapshot, and report source drift separately; this is not the
  // decision gate, which always resolves the current source again.
  assertInstitutionalDecisionSnapshot(manifest,seals,snapshot,projectId,seals.sourceFingerprint,manifest.generationScope?.originalSourceFingerprint);
  const currentSourceMatchesSnapshot=source.sourceFingerprint===(manifest.generationScope?.originalSourceFingerprint??seals.sourceFingerprint);
  const immutable=(m:any)=>canonicalSemanticValue([m?.projectId,m?.packageId,m?.version,m?.generatedAt,m?.snapshotHash,m?.generationScope,m?.artifacts,m?.lineage]);
  const fresh=await deps.manifest(projectId,packageId),freshSeals=await deps.seals(projectId,packageId);
  if(!fresh||!['GENERATED','CERTIFIED','PUBLISHED'].includes(fresh.state)||immutable(fresh)!==immutable(manifest)||canonicalSemanticValue(freshSeals)!==canonicalSemanticValue(seals))throw Error();
  const access=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!access.allowed||access.projectId!==projectId||access.actor.institutionalUserId!==grant.actor.institutionalUserId)throw Error();
  return {schemaVersion:'INSTITUTIONAL_REPORT_REVIEW_CONTEXT_V1' as const,projectId,packageId,packageVersion:manifest.version,generatedAt:manifest.generatedAt,
   scope:manifest.generationScope??null,documentArtifactReference:manifest.artifacts.executiveReport.storagePath,documentArtifactHash:manifest.artifacts.executiveReport.sha256,
   inputHash:seals.inputHash,modelHash:seals.modelHash,
   institutionalReportInput:snapshot.institutionalReportInput,institutionalDocumentModel:snapshot.institutionalDocumentModel,currentSourceMatchesSnapshot,certificationGranted:false as const,publicationGranted:false as const};
 }catch{throw Error('REPORT_REVIEW_CONTEXT_UNAVAILABLE');}}};
}
