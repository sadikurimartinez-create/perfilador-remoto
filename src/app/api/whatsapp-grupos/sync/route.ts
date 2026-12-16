import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {whatsappOperations} from '@/services/whatsappOperationsClient';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(req:Request){try{
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({ok:false,error:'ORIGIN_NOT_ALLOWED'},403);
 const actor=await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
 if(!['ADMIN','SUPER_ADMIN'].includes(actor.role))return reply({ok:false,error:'WA_ACCESS_DENIED'},403);
 const raw=await req.text();if(Buffer.byteLength(raw)>8192)return reply({ok:false,error:'REQUEST_TOO_LARGE'},413);
 const body=JSON.parse(raw);const groupIds=body.groupIds??(Array.isArray(body.groups)?body.groups.map((g:{id:string})=>g.id):undefined);
 if(groupIds!==undefined&&(!Array.isArray(groupIds)||groupIds.length>50||groupIds.some((id:unknown)=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))))return reply({ok:false,error:'INVALID_GROUPS'},400);
 if(typeof body.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(body.requestId))return reply({ok:false,error:'REQUEST_ID_REQUIRED'},400);
 return reply(await whatsappOperations({action:'sweep',actorId:actor.institutionalUserId,requestId:body.requestId,...(groupIds?{groupIds}:{})}),202);
 }catch(error){const code=error instanceof Error?error.message:'';return reply({ok:false,error:code==='PROJECT_ACCESS_UNAUTHENTICATED'?'AUTHENTICATION_REQUIRED':['WHATSAPP_PAIRING_REQUIRED','WHATSAPP_CAPTURE_NOT_CONNECTED'].includes(code)?code:'WA_OPERATIONS_UNAVAILABLE'},code==='PROJECT_ACCESS_UNAUTHENTICATED'?401:503);}}
