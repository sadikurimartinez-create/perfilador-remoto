import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {readPerfiladorInstitutionalCut} from '@/services/perfiladorInstitutionalCutService';
import {InstitutionalCutError} from '@/utils/perfiladorInstitutionalCut';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=180;
export async function GET(request:Request){
 const headers={'Cache-Control':'private, no-store',Vary:'Cookie'},token=(await cookies()).get('ceipol_session')?.value;
 if(!token)return NextResponse.json({error:'CYCLE_SESSION_REQUIRED'},{status:401,headers});
 try{
  const q=new URL(request.url).searchParams;
  if([...q.keys()].some(k=>!['from','to'].includes(k))||['from','to'].some(k=>q.getAll(k).length!==1))throw new InstitutionalCutError('period','Selecciona un único periodo completo.');
  return NextResponse.json(await readPerfiladorInstitutionalCut(token,q.get('from')!,q.get('to')!),{headers});
 }catch(e){
  if(e instanceof InstitutionalCutError)return NextResponse.json({error:'CYCLE_CUT_INVALID',message:e.message,fields:{[e.field]:e.message}},{status:e.status,headers});
  return NextResponse.json({error:'CYCLE_SUMMARY_UNAVAILABLE',message:'No se completó el corte. Revisa la sesión y el acceso; no se entregaron resultados parciales.'},{status:403,headers});
 }
}
