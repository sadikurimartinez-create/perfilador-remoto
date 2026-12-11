import 'server-only';
import {canAccessPolygonDiagnostic} from './polygonDiagnosticOwnership';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPolygonDiagnosticService,encodeDiagnosticEvidence,decodeDiagnosticEvidence} from './pandillasPolygonDiagnosticService';
import {createPolygonSupplementService} from './pandillasPolygonSupplementService';
import {diagnosticId,type PolygonDiagnostic} from '@/modules/pandillas/polygonDiagnostic';
import {parseFollowupCommand,summarizeFollowupDiagnostic,compareDiagnosticMetric,evaluateFollowupAction,FOLLOWUP_METRICS,type DiagnosticComparison,type DiagnosticFollowupAction,type DiagnosticFollowupWorkspace,type FollowupActionFields} from '@/modules/pandillas/polygonDiagnosticFollowup';
import type {InstitutionalActor} from '@/types/institutionalProjectAccess';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function createPolygonFollowupService(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;base:ReturnType<typeof createPolygonDiagnosticService>;
 supplements:ReturnType<typeof createPolygonSupplementService>;now:()=>string;
}>={}){
 const d={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,base:createPolygonDiagnosticService(),supplements:createPolygonSupplementService(),now:()=>new Date().toISOString(),...overrides};
 const root=(p:string,id:string)=>d.database().doc('projects/'+p+'/pandillasPolygonDiagnostics/'+id);
 async function access(token:unknown,p:string,write:boolean,expected?:InstitutionalActor){
  if(!diagnosticId(p))throw Error('POLYGON_DIAGNOSTIC_INVALID');let actor=expected;
  for(const action of (write?['READ','WRITE','GENERATE_REPORT']:['READ']) as Array<'READ'|'WRITE'|'GENERATE_REPORT'>){
   const a=await d.authorize({sessionToken:token,projectId:p,action});
   if(!a.allowed||a.projectId!==p||actor&&(actor.institutionalUserId!==a.actor.institutionalUserId||actor.username!==a.actor.username||actor.role!==a.actor.role))throw Error('POLYGON_DIAGNOSTIC_DENIED');actor=a.actor;
  }return actor!;
 }
 async function load(token:unknown,p:string,id:string,actor:InstitutionalActor,withSupplements=false){
  if(!diagnosticId(id))throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const report=await d.base.read(token,p,id),ref=root(p,id),stored=(await ref.get()).data();
  if(!canAccessPolygonDiagnostic(actor,stored?.ownerUserId)||stored.status!=='READY'||!/^[a-f0-9]{64}$/.test(stored.snapshot?.sha256))throw Error('POLYGON_DIAGNOSTIC_DENIED');
  if(withSupplements){try{report.supplements=await d.supplements.read(token,p,id);}catch(error){
   if(error instanceof Error&&['POLYGON_DIAGNOSTIC_DENIED','POLYGON_DIAGNOSTIC_NOT_FOUND','POLYGON_DIAGNOSTIC_INTEGRITY'].includes(error.message))throw error;
   // A missing supplemental context is explicit; base statistical sources remain intact.
   delete report.supplements;
  }}
  await access(token,p,false,actor);return {report,ref,ownerUserId:stored.ownerUserId as string,fingerprint:stored.snapshot.sha256 as string};
 }
 async function revalidateBindings(token:unknown,p:string,bindings:{id:string;fingerprint:string}[],actor:InstitutionalActor){
  for(let i=0;i<bindings.length;i+=4)await Promise.all(bindings.slice(i,i+4).map(async b=>{const current=await load(token,p,b.id,actor);if(current.fingerprint!==b.fingerprint)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');}));
 }
 async function comparison(token:unknown,p:string,baselineId:string,id:string,actor:InstitutionalActor){
  if(!diagnosticId(id))throw Error('POLYGON_DIAGNOSTIC_INVALID');const stored=(await root(p,baselineId).collection('comparisons').doc(id).get()).data();
  if(!stored||stored.ownerUserId!==(await load(token,p,baselineId,actor)).ownerUserId)throw Error('POLYGON_DIAGNOSTIC_NOT_FOUND');
  const value=decodeDiagnosticEvidence(stored.snapshot) as DiagnosticComparison;
  if(value.version!=='POLYGON_DIAGNOSTIC_COMPARISON_V1'||value.id!==id||value.projectId!==p||value.baselineId!==baselineId||!Array.isArray(stored.sourceBindings))throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
  await revalidateBindings(token,p,stored.sourceBindings,actor);return value;
 }
 async function read(token:unknown,p:string,baselineId:string,comparisonId?:string):Promise<DiagnosticFollowupWorkspace>{
  const actor=await access(token,p,false),base=await load(token,p,baselineId,actor),ref=base.ref;
  const [catalog,actions,comparisons]=await Promise.all([d.base.list(token,p),ref.collection('followupActions').limit(101).get(),ref.collection('comparisons').orderBy('createdAt','desc').limit(20).get()]);
  if(actions.docs.length>100)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');const bindings=new Map<string,string>([[baselineId,base.fingerprint]]);
  const actionValues=actions.docs.map(doc=>{const stored=doc.data();if(stored.ownerUserId!==base.ownerUserId||!Array.isArray(stored.sourceBindings))throw Error('POLYGON_DIAGNOSTIC_DENIED');
   const value=decodeDiagnosticEvidence(stored.snapshot) as DiagnosticFollowupAction;
   if(value.id!==doc.id||value.baselineId!==baselineId||value.projectId!==p||value.version!==stored.version)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
   stored.sourceBindings.forEach((b:{id:string;fingerprint:string})=>{if(bindings.has(b.id)&&bindings.get(b.id)!==b.fingerprint)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');bindings.set(b.id,b.fingerprint);});return value;
  }).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  const summaries=comparisons.docs.map(doc=>{const s=doc.data();if(s.ownerUserId!==base.ownerUserId)throw Error('POLYGON_DIAGNOSTIC_DENIED');return {id:doc.id,createdAt:s.createdAt as string,followupNames:s.followupNames as string[]};});
  const selected=comparisonId?await comparison(token,p,baselineId,comparisonId,actor):null;
  await revalidateBindings(token,p,[...bindings].map(([id,fingerprint])=>({id,fingerprint})),actor);await access(token,p,false,actor);
  const result:DiagnosticFollowupWorkspace={version:'POLYGON_DIAGNOSTIC_FOLLOWUP_V1',baselineId,catalog:catalog.filter(c=>c.status==='READY'&&c.id!==baselineId).map(c=>({id:c.id,name:c.name,createdAt:c.createdAt})),comparisons:summaries,actions:actionValues,selectedComparison:selected,limitations:[
   'Las comparaciones y acciones utilizan diagnósticos guardados del mismo proyecto, con permisos actuales; usuarios consultan sus propios informes y administradores los informes autorizados; no ejecutan proveedores.',
   'Historial de las 20 comparaciones más recientes. Hasta 100 acciones por diagnóstico base.',
   'El Censo 2020 es contexto de referencia, no una serie de población actual. Las fotografías de registro y la cobertura de barridos no acreditan cambios delictivos.',
   'Las variaciones describen registros observados. No demuestran eficacia causal de una intervención.'
  ]};if(Buffer.byteLength(JSON.stringify(result))>2500000)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');return result;
 }
 return {read,async execute(token:unknown,input:unknown){
  const command=parseFollowupCommand(input),{projectId:p,baselineId}=command,actor=await access(token,p,true),base=await load(token,p,baselineId,actor,command.action==='compare');
  const others=command.action==='compare'?command.followupIds:command.followupId?[command.followupId]:[];
  const loaded:Awaited<ReturnType<typeof load>>[]=[];
  for(const id of others)loaded.push(await load(token,p,id,actor,command.action==='compare'));
  const sourceBindings=[base,...loaded].map(v=>({id:v.report.id,fingerprint:v.fingerprint}));
  const checkpoint=async()=>{await access(token,p,true,actor);await revalidateBindings(token,p,sourceBindings,actor);};
  const checkParents=async(tx:FirebaseFirestore.Transaction)=>{for(const b of sourceBindings){const current=(await tx.get(root(p,b.id))).data();if(!current||current.ownerUserId!==[base,...loaded].find(v=>v.report.id===b.id)?.ownerUserId||current.status!=='READY'||current.snapshot?.sha256!==b.fingerprint)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');}};
  if(command.action==='compare'){
   const id=hash([actor.institutionalUserId,command.requestId]),ref=base.ref.collection('comparisons').doc(id),requestHash=hash(command);
   const result:DiagnosticComparison={version:'POLYGON_DIAGNOSTIC_COMPARISON_V1',id,projectId:p,baselineId,createdAt:d.now(),baseline:summarizeFollowupDiagnostic(base.report,base.fingerprint),
    followups:loaded.sort((a,b)=>a.report.request.from.localeCompare(b.report.request.from)||a.report.createdAt.localeCompare(b.report.createdAt)).map(v=>({report:summarizeFollowupDiagnostic(v.report,v.fingerprint),changes:[null,...base.report.colonies.map(c=>c.cvegeo)].flatMap(colony=>FOLLOWUP_METRICS.map(metric=>compareDiagnosticMetric(base.report,v.report,metric,colony)))})),
    limitations:['Se calcula variación solo con límites, duración, categorías y datasets compatibles, cobertura temporal declarada completa y periodos posteriores sin superposición. Esto no certifica integridad de denuncia o registro.',
     'Las diferencias de pandillas son cambios del catálogo entre fotografías, sin atribución de presencia, control territorial o actividad delictiva.',
     'La cobertura de complementos se congela al comparar; puede cambiar en consultas posteriores. Fuentes no consultadas y contexto no disponible se distinguen por su huella.',
     'Los conteos por colonia pueden compartir registros; no se suman para construir un total conjunto.',
     'Los cambios observados no prueban causalidad ni evalúan por sí solos el efecto de acciones.'
    ]};
   await checkpoint();const snapshot=encodeDiagnosticEvidence(result);
   await d.database().runTransaction(async tx=>{const prior=(await tx.get(ref)).data();await checkParents(tx);
    if(prior){if(prior.ownerUserId!==base.ownerUserId||prior.requestHash!==requestHash)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');return;}
    tx.create(ref,{ownerUserId:base.ownerUserId,actorId:actor.institutionalUserId,requestHash,createdAt:result.createdAt,followupNames:result.followups.map(v=>v.report.name),sourceBindings,snapshot});
   });await checkpoint();return read(token,p,baselineId,id);
  }
  if(command.colonyIds.some(id=>!base.report.colonies.some(c=>c.cvegeo===id)))throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const today=new Date(d.now()).toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
  if(command.status==='COMPLETED'&&command.endDate!>today)throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const id=command.actionId??hash([actor.institutionalUserId,command.requestId]),ref=base.ref.collection('followupActions').doc(id),requestHash=hash(command);
  const fields:FollowupActionFields={title:command.title,description:command.description,responsibleArea:command.responsibleArea,colonyIds:command.colonyIds,startDate:command.startDate,endDate:command.endDate,status:command.status,metric:command.metric,objective:command.objective,followupId:command.followupId,outcomeNote:command.outcomeNote,evidence:command.evidence};
  await checkpoint();await d.database().runTransaction(async tx=>{
   const prior=(await tx.get(ref)).data();await checkParents(tx);
   if(prior?.ownerUserId&&prior.ownerUserId!==base.ownerUserId)throw Error('POLYGON_DIAGNOSTIC_DENIED');
   if(prior?.requestHash===requestHash)return;
   if(command.actionId===null&&prior||command.actionId!==null&&!prior||(prior?.version??0)!==command.expectedVersion)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
   if(!prior&&(await tx.get(base.ref.collection('followupActions').limit(101))).docs.length>=100)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');
   const now=d.now(),value:DiagnosticFollowupAction={...fields,id,baselineId,projectId:p,version:command.expectedVersion+1,createdAt:prior?.createdAt??now,updatedAt:now,actorId:actor.institutionalUserId,sourceBindings,
    evaluation:evaluateFollowupAction(fields,base.report,loaded[0]?.report??null)};
   const snapshot=encodeDiagnosticEvidence(value),stored={ownerUserId:base.ownerUserId,actorId:actor.institutionalUserId,createdAt:value.createdAt,updatedAt:now,version:value.version,sourceBindings,requestHash,snapshot};
   tx.set(ref,stored);tx.create(ref.collection('audit').doc(String(value.version)),stored);
  });await checkpoint();return read(token,p,baselineId);
 }};
}
