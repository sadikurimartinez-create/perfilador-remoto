import {perfiladorAiFailure} from '@/utils/perfiladorAiFailure';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {executeOrderedAnalysis} from '@/services/perfiladorOrderedAnalysis';
import {requireSameOrigin,readBoundedBody} from '@/modules/incidence-analysis/http';
import type {PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=180;
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
async function run(request:Request,params:Promise<{id:string}>,write:boolean){try{
 const {id}=await params;if(write)requireSameOrigin(request);
 const body=write?JSON.parse((await readBoundedBody(request,4096)).toString('utf8')):Object.fromEntries(new URL(request.url).searchParams);
 const result=await executeOrderedAnalysis({projectId:id,stage:body.stage as PerfiladorFlowStep,session:(await cookies()).get('ceipol_session')?.value,operation:write?(body.action==='review'?'REVIEW':'ADVANCE'):'READ',expectedCursor:body.cursor,expectedFingerprint:body.fingerprint,signal:request.signal});return reply(result);
 }catch(error){const aiFailure=perfiladorAiFailure(error);if(aiFailure)return reply(aiFailure,503);const code=error instanceof Error?error.message:'';const messages:Record<string,string>={FLOW_OBJECTIVE_REQUIRED:'Guarda el objetivo del análisis antes de ejecutar la revisión con IA.',FLOW_SOURCE_REQUIRED:'Consulta y confirma primero los datos de esta fuente.',FLOW_INPUTS_CHANGED:'Cambió la información previa. Repite el análisis para usar la versión vigente.',FLOW_ACCESS_DENIED:'No tienes autorización para este expediente.',PROJECT_ACCESS_DENIED:'La autorización cambió durante el proceso.',FLOW_STAGE_INVALID:'Paso del flujo inválido.',FLOW_CURSOR_INVALID:'Posición del análisis inválida.',FLOW_ANALYSIS_RUNNING:'El análisis de este contexto ya está en proceso. Consulta su resultado antes de repetirlo.',FLOW_CONTEXT_CAPACITY:'El contexto supera el límite seguro de esta acción. No se iniciaron solicitudes IA; los datos guardados se conservan.'};
 return reply({error:messages[code]??'La IA no completó el análisis. Los datos originales se conservan; puedes reintentar.',code:messages[code]?code:'FLOW_AI_UNAVAILABLE',...(code==='FLOW_CONTEXT_CAPACITY'?{modelRequestBudget:{maximum:2,newRequests:0}}:{})},/ACCESS|ORIGIN/.test(code)?403:/INVALID/.test(code)?400:/REQUIRED|CHANGED|CAPACITY|RUNNING/.test(code)?409:503);}}
export const GET=(request:Request,{params}:{params:Promise<{id:string}>})=>run(request,params,false);
export const POST=(request:Request,{params}:{params:Promise<{id:string}>})=>run(request,params,true);
