import {queryPerfiladorDenueCircle} from '@/services/perfiladorDenueCircleQuery';
import {randomUUID} from 'crypto';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {perfiladorAnalysisArea} from '@/utils/perfiladorAnalysisArea';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import {getDenueData} from '@/lib/osintActions';
import {readBoundedBody,requireSameOrigin} from '@/modules/incidence-analysis/http';
import {stagePerfiladorDenueQuery,incorporatePerfiladorDenueQuery,readPerfiladorDenueContext} from '@/services/perfiladorDenueContextService';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 const reference=randomUUID();
 try{
  requireSameOrigin(request);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Solicitud DENUE inválida.',reference},400);
  const body=JSON.parse((await readBoundedBody(request,8192)).toString('utf8'));
  const access=await authorizeInstitutionalProjectAccess({projectId:body?.projectId,action:body?.action==='incorporate'?'WRITE':'READ',sessionToken:(await cookies()).get('ceipol_session')?.value});
  if(!access.allowed)return reply({error:'La sesión no tiene acceso a este expediente. Inicia sesión nuevamente si expiró.',reference},403);
  if(body.action==='incorporate'){
   const result=await incorporatePerfiladorDenueQuery(access.projectId,access.actor.institutionalUserId,body.reference);
   return reply({...result,summary:'El contexto DENUE reúne '+result.count+' establecimientos compatibles con la geografía del expediente. Catálogo económico observado; no acredita delitos ni riesgo por sí solo.',reference});
  }
  if(typeof body.lat!=='number'||typeof body.lng!=='number'||typeof body.radiusMeters!=='number')return reply({error:'Las coordenadas y el radio deben ser números válidos.',reference},400);
  const area=perfiladorAnalysisArea({...access.project,canonicalGeography:deserializeCanonicalGeographyFromFirestore(access.project.canonicalGeography as any)});
  if(!area)return reply({error:'Confirma la geografía del expediente antes de consultar DENUE.',reference},409);
  const {lat,lng}=area.center, radius=area.radiusMeters;
  const result=await queryPerfiladorDenueCircle(area);
  if(!result.exito)console.error(JSON.stringify({event:'PERFILADOR_DENUE_QUERY_FAILED',reference,status:result.denueStatus,reason:result.sanitizedFailureReason}));
  if(result.exito&&result.denueStatus==='SUCCESS')await stagePerfiladorDenueQuery({projectId:access.projectId,actorId:access.actor.institutionalUserId,reference,geography:access.project.canonicalGeography,result});
  const {pois:_,...preview}=result as any;
  return reply({...preview,previewObservation:result.pois?.find((p:any)=>p.sourceEvidenceId && !p.sourceEvidenceId.startsWith("denue:invalid:")) ?? null,projectId:access.projectId,reference},result.exito?200:result.denueStatus==='NOT_ELIGIBLE'?400:502);
 }catch(error){
  if((error as {code?:string})?.code==='ORIGIN_REJECTED')return reply({error:'Origen de consulta no permitido.',reference},403);
  const code=error instanceof Error?error.message:'';
  const messages:Record<string,string>={DENUE_CONTEXT_QUERY_EXPIRED:'La consulta venció. Consulta DENUE nuevamente antes de incorporarla.',DENUE_CONTEXT_GEOGRAPHY_REQUIRED:'Confirma la geografía del expediente antes de consultar DENUE.',DENUE_CONTEXT_GEOGRAPHY_CHANGED:'La geografía cambió. Consulta DENUE nuevamente para el territorio actual.',DENUE_CONTEXT_NO_COMPATIBLE_POIS:'Los establecimientos recibidos están fuera de la geografía del expediente.',DENUE_CONTEXT_CHANGED_RETRY:'Otro contexto se incorporó durante esta operación. Vuelve a pulsar Aceptar.',DENUE_CONTEXT_CAPACITY_EXCEEDED:'El volumen supera la capacidad de esta consulta. No se guardaron resultados parciales.'};
  if(messages[code])return reply({error:messages[code],reference},409);
  console.error(JSON.stringify({event:'PERFILADOR_DENUE_REQUEST_FAILED',reference}));
  return reply({error:'No se pudo completar la consulta DENUE. Vuelve a intentarlo.',reference},503);
 }
}
export async function GET(request:Request){
 try{
  const url=new URL(request.url),access=await authorizeInstitutionalProjectAccess({projectId:url.searchParams.get('projectId'),action:'READ',sessionToken:(await cookies()).get('ceipol_session')?.value});
  if(!access.allowed)return reply({error:'Acceso no autorizado.'},403);
  const offset=Number(url.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0)return reply({error:'Página inválida.'},400);
  const parent=(await getInstitutionalAdminDb().doc('projects/'+access.projectId).get()).data();
  if(!parent||parent.deleted||parent.estado==='ARCHIVADO'||parent.status==='ARCHIVADO')return reply({error:'Expediente no disponible.'},403);
  const result=await readPerfiladorDenueContext(access.projectId,parent),limit=250;
  return reply({contextRef:result.contextRef,stale:result.stale,pois:result.pois.slice(offset,offset+limit),total:result.pois.length,hasMore:offset+limit<result.pois.length});
 }catch{return reply({error:'No se pudo recuperar el contexto DENUE completo.'},503);}
}
