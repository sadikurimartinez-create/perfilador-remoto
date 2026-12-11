import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createMemberTransferService} from '@/services/pandillasMemberTransferService';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'TRANSFER_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'TRANSFER_UNAUTHENTICATED'},401);
 try{const text=await request.text();if(text.length>4096)return reply({error:'TRANSFER_INVALID'},400);return reply(await createMemberTransferService().transfer(token,JSON.parse(text)));}
 catch(error){const code=error instanceof Error&&/^TRANSFER_[A-Z_]+$/.test(error.message)?error.message:'TRANSFER_UNCONFIRMED';return reply({error:code},409);}
}
