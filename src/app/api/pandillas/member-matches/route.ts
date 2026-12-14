import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {listInstitutionalPandillasLegacyView} from '@/lib/institutionalPandillasReadActions';
import {createMemberMatchReadService} from '@/services/pandillasMemberMatchReadService';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'MEMBER_MATCH_DENIED'},403);
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return reply({error:'MEMBER_MATCH_UNAUTHENTICATED'},401);
 try{
  const text=await request.text();if(text.length>4096)return reply({error:'MEMBER_MATCH_INVALID'},400);
  return reply(await createMemberMatchReadService({list:listInstitutionalPandillasLegacyView}).read(token,JSON.parse(text)));
 }catch(error){const code=error instanceof Error&&/^MEMBER_MATCH_[A-Z_]+$/.test(error.message)?error.message:'MEMBER_MATCH_UNAVAILABLE';return reply({error:code},code==='MEMBER_MATCH_INVALID'?400:409);}
}
