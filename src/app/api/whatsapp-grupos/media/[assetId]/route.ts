import {cookies} from 'next/headers';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {whatsappOperations} from '@/services/whatsappOperationsClient';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(_req:Request,context:{params:Promise<{assetId:string}>}){try{
 const actor=await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
 if(!['ADMIN','SUPER_ADMIN'].includes(actor.role))return new Response(null,{status:403});
 const {assetId}=await context.params;if(!/^[a-f0-9-]{36}$/.test(assetId))return new Response(null,{status:400});
 const result=await whatsappOperations({action:'media',actorId:actor.institutionalUserId,assetId});
 if(!['image/jpeg','image/png','image/webp','image/gif'].includes(result.mimeType))return new Response(null,{status:415});
 return new Response(new Uint8Array(Buffer.from(result.data,'base64')),{headers:{'Content-Type':result.mimeType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'}});
 }catch(error){return new Response(null,{status:error instanceof Error&&error.message==='PROJECT_ACCESS_UNAUTHENTICATED'?401:503});}}
