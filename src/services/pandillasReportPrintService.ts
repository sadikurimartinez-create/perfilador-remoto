import 'server-only';import {createHash} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService,readStoredReportDraft} from './pandillasReportDraftService';
import {createPandillasSocioeconomicContextService} from './pandillasSocioeconomicContextService';
import {decodeInstitutionalReviewSnapshot} from './institutionalReportReviewSnapshot';
import {isCompleteInstitutionalReportPackage} from './institutionalReportPackageService';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
const hash=(v:string|Uint8Array)=>'sha256:'+createHash('sha256').update(v).digest('hex');
const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').trim();
function strings(v:any):string[]{return typeof v==='string'?[v]:Array.isArray(v)?v.flatMap(strings):v&&typeof v==='object'?Object.values(v).flatMap(strings):[];}
/** Printing downloads an existing, certified, creator-owned package. Never
 * generates another project's/another report's files or certifies on the fly. */
export function createPandillasReportPrintService(overrides:Partial<{database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;contexts:Pick<ReturnType<typeof createPandillasSocioeconomicContextService>,'read'>}>={}){
 const d={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),contexts:createPandillasSocioeconomicContextService(),...overrides};
 return {async read(token:unknown,projectId:string,version:number,format:'DOCX'|'PDF'){
  if(!['DOCX','PDF'].includes(format))throw Error('REPORT_PRINT_INVALID');const draft=await d.drafts.read(token,projectId);
  if(!draft?.reportIdentity||draft.version!==version)throw Error('REPORT_PRINT_CONFLICT');
  const grant=await d.authorize({sessionToken:token,projectId,action:'READ'});if(!grant.allowed||grant.projectId!==projectId)throw Error('REPORT_PRINT_DENIED');const actor=grant.actor.institutionalUserId;
  const context=await d.contexts.read(token,projectId,version);if(!context)return {status:'BLOCKED' as const,reason:'CONTEXT_NOT_READY'};
  const db=d.database(),packages=await db.collection(`projects/${projectId}/reportPackages`).where('generatedBy.uid','==',`user:${actor}`).limit(101).get();if(packages.docs.length>100)throw Error('REPORT_PRINT_CAPACITY');
  const candidates=packages.docs.map(p=>p.data() as any).filter(p=>isCompleteInstitutionalReportPackage(p)&&p.generationScope?.kind==='SELECTED_EXISTING_FINAL_INPUTS_ONLY').sort((a,b)=>b.version-a.version);
  for(const manifest of candidates){
   const revision=(await db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}/revisions/${manifest.generationScope.draftVersion}`).get()).data();
   if(!revision)continue;const original=readStoredReportDraft(revision,projectId,actor);
   if(original.reportIdentity?.id!==draft.reportIdentity.id||reportDraftFieldsKey(original.plan,original.selectedGangIds)!==reportDraftFieldsKey(draft.plan,draft.selectedGangIds))continue;
   const seals=(await db.doc(`projects/${projectId}/reportPackageInputs/${manifest.packageId}`).get()).data();if(!seals?.reviewSnapshot)continue;
   const snapshot=decodeInstitutionalReviewSnapshot(seals.reviewSnapshot,projectId,manifest.packageId,manifest.version);
   if(hash(canonicalSemanticValue(snapshot.institutionalReportInput)).replace(/^sha256:/,'')!==String(seals.inputHash).replace(/^sha256:/,'')||hash(canonicalSemanticValue(snapshot.institutionalDocumentModel)).replace(/^sha256:/,'')!==String(seals.modelHash).replace(/^sha256:/,''))continue;
   const text=normalize(strings(snapshot.institutionalDocumentModel).join('\n'));
   if(!text.includes(normalize(context.renderedText))||!text.includes(draft.reportIdentity.folio))continue;
   const docx=manifest.artifacts.executiveReport,artifact=format==='PDF'?manifest.artifacts.executivePdf:docx;
   if(!artifact||artifact.state!=='STORED'||format==='PDF'&&(manifest.pdfParity?.status!=='PASS'||!manifest.pdfParity.sourceDocxHashes.includes(docx.sha256)))continue;
   const certifications=await db.collection(`projects/${projectId}/reportCertifications`).where('documentArtifactReference','==',docx.storagePath).limit(21).get();
   const valid=certifications.docs.filter(s=>{const c=s.data();return c.projectId===projectId&&c.status==='CERTIFIED'&&!c.revokedAt&&!c.supersededByCertificationId&&c.documentArtifactHash===docx.sha256&&['ADMIN','SUPER_ADMIN'].includes(c.certifiedBy?.role);});
   if(valid.length!==1)continue;
   const root=`projects/${projectId}/reports/${manifest.packageId}/v${manifest.version}/`;
   if(!artifact.storagePath.startsWith(root)||artifact.storagePath.slice(root.length)!==artifact.filename||/[\\/\u0000-\u001f]/.test(artifact.filename)||artifact.sizeBytes>32*1024*1024)throw Error('REPORT_PRINT_ARTIFACT_INVALID');
   const [meta]=await d.bucket().file(artifact.storagePath).getMetadata();if(String(meta.size)!==String(artifact.sizeBytes))throw Error('REPORT_PRINT_INTEGRITY');
   const [bytes]=await d.bucket().file(artifact.storagePath,{generation:String(meta.generation)}).download({validation:'crc32c'});if(hash(bytes)!==artifact.sha256)throw Error('REPORT_PRINT_INTEGRITY');
   const fresh=await d.drafts.read(token,projectId),freshGrant=await d.authorize({sessionToken:token,projectId,action:'READ'}),cert=(await db.doc(`projects/${projectId}/reportCertifications/${valid[0].id}`).get()).data();
   if(fresh?.version!==version||fresh.reportIdentity?.id!==draft.reportIdentity.id||!freshGrant.allowed||freshGrant.actor.institutionalUserId!==actor||cert?.status!=='CERTIFIED'||cert.revokedAt||cert.supersededByCertificationId)throw Error('REPORT_PRINT_CONFLICT');
   return {status:'READY' as const,bytes,filename:artifact.filename,mime:format==='PDF'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
  }
  return {status:'BLOCKED' as const,reason:'FINAL_REPORT_REVIEW_AND_CONTEXT_BINDING_PENDING'};
 }};
}
