import {perfiladorAiFailure} from '@/utils/perfiladorAiFailure';
import {readBoundedBody} from '@/modules/incidence-analysis/http';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {proposeDocumentClassification,confirmDocumentClassification} from '@/services/documentClassificationService';
import {requiresAiDocumentClassification,type ClassificationReviewModule} from '@/utils/documentClassificationReview';
import {validAuthorizationId} from '@/services/institutionalAuthorizationProjectionService';
import {DOCUMENT_MODULES,type DocumentModule} from '@/utils/documentGovernance';
import {randomUUID} from 'node:crypto';
import {classificationPreparationFailure} from '@/utils/documentClassificationFailure';
import {AutomaticProductError} from '@/services/perfiladorAutomaticProductService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(request:Request){const correlationId=randomUUID();try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'CLASSIFICATION_ACCESS_DENIED'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'CLASSIFICATION_REQUEST_INVALID'},400);
 const raw=(await readBoundedBody(request,4096)).toString('utf8');
 const body=JSON.parse(raw),token=(await cookies()).get('ceipol_session')?.value;
 if(!body||!validAuthorizationId(body.projectId)||!Object.hasOwn(DOCUMENT_MODULES,body.module)||!requiresAiDocumentClassification(body.module as DocumentModule))return reply({error:'CLASSIFICATION_REQUEST_INVALID'},400);
 const common={projectId:body.projectId,module:body.module as ClassificationReviewModule,sessionToken:token};
 if(body.action==='PROPOSE'){
  if(Object.keys(body).some(k=>!['action','projectId','module','retry'].includes(k))||body.retry!==undefined&&typeof body.retry!=='boolean')return reply({error:'CLASSIFICATION_REQUEST_INVALID'},400);
  const proposal=await proposeDocumentClassification({...common,retry:body.retry,signal:request.signal});return reply({proposal},proposal.status==='PROCESSING'?202:200);
 }
 if(body.action==='CONFIRM'){
  if(Object.keys(body).some(k=>!['action','projectId','module','proposalId','requestId','mode','classification','reason'].includes(k))||!['ACCEPT','RECLASSIFY'].includes(body.mode)||!/^[a-f0-9]{64}$/.test(body.proposalId)||!/^[a-f0-9-]{36}$/.test(body.requestId))return reply({error:'CLASSIFICATION_REQUEST_INVALID'},400);
  const review=await confirmDocumentClassification({...common,proposalId:body.proposalId,requestId:body.requestId,mode:body.mode,classification:body.classification,reason:body.reason});return reply({review});
 }
 return reply({error:'CLASSIFICATION_REQUEST_INVALID'},400);
 }catch(error){if(error instanceof AutomaticProductError)return reply({error:error.fields.map(f=>f.message).join('\n'),code:error.code,phase:'PREPARATION',fields:error.fields,targetId:error.fields[0]?.field,correlationId},409);const preparation=classificationPreparationFailure(error,correlationId);if(preparation){const {diagnostic,...publicFailure}=preparation;console.error('[CLASSIFICATION PREPARATION]',JSON.stringify({correlationId,code:preparation.code,...diagnostic}));return reply(publicFailure,409);}if((error as any)?.code==='BODY_TOO_LARGE')return reply({error:'CLASSIFICATION_REQUEST_INVALID'},413);if(error instanceof SyntaxError)return reply({error:'CLASSIFICATION_REQUEST_INVALID'},400);const code=error instanceof Error?error.message:'';
 const aiFailure=perfiladorAiFailure(error);if(aiFailure)return reply(aiFailure,503);const messages:Record<string,string>={CLASSIFICATION_REASON_REQUIRED:'Explica brevemente por qué reclasificas el informe (10 a 600 caracteres).',CLASSIFICATION_INPUT_CHANGED:'Cambió la información del expediente. Solicita una nueva propuesta antes de imprimir.',CLASSIFICATION_ACCESS_CHANGED:'Cambió la sesión o el permiso. Vuelve a abrir el expediente.',CLASSIFICATION_DOCUMENT_CAPACITY:'El documento supera el presupuesto de una revisión de IA. No se inició un barrido por lotes ni se omitió contenido.',CLASSIFICATION_IMAGE_CAPACITY:'Las imágenes superan el presupuesto visual de esta revisión. No se inició un barrido adicional.',CLASSIFICATION_RETRY_BUDGET:'Se alcanzó el límite de reintentos de esta revisión. Espera cinco minutos antes de volver a intentarlo.'};
 const known=Object.hasOwn(messages,code),status=/ACCESS|UNAUTHENTICATED|DENIED/.test(code)?403:/INPUT_CHANGED|IMAGE_CHANGED|REQUEST_CONFLICT/.test(code)?409:/REASON_REQUIRED|REVIEW_INVALID|PROPOSAL_INVALID|CLASSIFICATION_REQUIRED/.test(code)?400:/CAPACITY|RETRY_BUDGET/.test(code)?422:503;
 return reply({error:known?messages[code]:'No se pudo completar la revisión de clasificación. Tu expediente se conserva; puedes reintentar.',code:known?code:'CLASSIFICATION_SERVICE_UNAVAILABLE'},status);
 }}
