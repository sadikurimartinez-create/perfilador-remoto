import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {parseSelectedGenerationRequest} from '@/modules/pandillas/pandillasReportSelectedGenerationContract';
import {createPandillasReportSelectedGenerationService} from '@/services/pandillasReportSelectedGenerationService';
import {encodeReportBoundaryValue} from '@/utils/institutionalReportBoundaryTransport';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {assertDocumentGovernance} from '@/utils/documentGovernance';
import {createDocumentGovernanceService} from '@/services/documentGovernanceService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=180;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_SELECTED_GENERATION_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_SELECTED_GENERATION_UNAUTHENTICATED'},401);
 let input:ReturnType<typeof parseSelectedGenerationRequest>;
 try{
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw Error();
  const reader=request.body?.getReader();if(!reader)throw Error();const chunks:Uint8Array[]=[];let size=0;
  try{for(;;){const item=await reader.read();if(item.done)break;size+=item.value.length;if(size>32768){await reader.cancel();return reply({error:'REPORT_SELECTED_GENERATION_INVALID'},413);}chunks.push(item.value);}}finally{reader.releaseLock();}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const {documentRequestId,...selection}=body;
  input=parseSelectedGenerationRequest(selection);
  const grant=await authorizeInstitutionalProjectAccess({sessionToken:token,projectId:input.projectId,action:'GENERATE_REPORT'});
  if(!grant.allowed)return reply({error:'REPORT_SELECTED_GENERATION_DENIED'},403);
  const governance=await createDocumentGovernanceService().read('Pan',input.projectId,grant.actor.institutionalUserId,documentRequestId);assertDocumentGovernance(governance);
  if(governance.module!=='Pan'||governance.requestId!==documentRequestId||governance.authorId!==grant.actor.institutionalUserId)return reply({error:'DOCUMENT_CLASSIFICATION_REQUIRED'},400);
 }catch{return reply({error:'REPORT_SELECTED_GENERATION_INVALID'},400);}
 try{
  const result=await createPandillasReportSelectedGenerationService().generate(token,input);
  if(result.status==='BLOCKED')return reply({error:'REPORT_INSTITUTIONAL_INPUT_NOT_READY',scope:'SELECTED_EXISTING_FINAL_INPUTS_ONLY',artifactsGenerated:false},409);
  const artifacts=result.artifacts;
  return reply(await encodeReportBoundaryValue({manifest:result.manifest,scope:result.scope,draftVersion:result.draftVersion,artifacts:{
   ...(input.format!=='PDF'?{executiveReport:artifacts.executiveReport,technicalAnnex:artifacts.technicalAnnex}:{}),
   ...(input.format!=='DOCX'?{executivePdf:artifacts.executivePdf,technicalAnnexPdf:artifacts.technicalAnnexPdf}:{})}}));
 }catch{return reply({error:'REPORT_SELECTED_GENERATION_UNCONFIRMED'},503);}
}
export async function GET(request:Request){try{
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(origin&&origin!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'REPORT_SELECTED_GENERATION_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'REPORT_SELECTED_GENERATION_UNAUTHENTICATED'},401);
 if([...url.searchParams.keys()].sort().join()!=='expectedVersion,projectId')return reply({error:'REPORT_SELECTED_GENERATION_INVALID'},400);
 const version=url.searchParams.get('expectedVersion')!;if(!/^[1-9][0-9]*$/.test(version))return reply({error:'REPORT_SELECTED_GENERATION_INVALID'},400);
 return reply(await createPandillasReportSelectedGenerationService().listAnalyses(token,url.searchParams.get('projectId')!,Number(version)));
 }catch{return reply({error:'REPORT_SELECTED_ANALYSES_UNAVAILABLE'},503);}}
