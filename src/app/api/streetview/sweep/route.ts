import {perfiladorInterestRadius} from '@/utils/perfiladorAnalysisArea';
import {PERFILADOR_STREET_VIEW_SWEEP_ENABLED,PERFILADOR_STREET_VIEW_SUSPENSION_MESSAGE} from '@/utils/perfiladorStreetViewPolicy';
import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {signSession,verifySession} from '@/utils/authCrypto';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {acquireStreetViewRoadPlan,inspectSweepPoint} from '@/lib/streetViewSweepProvider';
import {resolvePerfiladorSweepGeography} from '@/services/perfiladorMultimodalSweep';
import {inPerfiladorSweepArea,planPerfiladorSweepCoverage} from '@/utils/perfiladorSweepCoverage';
import {issuePerfiladorSweepReceipt} from '@/services/perfiladorSweepReceipt';
export const runtime='nodejs';
export const maxDuration=120;
export async function POST(request:Request){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'STREET_VIEW_ORIGIN_DENIED'},403);
  const text=await request.text();if(Buffer.byteLength(text)>2000000)return reply({error:'STREET_VIEW_REQUEST_TOO_LARGE'},413);
  const body=JSON.parse(text);
  const continuation=typeof body.continuation==='string'?verifySession(body.continuation):null;
  if(!PERFILADOR_STREET_VIEW_SWEEP_ENABLED&&(body.perfiladorSector!==undefined||continuation?.geographyFingerprint))return reply({error:'PERFILADOR_STREET_VIEW_SUSPENDED',message:PERFILADOR_STREET_VIEW_SUSPENSION_MESSAGE},503);
  const action=body.perfiladorSector!==undefined||continuation?.geographyFingerprint?'WRITE':'READ';
  const access=await authorizeInstitutionalProjectAccess({projectId:body.projectId,action,sessionToken:(await cookies()).get('ceipol_session')?.value});
  if(!access.allowed)return reply({error:'STREET_VIEW_ACCESS_DENIED'},403);
  const actorId=access.actor.institutionalUserId;
  const receipt = (state:any) => issuePerfiladorSweepReceipt({projectId:access.projectId,actorId,
   geographyFingerprint:state.geographyFingerprint,kind:'STREET_VIEW',result:{sector:state.sector,
    planId:state.plan.planId,roadSource:state.plan.sources,roadReferenceYear:state.plan.roadReferenceYear,
    roadSourceSha256:state.plan.roadSourceSha256,counts:state.counts,totalSamples:state.plan.points.length,
    observations:state.observations,limitations:['Muestreo de vías de INEGI a intervalos de hasta 40 m. Las imágenes son observaciones de Google Street View y requieren cotejo humano.']}});
  if(!body.continuation){
   const scope=body.perfiladorSector===undefined?null:resolvePerfiladorSweepGeography(access.project.canonicalGeography,perfiladorInterestRadius(access.project));
   const sector=scope&&Number.isInteger(body.perfiladorSector)?planPerfiladorSweepCoverage(scope.geography,perfiladorInterestRadius(access.project))[body.perfiladorSector]:null;
   if(scope&&!sector)return reply({error:'STREET_VIEW_SECTOR_INVALID'},400);
   const original=await acquireStreetViewRoadPlan(sector?{...sector,colonyName:'Expediente · sector '+(body.perfiladorSector+1)}:body.circle);
   const plan=scope?{...original,points:original.points.filter(point=>inPerfiladorSweepArea(scope.geography,point,perfiladorInterestRadius(access.project)))}:original;
   const state={purpose:'STREET_VIEW_SWEEP_V1',projectId:access.projectId,actorId,expiresAt:Date.now()+7200000,plan,cursor:0,seen:[],counts:{analyzed:0,noImagery:0,outsideArea:0,duplicates:0,failed:0},
    ...(scope?{geographyFingerprint:scope.fingerprint,sector:body.perfiladorSector,observations:[]}:{})};
   return reply({plan:{planId:plan.planId,circle:plan.circle,totalSamples:plan.points.length,roadMeters:scope?null:plan.roadMeters,spacingMeters:plan.spacingMeters,sources:plan.sources,roadReferenceYear:plan.roadReferenceYear,roadSourceSha256:plan.roadSourceSha256},continuation:plan.points.length?signSession(state):null,status:plan.points.length?'PLANNED':'NO_ROADS',...(scope&&!plan.points.length?{receipt:receipt(state)}:{})});
  }
  if(typeof body.continuation!=='string')return reply({error:'STREET_VIEW_CONTINUATION_INVALID'},400);
  const state=continuation;
  if(!state||state.purpose!=='STREET_VIEW_SWEEP_V1'||state.projectId!==access.projectId||state.actorId!==actorId||state.expiresAt<Date.now())return reply({error:'STREET_VIEW_CONTINUATION_INVALID'},400);
  const scope=state.geographyFingerprint?resolvePerfiladorSweepGeography(access.project.canonicalGeography,perfiladorInterestRadius(access.project)):null;
  if(scope&&scope.fingerprint!==state.geographyFingerprint)return reply({error:'STREET_VIEW_GEOGRAPHY_CHANGED'},409);
  const seen=new Set<string>(state.seen);
  const results:unknown[]=[];
  const points=state.plan.points.slice(state.cursor,state.cursor+8);
  if(!points.length)return reply({error:'STREET_VIEW_CONTINUATION_INVALID'},400);
  await Promise.all(points.map(async (point:any)=>{
  try{
   const result=scope?await inspectSweepPoint(state.plan.circle,point,seen,undefined,undefined,pano=>inPerfiladorSweepArea(scope.geography,pano,perfiladorInterestRadius(access.project))):
    await inspectSweepPoint(state.plan.circle,point,seen);
   results.push(result);
   if(scope&&result.status==='ANALYZED'&&state.observations.length<12)state.observations.push({
    panoId:result.panoId,coordinates:result.coordinates,date:result.captureDate,
    captures:result.captures.map(capture=>({heading:capture.heading,reference:capture.imageReference,sha256:capture.imageSha256,
     labels:capture.labels.slice(0,6).map(label=>String(typeof label==='string'?label:(label as any).description??'').slice(0,100)).filter(Boolean)})),
   });
   const counter={ANALYZED:'analyzed',NO_IMAGERY:'noImagery',OUTSIDE_AREA:'outsideArea',DUPLICATE:'duplicates'}[result.status];state.counts[counter]++;
  }catch{
   state.counts.failed++;results.push({sampleId:point.id,sampleCoordinates:{lat:point.lat,lng:point.lng},status:'FAILED',error:'STREET_VIEW_POINT_ACQUISITION_FAILED'});
  }
  }));
  state.cursor+=points.length;state.seen=[...seen];const complete=state.cursor===state.plan.points.length;
  return reply({planId:state.plan.planId,status:complete?'FINISHED':'IN_PROGRESS',processed:state.cursor,totalSamples:state.plan.points.length,counts:state.counts,results,coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE',continuation:complete?null:signSession(state),...(scope&&complete?{receipt:receipt(state)}:{})});
 }catch{return reply({error:'STREET_VIEW_SWEEP_UNAVAILABLE'},503);}
}
