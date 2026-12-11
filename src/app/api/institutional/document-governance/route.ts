import {requiresAiDocumentClassification} from '@/utils/documentClassificationReview';
import {requireDocumentClassificationDecision} from '@/services/documentClassificationService';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {createDocumentGovernanceService} from '@/services/documentGovernanceService';
import {readAnalysis} from '@/modules/incidence-analysis/repository';
import {DOCUMENT_MODULES,type DocumentModule} from '@/utils/documentGovernance';
import {getPool} from '@/lib/db';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'DOCUMENT_ACCESS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value,actor=await resolveInstitutionalSessionIdentity(token);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json'||Number(request.headers.get('content-length'))>4096)return reply({error:'DOCUMENT_REQUEST_INVALID'},400);
 const raw=await request.text();if(Buffer.byteLength(raw)>4096)return reply({error:'DOCUMENT_REQUEST_INVALID'},413);
 const body=JSON.parse(raw);
 if(!body||Object.keys(body).some(key=>!['classification','module','requestId','scopeId','classificationDecisionId'].includes(key))||!Object.hasOwn(DOCUMENT_MODULES,body.module)||typeof body.scopeId!=='string'||!body.scopeId.trim()||typeof body.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(body.requestId))return reply({error:'DOCUMENT_REQUEST_INVALID'},400);
 const documentModule=body.module as DocumentModule;
 if(documentModule==='Min')await readAnalysis(actor.institutionalUserId,body.scopeId);
 else{const access=await authorizeInstitutionalProjectAccess({sessionToken:token,projectId:body.scopeId,action:'GENERATE_REPORT'});if(!access.allowed||access.actor.institutionalUserId!==actor.institutionalUserId)return reply({error:'DOCUMENT_ACCESS_DENIED'},403);}
 const classificationReview=requiresAiDocumentClassification(documentModule)?await requireDocumentClassificationDecision({projectId:body.scopeId,module:documentModule,actorId:actor.institutionalUserId,sessionToken:token,decisionId:typeof body.classificationDecisionId==='string'?body.classificationDecisionId:'',classification:body.classification}):undefined;
 const governance=await createDocumentGovernanceService().issue({module:documentModule,scopeId:body.scopeId,authorId:actor.institutionalUserId,classification:body.classification,requestId:body.requestId,...(classificationReview?{classificationReview}:{}),...(documentModule!=='Min'?{projectId:body.scopeId}:{})});
 if(documentModule==='Min')await getPool().query('UPDATE public.incidence_analysis_processes SET registration=$3 WHERE id=$1 AND owner_id=$2 AND NOT (input ? \'__deletedAt\')',[body.scopeId,actor.institutionalUserId,governance.folio]);
 return reply({governance});
 }catch(error){const code=error instanceof Error?error.message:'';const known=['DOCUMENT_CLASSIFICATION_REQUIRED','DOCUMENT_INITIALS_REQUIRED','DOCUMENT_INITIALS_IN_USE','DOCUMENT_REQUEST_CONFLICT','CLASSIFICATION_DECISION_REQUIRED','CLASSIFICATION_INPUT_CHANGED','CLASSIFICATION_ACCESS_CHANGED'].includes(code);return reply({error:known?code:'DOCUMENT_GOVERNANCE_UNAVAILABLE'},known?400:503);}}
