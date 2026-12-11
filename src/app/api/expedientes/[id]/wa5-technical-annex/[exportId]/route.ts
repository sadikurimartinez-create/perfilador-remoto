import 'server-only';
import {cookies} from 'next/headers';
import {readWa5TechnicalAnnex} from '@/services/wa5Curation';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{id:string;exportId:string}>}){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie'};
 try{const {id,exportId}=await params,value=await readWa5TechnicalAnnex({projectId:id,exportId,sessionToken:(await cookies()).get('ceipol_session')?.value});
 return new Response(JSON.stringify(value),{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="WA5-anexo-'+value.exportId+'.json"'}});
 }catch(e){return Response.json({error:e instanceof Error&&e.message==='WA5_ANNEX_DENIED'?'WA5_ANNEX_DENIED':'WA5_ANNEX_UNAVAILABLE'},{status:e instanceof Error&&e.message==='WA5_ANNEX_DENIED'?403:503,headers});}
}
