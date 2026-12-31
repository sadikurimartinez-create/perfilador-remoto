import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {createPandillasWhatsappReviewService} from '@/services/pandillasWhatsappReviewService';
import {createPandillasWhatsappWorker} from '@/services/pandillasWhatsappWorker';
import type {WaFindingState} from '@/modules/pandillas/whatsappReview';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=180;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
function failure(error:unknown){
 const raw=error instanceof Error?error.message:'',code=/^(WA_REVIEW_|PANDILLAS_|MEMBER_LINK_|GANG_|PROJECT_ACCESS_)[A-Z0-9_]{1,100}$/.test(raw)?raw:'WA_REVIEW_UNAVAILABLE';
 const status=raw==='PROJECT_ACCESS_UNAUTHENTICATED'?401:/ACCESS_DENIED|REVOKED|IDENTITY_NOT_FOUND/.test(raw)?403:/CONFLICT|VERSION|SOURCE_CHANGED|REPLACEMENT_CONFIRMATION|POSSIBLE_DUPLICATE/.test(raw)?409:/INPUT_INVALID|NAME_REQUIRED/.test(raw)?400:raw==='WA_REVIEW_NOT_FOUND'?404:503;
 return reply({ok:false,error:code},status);
}
export async function GET(request:Request){try{
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'PROJECT_ACCESS_UNAUTHENTICATED'},401);
 const query=new URL(request.url).searchParams,service=createPandillasWhatsappReviewService();
 if([...query.keys()].some(key=>!['findingId','context','gangId','status','cursor','memberPhotos','relatedPhotos'].includes(key)))return reply({error:'WA_REVIEW_INPUT_INVALID'},400);
 const findingId=query.get('findingId');
 if(query.has('relatedPhotos')){if(query.get('relatedPhotos')!=='true'||!findingId||[...query.keys()].sort().join()!=='findingId,relatedPhotos')return reply({error:'WA_REVIEW_INPUT_INVALID'},400);return reply(await service.relatedPhotos(token,findingId));}
 if(query.has('memberPhotos')){if(query.get('memberPhotos')!=='true'||!findingId||[...query.keys()].sort().join()!=='findingId,memberPhotos')return reply({error:'WA_REVIEW_INPUT_INVALID'},400);return reply(await service.memberPhotoTarget(token,findingId));}
 if(findingId)return reply(query.get('context')==='true'?await service.options(token,findingId,query.get('gangId')??undefined):await service.detail(token,findingId));
 return reply(await service.list(token,(query.get('status')??'PENDING') as WaFindingState,query.get('cursor')??undefined,query.get('gangId')??undefined));
}catch(error){return failure(error);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'WA_REVIEW_ACCESS_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'PROJECT_ACCESS_UNAUTHENTICATED'},401);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'WA_REVIEW_INPUT_INVALID'},400);
 const reader=request.body?.getReader();if(!reader)return reply({error:'WA_REVIEW_INPUT_INVALID'},400);
 const parts:Uint8Array[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>16000){await reader.cancel();return reply({error:'REQUEST_TOO_LARGE'},413);}parts.push(part.value);}
 let body:any;try{body=JSON.parse(Buffer.concat(parts).toString());}catch{return reply({error:'WA_REVIEW_INPUT_INVALID'},400);}
 const service=createPandillasWhatsappReviewService();
 if(body?.action==='RUN'&&Object.keys(body).sort().join()==='action,requestId'){
  const actor=await service.access(token,true);return reply(await createPandillasWhatsappWorker().enqueue(actor.institutionalUserId,body.requestId),202);
 }
 if(body?.action==='PREVIEW'&&Object.keys(body).sort().join()==='action,choice,expectedVersion,findingId')return reply(await service.prepare(token,body.findingId,body.expectedVersion,body.choice));
 if(body?.action==='APPLY'&&Object.keys(body).sort().join()==='action,planId')return reply(await service.apply(token,body.planId));
 if(body?.action==='DECIDE'&&Object.keys(body).sort().join()==='action,expectedVersion,findingId,note,operationId,status')return reply(await service.decide(token,body.findingId,body.expectedVersion,body.status,body.note,body.operationId));
 return reply({error:'WA_REVIEW_INPUT_INVALID'},400);
}catch(error){return failure(error);}}
