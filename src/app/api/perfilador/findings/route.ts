import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {registerPerfiladorHumanFinding} from '@/services/perfiladorHumanFindingService';
import {readBoundedBody,requireSameOrigin} from '@/modules/incidence-analysis/http';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function POST(request:Request){
 try{
  requireSameOrigin(request);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return NextResponse.json({error:'Solicitud inválida.'},{status:400});
  const body=JSON.parse((await readBoundedBody(request,20000)).toString('utf8'));
  const finding=await registerPerfiladorHumanFinding((await cookies()).get('ceipol_session')?.value,body);
  return NextResponse.json({finding},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const messages:Record<string,string>={HUMAN_FINDING_INPUT_INVALID:'Describe una observación concreta de al menos 10 caracteres.',HUMAN_FINDING_ACCESS_DENIED:'No tienes acceso a este expediente.',HUMAN_FINDING_IMAGE_REVIEW_REQUIRED:'Primero valida la imagen y el motivo de tu revisión.',HUMAN_FINDING_IMAGE_IDENTITY_REQUIRED:'Este recurso histórico necesita una identificación de evidencia antes de vincular una observación.',EVIDENCE_REVIEW_SEAL_INVALID:'La imagen cambió desde su validación. Revísala y valida su versión actual.',HUMAN_FINDING_GEOGRAPHY_REQUIRED:'La imagen necesita coordenadas válidas y la geografía del expediente.',ORIGIN_REJECTED:'Origen no permitido.'};
  return NextResponse.json({error:messages[code]||'No se pudo registrar la observación. La imagen se conserva; revisa el estado antes de reintentar.'},{status:code==='ORIGIN_REJECTED'||code==='HUMAN_FINDING_ACCESS_DENIED'?403:messages[code]?409:503});
 }
}
