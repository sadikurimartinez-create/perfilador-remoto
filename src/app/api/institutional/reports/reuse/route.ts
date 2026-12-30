import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createHash} from 'crypto';
import {findCurrentClassifiedReport} from '@/services/institutionalReportReuseService';
import {validAuthorizationId} from '@/services/institutionalAuthorizationProjectionService';
import {requireDocumentClassificationDecisionSource} from '@/services/documentClassificationService';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {requiresAiDocumentClassification} from '@/utils/documentClassificationReview';
import {DOCUMENT_MODULES,type DocumentModule} from '@/utils/documentGovernance';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {readBoundedBody} from '@/modules/incidence-analysis/http';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=180;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'REPORT_REUSE_DENIED'},{status:403,headers});
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'REPORT_REUSE_UNAUTHENTICATED'},{status:401,headers});
 try{
  const body=JSON.parse((await readBoundedBody(request,4096)).toString('utf8'));
  if(Object.keys(body).sort().join('|')!=='classification|classificationDecisionId|module|projectId'||!validAuthorizationId(body.projectId)||!Object.hasOwn(DOCUMENT_MODULES,body.module)||!requiresAiDocumentClassification(body.module as DocumentModule))throw Error('REPORT_REUSE_INVALID');
  const reportModule=body.module as 'Per'|'Geo'|'Inu',actor=await resolveInstitutionalSessionIdentity(token),{review,source}=await requireDocumentClassificationDecisionSource({projectId:body.projectId,module:reportModule,actorId:actor.institutionalUserId,sessionToken:token,decisionId:body.classificationDecisionId,classification:body.classification});
  // The decision check already verified the complete source and image bindings.
  // Compare packages against that same request-scoped snapshot instead of
  // downloading the graph a second time. Downloads retain their own access checks.
  const manifest=await findCurrentClassifiedReport(token,body.projectId,body.classification,{source:async()=>source},review);
  if(manifest){
   const hash=(v:unknown)=>createHash('sha256').update(canonicalSemanticValue(v)).digest('hex'),db=getInstitutionalAdminDb(),event={projectId:body.projectId,module:reportModule,actorId:actor.institutionalUserId,decisionId:review.decisionId,originalDecisionId:manifest.documentGovernance?.classificationReview?.decisionId??null,packageId:manifest.packageId,packageVersion:manifest.version,manifestSha256:hash(manifest),action:'HUMAN_CLASSIFICATION_REVIEW_REUSED_IMMUTABLE_REPORT'},ref=db.doc('document_classification_reuse_events/'+hash([body.projectId,review.decisionId,manifest.packageId]));
   await db.runTransaction(async tx=>{if(!(await tx.get(ref)).exists)tx.create(ref,{...event,eventHash:hash(event),createdAt:new Date().toISOString()});});
  }
  return NextResponse.json({manifest},{headers});
 }catch{return NextResponse.json({error:'REPORT_REUSE_UNAVAILABLE'},{status:409,headers});}
}
