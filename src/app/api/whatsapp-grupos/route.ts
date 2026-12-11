import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {whatsappOperations} from '@/services/whatsappOperationsClient';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
async function whatsappActor(){
  const actor=await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
  if(!['ADMIN','SUPER_ADMIN'].includes(actor.role))throw Error('WA_ACCESS_DENIED');
  return actor;
}
export async function GET(){
  try{const actor=await whatsappActor();return reply(await whatsappOperations({action:'list',actorId:actor.institutionalUserId}));}
  catch(error){const code=error instanceof Error?error.message:'';return reply({ok:false,error:code==='WA_ACCESS_DENIED'?'WA_ACCESS_DENIED':code==='PROJECT_ACCESS_UNAUTHENTICATED'?'AUTHENTICATION_REQUIRED':'WA_OPERATIONS_UNAVAILABLE'},code==='WA_ACCESS_DENIED'?403:code==='PROJECT_ACCESS_UNAUTHENTICATED'?401:503);}
}
