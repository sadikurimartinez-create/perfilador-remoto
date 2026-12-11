import {diagnosticSupplementEnvelope} from '@/modules/pandillas/diagnosticSupplementEnvelope';
import 'server-only';
import {canAccessPolygonDiagnostic} from './polygonDiagnosticOwnership';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPolygonDiagnosticService,encodeDiagnosticEvidence,decodeDiagnosticEvidence} from './pandillasPolygonDiagnosticService';
import {influenceGeometryReader} from './pandillasInfluenceSelectionService';
import {createPolygonSupplementAcquisition} from './pandillasPolygonSupplementAcquisition';
import {diagnosticId,type PolygonDiagnostic} from '@/modules/pandillas/polygonDiagnostic';
import {parseSupplementCommand,findDiagnosticDuplicates,DIAGNOSTIC_SUPPLEMENT_SOURCES,type DiagnosticSupplement,type DiagnosticSupplements,type DuplicateReview,type SupplementData} from '@/modules/pandillas/polygonDiagnosticSupplements';
import type {InstitutionalActor} from '@/types/institutionalProjectAccess';
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const binding=(r:PolygonDiagnostic)=>sha([r.id,r.projectId,r.createdAt,r.request,r.colonies.map(c=>[c.cvegeo,c.geometryFingerprint,c.sourcePackageSha256])]);
/** Transport is a bounded projection; the sealed per-batch evidence is unchanged. */
export function projectSupplementView(data:SupplementData):SupplementData {
 return {...data,establishments:data.establishments.slice(0,500),statistics:data.statistics.slice(0,200),
  articles:data.articles.map(a=>({...a,title:a.title.length>400?a.title.slice(0,400)+'…':a.title,citations:a.citations.slice(0,2).map(q=>q.length>600?q.slice(0,600)+'…':q)})),
  omitted:data.omitted+Math.max(0,data.establishments.length-500),
  viewLimits:{establishments:500,statistics:200,citationsPerArticle:2,citationCharacters:600,omittedStatistics:Math.max(0,data.statistics.length-200)}};
}
export function createPolygonSupplementService(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;base:ReturnType<typeof createPolygonDiagnosticService>;
 acquire:ReturnType<typeof createPolygonSupplementAcquisition>;reader:typeof influenceGeometryReader;now:()=>string;id:()=>string;
}>={}){
 const d={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,base:createPolygonDiagnosticService(),acquire:createPolygonSupplementAcquisition(),reader:influenceGeometryReader,now:()=>new Date().toISOString(),id:randomUUID,...overrides};
 const root=(projectId:string,id:string)=>d.database().doc('projects/'+projectId+'/pandillasPolygonDiagnostics/'+id);
 async function access(token:unknown,projectId:string,write:boolean,expected?:InstitutionalActor){
  let actor=expected;
  for(const action of (write?['READ','WRITE','GENERATE_REPORT']:['READ']) as Array<'READ'|'WRITE'|'GENERATE_REPORT'>){
   const a=await d.authorize({sessionToken:token,projectId,action});
   if(!a.allowed||a.projectId!==projectId||actor&&(actor.institutionalUserId!==a.actor.institutionalUserId||actor.username!==a.actor.username||actor.role!==a.actor.role))throw Error('POLYGON_DIAGNOSTIC_DENIED');actor=a.actor;
  }return actor!;
 }
 function item(stored:any,report:PolygonDiagnostic,ownerUserId:string):DiagnosticSupplement {
  if(!stored||stored.parentBinding!==binding(report)||stored.ownerUserId!==ownerUserId||!report.colonies.some(c=>c.cvegeo===stored.cvegeo)||!DIAGNOSTIC_SUPPLEMENT_SOURCES.includes(stored.source)||!['RUNNING','READY','PARTIAL','UNAVAILABLE','UNCONFIRMED'].includes(stored.status)||!Number.isSafeInteger(stored.revision)||stored.revision<1)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
  const decoded=stored.snapshot?decodeDiagnosticEvidence(stored.snapshot) as {data:SupplementData}:null;
  return {cvegeo:stored.cvegeo,source:stored.source,status:stored.status,revision:stored.revision,reason:stored.reason??null,fingerprint:stored.snapshot?.sha256??null,data:decoded?.data??null,startedAt:stored.startedAt??null};
 }
 function bundle(records:any[],reviews:any[],report:PolygonDiagnostic,ownerUserId:string,selection?:any):DiagnosticSupplements {
  if(records.length>32||reviews.length>100)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');
  const items=records.map(r=>item(r,report,ownerUserId)).sort((a,b)=>(a.cvegeo+a.source).localeCompare(b.cvegeo+b.source)),duplicates=findDiagnosticDuplicates(items,report.colonies),candidateFingerprints:Record<string,string>={};
  const candidates=duplicates.candidates.map(c=>{const id=sha([c.left.cvegeo,c.left.source,c.left.id,c.right.cvegeo,c.right.source,c.right.id]);const candidate={...c,id};candidateFingerprints[id]=sha(candidate);
   const side=(a:typeof c.left)=>({...a,title:a.title.length>400?a.title.slice(0,400)+'…':a.title,citations:a.citations.slice(0,2).map(q=>q.length>600?q.slice(0,600)+'…':q)});
   return {...candidate,left:side(candidate.left),right:side(candidate.right)};});
  const validReviews=reviews.filter(r=>r.ownerUserId===ownerUserId&&r.parentBinding===binding(report)&&r.candidateFingerprint===candidateFingerprints[r.candidateId]).map(r=>({candidateId:r.candidateId,decision:r.decision,note:r.note,version:r.version,reviewedAt:r.reviewedAt,actorId:r.actorId,candidateFingerprint:r.candidateFingerprint})) as DuplicateReview[];
  const result:DiagnosticSupplements={version:'POLYGON_DIAGNOSTIC_SUPPLEMENTS_V1',items:items.map(i=>({...i,data:i.data?projectSupplementView(i.data):null})),candidates,candidateFingerprints,reviews:validReviews,duplicateScanOmitted:duplicates.omitted,fingerprint:sha([items.map(i=>[i.cvegeo,i.source,i.revision,i.status,i.fingerprint]),candidateFingerprints,validReviews])};
  if(selection){if(selection.ownerUserId!==ownerUserId||selection.parentBinding!==binding(report)||!Array.isArray(selection.sources)||selection.sources.some((s:any)=>!DIAGNOSTIC_SUPPLEMENT_SOURCES.includes(s))||new Set(selection.sources).size!==selection.sources.length||!Number.isSafeInteger(selection.version)||selection.version<1)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');result.selection={sources:selection.sources,version:selection.version};result.fingerprint=sha([result.fingerprint,result.selection]);}
  if(Buffer.byteLength(JSON.stringify(result))>2500000)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');return result;
 }
 async function read(token:unknown,projectId:string,id:string){
  if(!diagnosticId(projectId)||!diagnosticId(id))throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const report=await d.base.read(token,projectId,id),actor=await access(token,projectId,false),ref=root(projectId,id);
  const parent=(await ref.get()).data();if(!canAccessPolygonDiagnostic(actor,parent?.ownerUserId)||parent.status!=='READY')throw Error('POLYGON_DIAGNOSTIC_DENIED');
  const [sources,reviews,selection]=await Promise.all([ref.collection('supplements').limit(33).get(),ref.collection('duplicateReviews').limit(101).get(),ref.collection('presentation').doc('selection').get()]);
  const result=bundle(sources.docs.map(doc=>doc.data()),reviews.docs.map(doc=>doc.data()),report,parent.ownerUserId,selection.data());await d.base.read(token,projectId,id);await access(token,projectId,false,actor);return result;
 }
 return {read,async execute(token:unknown,input:unknown){
  const command=parseSupplementCommand(input),{projectId,diagnosticId:id}=command,report=await d.base.read(token,projectId,id),actor=await access(token,projectId,true),ref=root(projectId,id),parentBinding=binding(report);
  const parent=(await ref.get()).data();
  if(!canAccessPolygonDiagnostic(actor,parent?.ownerUserId)||parent.status!=='READY'||!parent.snapshot?.sha256)throw Error('POLYGON_DIAGNOSTIC_DENIED');
  const parentSnapshotHash=parent.snapshot.sha256,ownerUserId=parent.ownerUserId;
  const checkpoint=async()=>{await access(token,projectId,true,actor);const current=(await ref.get()).data();
   if(current?.ownerUserId!==ownerUserId||current.status!=='READY'||current.snapshot?.sha256!==parentSnapshotHash)throw Error('POLYGON_DIAGNOSTIC_DENIED');};
  if(command.action==='select'){
   await checkpoint();const record=ref.collection('presentation').doc('selection');await d.database().runTransaction(async tx=>{const prior=(await tx.get(record)).data();if((prior?.version??0)!==command.expectedVersion)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
    const value={ownerUserId,parentBinding,sources:[...command.sources].sort(),version:command.expectedVersion+1,actorId:actor.institutionalUserId,recordedAt:d.now()};tx.set(record,value);tx.create(record.collection('audit').doc(String(value.version)),value);
   });await checkpoint();return read(token,projectId,id);
  }
  if(command.action==='review'){
   await checkpoint();
   await d.database().runTransaction(async tx=>{
    const sources=await tx.get(ref.collection('supplements').limit(33)),reviews=await tx.get(ref.collection('duplicateReviews').limit(101));
    const current=bundle(sources.docs.map(doc=>doc.data()),reviews.docs.map(doc=>doc.data()),report,ownerUserId);
    if(current.candidateFingerprints[command.candidateId]!==command.candidateFingerprint)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
    const record=ref.collection('duplicateReviews').doc(command.candidateId),prior=(await tx.get(record)).data();
    if((prior?.version??0)!==command.expectedVersion)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
    const value={ownerUserId,parentBinding,candidateId:command.candidateId,candidateFingerprint:command.candidateFingerprint,version:command.expectedVersion+1,decision:command.decision,note:command.note.trim(),reviewedAt:d.now(),actorId:actor.institutionalUserId};
    tx.set(record,value);tx.create(record.collection('audit').doc(String(value.version)),value);
   });await checkpoint();return read(token,projectId,id);
  }
  const colony=report.colonies.find(c=>c.cvegeo===command.cvegeo);if(!colony)throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const sourceRef=ref.collection('supplements').doc(command.cvegeo+'-'+command.source),prior=(await sourceRef.get()).data();
  if(command.action==='reconcile'){
   await checkpoint();await d.database().runTransaction(async tx=>{
    const current=(await tx.get(sourceRef)).data();item(current,report,ownerUserId);
    const elapsed=Date.parse(d.now())-Date.parse(current?.startedAt);
    if(current?.status!=='RUNNING'||current.revision!==command.expectedRevision||!Number.isFinite(elapsed)||elapsed<600000)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
    tx.create(sourceRef.collection('reconciliations').doc(String(current.revision+1)),{actorId:actor.institutionalUserId,recordedAt:d.now(),previousRunId:current.runId,previousRevision:current.revision});
    tx.update(sourceRef,{status:'UNCONFIRMED',revision:current.revision+1,reason:'Intento vencido marcado como no confirmado por el usuario. No se ejecutó otra consulta; un reintento requiere solicitud explícita.'});
   });await checkpoint();return read(token,projectId,id);
  }
  if(prior){item(prior,report,ownerUserId);if(prior.status==='READY'&&!command.retry)return read(token,projectId,id);
   if(prior.status==='RUNNING')throw Error('POLYGON_DIAGNOSTIC_RUNNING');
   if(['UNAVAILABLE','UNCONFIRMED'].includes(prior.status)&&!command.retry)throw Error('POLYGON_DIAGNOSTIC_UNCONFIRMED');
   if(prior.status==='PARTIAL'&&prior.source!=='STREETVIEW'&&!command.retry)return read(token,projectId,id);
  }
  if((prior?.revision??0)!==command.expectedRevision)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
  const resolved=await d.reader().readPolygonSupplementGeometry({datasetVersionId:'dcah-2025-01-f97573fe50a0-eb0a67b6ece0',cvegeo:colony.cvegeo,municipalityCode:colony.municipalityCode});
  if(resolved.status!=='SUPPLEMENT_GEOMETRY_RESOLVED'||resolved.value.supplementAuthorization.scope!=='POLYGON_DIAGNOSTIC_SUPPLEMENTS_ONLY'||!resolved.value.supplementAuthorization.coveringWindowsWithExactPolygonFilter||!resolved.value.supplementAuthorization.sources.includes(command.source)||resolved.value.geometryFingerprint!==colony.geometryFingerprint||resolved.value.sourcePackageSha256!==colony.sourcePackageSha256||JSON.stringify(resolved.value.geometry)!==JSON.stringify(colony.requestedGeometry??colony.geometry))throw Error('POLYGON_DIAGNOSTIC_GEOMETRY_UNAVAILABLE');
  if(colony.requestedGeometry&&(colony.analyticalGeometryFingerprint!==sha(colony.geometry)||colony.census.status!=='READY'||JSON.stringify(colony.census.data.referenceUnitGeometry)!==JSON.stringify(colony.geometry)))throw Error('POLYGON_DIAGNOSTIC_GEOMETRY_UNAVAILABLE');
  await checkpoint();const runId=d.id();
  const previous=prior?.snapshot?(decodeDiagnosticEvidence(prior.snapshot) as {data:SupplementData}).data:null;
  if(prior?.source==='STREETVIEW'&&previous?.streetPlan&&previous.streetPlan.cursor>=previous.streetPlan.points.length&&!command.retry)return read(token,projectId,id);
  await d.database().runTransaction(async tx=>{const latest=(await tx.get(sourceRef)).data();
   if((latest?.revision??0)!==command.expectedRevision||latest?.status==='RUNNING')throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
   tx.set(sourceRef,{...latest,ownerUserId,parentBinding,cvegeo:colony.cvegeo,source:command.source,actorId:actor.institutionalUserId,runId,revision:command.expectedRevision+1,status:'RUNNING',reason:null,failureCode:null,startedAt:d.now()});
  });
  try{
   const result=await d.acquire(command.source,{report,colony,envelope:colony.requestedGeometry?diagnosticSupplementEnvelope(colony.geometry):resolved.value.envelope,previous,checkpoint});await checkpoint();
   await d.base.read(token,projectId,id);const snapshot=encodeDiagnosticEvidence(result);
   await d.database().runTransaction(async tx=>{const latest=(await tx.get(sourceRef)).data();if(latest?.runId!==runId||latest.status!=='RUNNING')throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
    tx.create(sourceRef.collection('batches').doc(runId),{revision:command.expectedRevision+2,snapshot,recordedAt:d.now()});
    tx.update(sourceRef,{status:result.data.partial?'PARTIAL':'READY',revision:command.expectedRevision+2,snapshot,reason:null,failureCode:null,completedAt:d.now()});
   });
  }catch(error){
   const code=error instanceof Error?error.message:'',denied=code==='POLYGON_DIAGNOSTIC_DENIED';
   const reason=code==='GOOGLE_NEWS_SEARCH_UNAVAILABLE'?'No se pudo completar la búsqueda con IA ni consultar el índice de Google Noticias. No acredita ausencia de publicaciones.':code==='POLYGON_SUPPLEMENT_TERRITORY_CAPACITY'?'La cobertura supera el límite de adquisición de esta fase.':code==='POLYGON_SUPPLEMENT_UNVERIFIED_SOURCE'?'El proveedor no entregó referencias con citas verificables.':code==='POLYGON_DIAGNOSTIC_CAPACITY'?'La evidencia excede el tamaño de archivo permitido.':'No se pudo confirmar la adquisición de la fuente; no acredita ausencia de resultados.';
   const failureCode=/^(POLYGON_|REPORT_TERRITORY_|DENUE_|GOOGLE_|RSS_|STREETVIEW_)[A-Z0-9_]+$/.test(code)?code:'POLYGON_SUPPLEMENT_ACQUISITION_FAILED';
   try{await d.database().runTransaction(async tx=>{const latest=(await tx.get(sourceRef)).data();if(latest?.runId===runId&&latest.status==='RUNNING')tx.update(sourceRef,{status:denied?'UNCONFIRMED':'UNAVAILABLE',revision:command.expectedRevision+2,reason,failureCode});});}catch{}
   if(denied)throw error;
  }
  await checkpoint();return read(token,projectId,id);
 }};
}
