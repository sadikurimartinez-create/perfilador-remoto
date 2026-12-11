import {readDiagnosticGangDossier} from './pandillasPolygonDossierService';
import 'server-only';
import {createHash} from 'crypto';
import {gzipSync,gunzipSync} from 'zlib';
import {encodePolygonCensusArchive} from '@/lib/scincePolygonArchiveBudget';
import {readRecentMunicipalCensusContext} from '@/lib/inegiRecentMunicipalContext';
import {canAccessPolygonDiagnostic} from './polygonDiagnosticOwnership';
import {reportInitials,reportFolio,parseReportIdentity} from '@/modules/pandillas/pandillasReportIdentity';
import {informationReservationText} from '@/modules/pandillas/informationReservation';
import index from '@/data/dcah/settlement-index-2025-01.json';
import {DCAH_2025_QUARANTINED_CVEGEOS} from '@/types/pandillasInfluenceZones';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {getPool} from '@/lib/db';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {authorizePandillasGangAccess} from './pandillasCatalogReadAccess';
import {InstitutionalPandillasRepository} from './institutionalPandillasRepository';
import {influenceGeometryReader} from './pandillasInfluenceSelectionService';
import {queryPandillasIncidenceCross,queryPandillasRinasCross} from './pandillasIncidenceCrossRepository';
import {queryPolygonDiagnosticCensus} from './pandillasPolygonDiagnosticCensus';
import {diagnosticIncidenceFailureReason,diagnosticRinasFailureReason} from '@/modules/pandillas/diagnosticSourceStatus';
import {parsePolygonDiagnosticRequest,diagnosticPreviousPeriod,diagnosticId,POLYGON_DIAGNOSTIC_VERSION,type PolygonDiagnostic,type DiagnosticSource,type DiagnosticColony} from '@/modules/pandillas/polygonDiagnostic';
import type {IncidenceCrossRequest,IncidenceCrossStatistics,IncidenceCrossTarget} from '@/modules/pandillas/incidenceCross';
import type {InstitutionalActor,ProjectAccessAction} from '@/types/institutionalProjectAccess';
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const blocked=(reason:string):DiagnosticSource<never>=>({status:'UNAVAILABLE',reason});
export function encodeDiagnosticEvidence(value:unknown){
 const raw=Buffer.from(JSON.stringify(value)),compressed=gzipSync(raw);
 if(raw.length>16*1024*1024||compressed.length>590000)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');
 return {encoding:'gzip+base64',sha256:hash(raw.toString('utf8')),payload:compressed.toString('base64')};
}
export function decodeDiagnosticEvidence(value:any):unknown {
 if(value?.encoding!=='gzip+base64'||typeof value.payload!=='string'||value.payload.length>800000)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
 const raw=gunzipSync(Buffer.from(value.payload,'base64'),{maxOutputLength:16*1024*1024});
 if(hash(raw.toString('utf8'))!==value.sha256)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');return JSON.parse(raw.toString('utf8'));
}
export function createPolygonDiagnosticService(overrides:Partial<{
 authorize:typeof authorizeInstitutionalProjectAccess;authorizeGang:typeof authorizePandillasGangAccess;database:typeof getInstitutionalAdminDb;
 reader:typeof influenceGeometryReader;listGangs:()=>ReturnType<InstitutionalPandillasRepository['listMasterGangs']>;
 incidence:typeof queryPandillasIncidenceCross;rinas:typeof queryPandillasRinasCross;census:typeof queryPolygonDiagnosticCensus;labels:()=>Promise<string[]>;incidenceHealth:()=>Promise<void>;dossier:typeof readDiagnosticGangDossier;now:()=>string;
}>={}){
 const d={authorize:authorizeInstitutionalProjectAccess,authorizeGang:authorizePandillasGangAccess,database:getInstitutionalAdminDb,reader:influenceGeometryReader,
  listGangs:()=>new InstitutionalPandillasRepository().listMasterGangs(),incidence:queryPandillasIncidenceCross,rinas:queryPandillasRinasCross,census:queryPolygonDiagnosticCensus,dossier:readDiagnosticGangDossier,
  incidenceHealth:async()=>{const client=await getPool().connect();try{
   await client.query('BEGIN READ ONLY');await client.query("SET LOCAL statement_timeout='8000ms'");
   const result=await client.query("SELECT EXISTS(SELECT 1 FROM public.incidencia_estadistica i JOIN public.crime_incidence_datasets d ON d.id=i.dataset_id WHERE d.provenance_status='VERIFIED' AND i.source_fingerprint ~ '^[a-f0-9]{64}$' AND i.fecha::date BETWEEN d.temporal_start AND d.temporal_end) AS available");
   if(!result.rows[0]?.available)throw Error('INCIDENCE_CROSS_DATASET_UNAVAILABLE');await client.query('COMMIT');
   }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}},
  labels:async()=>{
   const client=await getPool().connect();try{
   await client.query('BEGIN READ ONLY');await client.query("SET LOCAL statement_timeout='8000ms'");
   const registry=await client.query("SELECT EXISTS(SELECT 1 FROM public.pandillas_rinas_datasets WHERE provenance_status='VERIFIED') AS available");
   if(!registry.rows[0]?.available)throw Error('INCIDENCE_CROSS_DATASET_UNAVAILABLE');
   const care=await client.query("SELECT to_regclass('public.pandillas_rinas_care') IS NOT NULL AS available");
   const extra=care.rows[0]?.available===true?" UNION SELECT DISTINCT sc.reported_incident AS label FROM public.pandillas_rinas_care sc WHERE sc.reported_incident IS NOT NULL AND length(sc.reported_incident) BETWEEN 1 AND 120":'';
   const rows=await client.query(`SELECT label FROM (SELECT DISTINCT i.incidente AS label FROM public.pandillas_rinas_records i
    JOIN public.pandillas_rinas_datasets d ON d.id=i.dataset_id WHERE d.provenance_status='VERIFIED'
    AND i.fecha::date BETWEEN d.temporal_start AND d.temporal_end AND i.source_fingerprint ~ '^[a-f0-9]{64}$'
    AND i.incidente IS NOT NULL AND i.incidente=btrim(i.incidente) AND length(i.incidente) BETWEEN 1 AND 120 ${extra}) labels ORDER BY label LIMIT 301`);
   if(rows.rows.length>300)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');await client.query('COMMIT');return rows.rows.map(r=>r.label as string);
   }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
  },now:()=>new Date().toISOString(),...overrides};
 async function access(token:unknown,projectId:string,actions:ProjectAccessAction[],expected?:InstitutionalActor){
  if(!diagnosticId(projectId))throw Error('POLYGON_DIAGNOSTIC_INVALID');let actor:InstitutionalActor|undefined=expected;
  for(const action of actions){const result=await d.authorize({sessionToken:token,projectId,action});
   if(!result.allowed||result.projectId!==projectId||actor&&(result.actor.institutionalUserId!==actor.institutionalUserId||result.actor.username!==actor.username||result.actor.role!==actor.role))throw Error('POLYGON_DIAGNOSTIC_DENIED');actor=result.actor;}
  return actor!;
 }
 const collection=(projectId:string)=>d.database().collection('projects/'+projectId+'/pandillasPolygonDiagnostics');
 async function assertGangAccess(token:unknown,actor:InstitutionalActor,gangs:{id:string;custodyProjectId:string}[]){
  for(const g of gangs){const r=await d.authorizeGang({sessionToken:token,projectId:g.custodyProjectId,gangId:g.id,action:'READ'});
   if(!r.allowed||r.actor.institutionalUserId!==actor.institutionalUserId)throw Error('POLYGON_DIAGNOSTIC_DENIED');}
 }
 async function read(token:unknown,projectId:string,id:string){
  if(!diagnosticId(id))throw Error('POLYGON_DIAGNOSTIC_INVALID');const actor=await access(token,projectId,['READ']),stored=(await collection(projectId).doc(id).get()).data();
  if(!stored||!canAccessPolygonDiagnostic(actor,stored.ownerUserId))throw Error('POLYGON_DIAGNOSTIC_NOT_FOUND');
  if(stored.status!=='READY')throw Error('POLYGON_DIAGNOSTIC_'+(stored.status==='RUNNING'?'RUNNING':'UNCONFIRMED'));
  const snapshot=decodeDiagnosticEvidence(stored.snapshot) as PolygonDiagnostic;
  if(snapshot.schemaVersion!==POLYGON_DIAGNOSTIC_VERSION||snapshot.projectId!==projectId||snapshot.id!==id||!Array.isArray(stored.gangScopes))throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
  if(stored.programSelection){const {validProgramSelection}=await import('@/modules/pandillas/diagnosticPrograms');if(!validProgramSelection(stored.programSelection))throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');snapshot.programSelection=stored.programSelection;}
  await assertGangAccess(token,actor,stored.gangScopes);await access(token,projectId,['READ'],actor);return snapshot;
 }
 return {read,async sourceHealth(token:unknown,projectId:string,cvegeo:string){
  const actions:ProjectAccessAction[]=['READ','ANALYZE_SCINCE'];
  const actor=await access(token,projectId,actions);
  if(actor.role!=='ADMIN'&&actor.role!=='SUPER_ADMIN')throw Error('POLYGON_DIAGNOSTIC_DENIED');
  const entry=index.items.find(item=>item.cvegeo===cvegeo);
  if(!entry||DCAH_2025_QUARANTINED_CVEGEOS.includes(cvegeo))throw Error('POLYGON_DIAGNOSTIC_INVALID');
  const geometry=await d.reader().readPolygonDiagnosticGeometry({datasetVersionId:index.datasetVersionId,cvegeo,municipalityCode:entry.municipalityCode});
  if(geometry.status!=='DIAGNOSTIC_GEOMETRY_RESOLVED'||geometry.value.name!==entry.name)throw Error('POLYGON_DIAGNOSTIC_GEOMETRY_UNAVAILABLE');
  await access(token,projectId,actions,actor);
  const result=await d.census(projectId,cvegeo,geometry.value.geometry);
  let rinas:{status:'READY'|'UNAVAILABLE';reason?:string;labels?:number};
  try{rinas={status:'READY',labels:(await d.labels()).length};}catch(error){rinas={status:'UNAVAILABLE',reason:diagnosticRinasFailureReason(error)};}
  let incidence:{status:'READY'|'UNAVAILABLE';reason?:string};
  try{await d.incidenceHealth();incidence={status:'READY'};}catch(error){incidence={status:'UNAVAILABLE',reason:diagnosticIncidenceFailureReason(error)};}
  await access(token,projectId,actions,actor);
  return {schemaVersion:'POLYGON_SOURCE_HEALTH_V1',colony:entry.name,checkedAt:d.now(),writes:0,
   census:result.view.status==='READY'?{status:'READY',year:result.view.data.year,selectedUnits:result.view.data.selectedUnits}:{status:result.view.status,reason:result.view.reason,...('diagnostics' in result?result.diagnostics:{})},incidence,rinas};
 },async catalog(token:unknown,projectId:string,municipalityCode:string){
  const actor=await access(token,projectId,['READ']);if(!/^00[1-9]$|^01[01]$/.test(municipalityCode))throw Error('POLYGON_DIAGNOSTIC_INVALID');
  let labels:string[]=[];let labelsAvailable=true;let labelsReason:string|null=null;try{labels=await d.labels();}catch(error){labelsAvailable=false;labelsReason=diagnosticRinasFailureReason(error);}
  await access(token,projectId,['READ'],actor);
  const counter=(await d.database().doc('pandillasReportCounters/'+actor.institutionalUserId).get()).data();
  await access(token,projectId,['READ'],actor);
  return {initials:counter?.ownerUserId===actor.institutionalUserId?counter.initials:null,datasetVersionId:index.datasetVersionId,items:index.items.filter(e=>e.municipalityCode===municipalityCode&&!DCAH_2025_QUARANTINED_CVEGEOS.includes(e.cvegeo)),rinaLabels:labels,labelsAvailable,labelsReason};
 },async list(token:unknown,projectId:string){
  const actor=await access(token,projectId,['READ']);
  const records=collection(projectId),rows=await (actor.role==='ADMIN'||actor.role==='SUPER_ADMIN'?records:records.where('ownerUserId','==',actor.institutionalUserId)).limit(101).get();
  if(rows.docs.length>100)throw Error('POLYGON_DIAGNOSTIC_CAPACITY');await access(token,projectId,['READ'],actor);
  return rows.docs.map(doc=>{const r=doc.data();return {id:doc.id,name:r.name,createdAt:r.createdAt,status:r.status};}).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 },async generate(token:unknown,input:unknown){
  const request=parsePolygonDiagnosticRequest(input),{projectId}=request,actions:ProjectAccessAction[]=['READ','WRITE','GENERATE_REPORT','ANALYZE_SCINCE'];
  const actor=await access(token,projectId,actions),id=hash(actor.institutionalUserId+':'+request.requestId),ref=collection(projectId).doc(id),requestHash=hash(JSON.stringify(request));
  const existing=(await ref.get()).data();
  if(existing){if(existing.requestHash!==requestHash)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');return read(token,projectId,id);}
  const entries=request.colonies.map(c=>{const e=index.items.find(e=>e.cvegeo===c.cvegeo&&e.municipalityCode===c.municipalityCode);
   if(!e||DCAH_2025_QUARANTINED_CVEGEOS.includes(c.cvegeo))throw Error('POLYGON_DIAGNOSTIC_INVALID');return e;});
  if(request.rinaLabels.length){let labels:string[];try{labels=await d.labels();}catch{throw Error('POLYGON_DIAGNOSTIC_LABELS_UNAVAILABLE');}
   if(request.rinaLabels.some(l=>!labels.includes(l)))throw Error('POLYGON_DIAGNOSTIC_INVALID');}
  const territories=[];
  for(const entry of entries){const r=await d.reader().readPolygonDiagnosticGeometry({datasetVersionId:index.datasetVersionId,cvegeo:entry.cvegeo,municipalityCode:entry.municipalityCode});
   if(r.status!=='DIAGNOSTIC_GEOMETRY_RESOLVED'||r.value.name!==entry.name)throw Error('POLYGON_DIAGNOSTIC_GEOMETRY_UNAVAILABLE');territories.push(r.value);}
  await access(token,projectId,actions,actor);
  const created=await d.database().runTransaction(async tx=>{const prior=await tx.get(ref);if(prior.exists)return null;
   const now=d.now(),counterRef=d.database().doc('pandillasReportCounters/'+actor.institutionalUserId),counter=(await tx.get(counterRef)).data();
   let identity:import('@/modules/pandillas/pandillasReportIdentity').ReportIdentity|undefined;
   if(request.initials||counter){
    if(counter&&(counter.ownerUserId!==actor.institutionalUserId||!Number.isSafeInteger(counter.sequence)||counter.sequence<1))throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
    const initials=reportInitials(counter?.initials??request.initials);
    if(request.initials&&request.initials!==initials)throw Error('POLYGON_DIAGNOSTIC_INITIALS_MISMATCH');
    const initialsRef=d.database().doc('pandillasReportInitials/'+initials),claim=(await tx.get(initialsRef)).data();
    if(claim&&claim.ownerUserId!==actor.institutionalUserId)throw Error('POLYGON_DIAGNOSTIC_INITIALS_IN_USE');
    const sequence=(counter?.sequence??0)+1,identityId=[id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20,32)].join('-');
    identity=parseReportIdentity({id:identityId,initials,sequence,createdAt:now,folio:reportFolio(initials,sequence,now)});
    tx.set(counterRef,{ownerUserId:actor.institutionalUserId,initials,sequence});if(!claim)tx.create(initialsRef,{ownerUserId:actor.institutionalUserId,initials});
   }
   tx.create(ref,{ownerUserId:actor.institutionalUserId,ownerUsername:actor.username,requestHash,name:request.name,createdAt:now,status:'RUNNING',...identity?{identity}:{}});return {identity};});
  if(!created)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
  try{
   let gangCatalogStatus:'READY'|'UNAVAILABLE'='READY';let gangs:Awaited<ReturnType<typeof d.listGangs>>=[];
   try{for(const g of await d.listGangs()){const r=await d.authorizeGang({sessionToken:token,projectId:g.custody.custodyProjectId,gangId:g.id,action:'READ'});
    if(r.allowed&&r.actor.institutionalUserId===actor.institutionalUserId)gangs.push(g);}}catch{gangCatalogStatus='UNAVAILABLE';gangs=[];}
   const colonies:DiagnosticColony[]=[],evidences:{cvegeo:string;value:ReturnType<typeof encodePolygonCensusArchive>}[]=[];
   for(const t of territories){await access(token,projectId,actions,actor);let census:Awaited<ReturnType<typeof d.census>>;
    try{census=await d.census(projectId,t.cvegeo,t.geometry);}catch{census={view:blocked('SCINCE_UNAVAILABLE'),evidence:null};}
    if(census.evidence)evidences.push({cvegeo:t.cvegeo,value:encodePolygonCensusArchive(census.evidence)});
    colonies.push({cvegeo:t.cvegeo,municipalityCode:t.municipalityCode,name:t.name,geometry:census.view.status==='READY'&&census.view.data.referenceUnitGeometry?census.view.data.referenceUnitGeometry:t.geometry,...(census.view.status==='READY'&&census.view.data.referenceUnitGeometry?{requestedGeometry:t.geometry,analyticalGeometryFingerprint:hash(JSON.stringify(census.view.data.referenceUnitGeometry))}:{}),geometryFingerprint:t.geometryFingerprint,sourcePackageSha256:t.sourcePackageSha256,census:census.view,
     gangs:gangs.filter(g=>g.inegiInfluenceSelection?.cvegeo===t.cvegeo&&g.inegiInfluenceSelection.municipalityCode===t.municipalityCode&&g.inegiInfluenceSelection.datasetVersionId===index.datasetVersionId&&g.inegiInfluenceSelection.geometryFingerprint===t.geometryFingerprint)
      .map(g=>({id:g.id,name:g.nombre,status:g.estatus??'Sin determinar',registeredAt:g.inegiInfluenceSelection!.selectedAt??null,
       structure:{memberFiles:Array.isArray(g.integrantes)?g.integrantes.length:null,declaredRivalries:Array.isArray(g.relaciones)?g.relaciones.filter(r=>r.tipo==='rival').length:null,
        declaredAssociations:Array.isArray(g.relaciones)?g.relaciones.filter(r=>r.tipo==='asociado').length:null,reportedOffences:Array.isArray(g.ilicitos)?[...g.ilicitos]:[],
        informationReserved:g.informationReservation?.unverified===true,reservationNote:informationReservationText(g.informationReservation)}}))});
   }
   const targets:IncidenceCrossTarget[]=colonies.map(c=>({key:c.cvegeo,gangId:'COLONY_DIAGNOSTIC',gangName:c.name,label:c.name,kind:'DECLARED_ZONE',mode:'GEOMETRY',geometry:c.geometry,radiusMeters:0,precision:'DECLARED_GEOMETRY'}));
   const query=async(from:string,to:string,offences:string[],source:'INCIDENCE'|'RINAS'='INCIDENCE'):Promise<DiagnosticSource<IncidenceCrossStatistics>>=>{
    try{const q:IncidenceCrossRequest={from,to,offences,gangIds:[],memberRadiusMeters:25};return {status:'READY',data:await (source==='RINAS'?d.rinas:d.incidence)(q,targets)};}
    catch(error){return blocked(source==='RINAS'?diagnosticRinasFailureReason(error):diagnosticIncidenceFailureReason(error));}
   };
   const previousPeriod=diagnosticPreviousPeriod(request.from,request.to);
   const incidence=await query(request.from,request.to,[]),previousIncidence=await query(previousPeriod.from,previousPeriod.to,[]);
   const rinas:PolygonDiagnostic['rinas']=request.rinaLabels.length?await query(request.from,request.to,request.rinaLabels,'RINAS'):{status:'NOT_CONFIGURED',reason:'Seleccione las etiquetas exactas de riñas del catálogo de reportes operativos de riñas.'};
   const matched=new Set(colonies.flatMap(c=>c.gangs.map(g=>g.id))),gangScopes=gangs.filter(g=>matched.has(g.id)).map(g=>({id:g.id,custodyProjectId:g.custody.custodyProjectId}));
   await assertGangAccess(token,actor,gangScopes);await access(token,projectId,actions,actor);
   const dossiers=[];for(const gang of gangs.filter(g=>matched.has(g.id))){await assertGangAccess(token,actor,gangScopes);dossiers.push(await d.dossier(token,{...gang,projectId:gang.custody.custodyProjectId}));}
   if(gangCatalogStatus==='READY'){const latest=await d.listGangs();for(const g of gangs){const fresh=latest.find(x=>x.id===g.id);
    if(JSON.stringify(fresh?.scope)!==JSON.stringify(g.scope)||JSON.stringify(fresh?.inegiInfluenceSelection)!==JSON.stringify(g.inegiInfluenceSelection))throw Error('POLYGON_DIAGNOSTIC_CONTEXT_CHANGED');}}
   const report:PolygonDiagnostic={schemaVersion:POLYGON_DIAGNOSTIC_VERSION,dossiers,id,projectId,name:request.name,request,createdAt:d.now(),previousPeriod,colonies,gangCatalogStatus,incidence,previousIncidence,rinas,rinasSource:'C5I_REPORTED_EVENTS_V1',reviewStatus:'PENDING_REVIEW',limitations:[
    'Los conteos de pandillas incluyen únicamente el catálogo autorizado y selecciones INEGI con clave, versión y geometría coincidentes. Asociaciones nominales sin verificar no se cuentan.',
    'Vinculación registrada no acredita presencia actual, control territorial ni autoría de delitos. La ausencia de vínculo no prueba ausencia de pandillas.',
    'La admisión del archivo verifica su integridad, no la veracidad de cada reporte. Se deduplica por ID de registro; no se concilian hechos entre distintas fuentes.',
    'Los reportes operativos C5i son una fuente separada de la incidencia delictiva. No se suman los conteos ni se presume autoría de pandillas. Lesiones y otros incidentes relacionados requieren selección explícita de sus etiquetas.',
    'El total conjunto cuenta cada registro una vez; los conteos por colonia pueden solaparse en límites y no deben sumarse.',
    'Pacientes/atenciones, incidentes y menciones textuales son unidades diferentes; no se suman ni acreditan hechos corroborados. Octubre es un lote complementario parcial, no comparable como cobertura exhaustiva con enero–septiembre.',
    'Hasta 1000 puntos y 2000 celdas por mapa; las estadísticas se calculan sobre todas las coincidencias.',
    'Comparación con el periodo inmediatamente anterior de igual duración. Consulte la cobertura temporal de cada dataset antes de interpretar diferencias.',
    'Fechas y horas conservan el significado de la fuente. Sin datos o fuente no disponible no equivalen a cero registros.',
    'Borrador para revisión. Este diagnóstico no certifica ni publica un informe institucional.'
   ]};
   if(created.identity)report.identity=created.identity;
   report.recentMunicipalContexts=readRecentMunicipalCensusContext(request.colonies.map(c=>c.municipalityCode));
   const snapshot=encodeDiagnosticEvidence(report);
   for(const evidence of evidences){
    const root=ref.collection('censusEvidence').doc(evidence.cvegeo);
    for(let offset=0;offset<evidence.value.chunks.length;offset+=10){
     await access(token,projectId,actions,actor);
     await d.database().runTransaction(async tx=>{const prior=(await tx.get(ref)).data();
      if(prior?.status!=='RUNNING'||prior.requestHash!==requestHash||prior.ownerUserId!==actor.institutionalUserId)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
      for(const part of evidence.value.chunks.slice(offset,offset+10))tx.create(root.collection('chunks').doc(String(part.index).padStart(8,'0')),part);
     });
    }
   }
   await assertGangAccess(token,actor,gangScopes);await access(token,projectId,actions,actor);
   await d.database().runTransaction(async tx=>{
    const prior=(await tx.get(ref)).data();
    if(prior?.status!=='RUNNING'||prior.requestHash!==requestHash||prior.ownerUserId!==actor.institutionalUserId)throw Error('POLYGON_DIAGNOSTIC_CONFLICT');
    tx.update(ref,{status:'READY',completedAt:d.now(),gangScopes,snapshot});
    for(const e of evidences)tx.create(ref.collection('censusEvidence').doc(e.cvegeo),e.value.manifest);
   });
   return read(token,projectId,id);
  }catch(error){try{await d.database().runTransaction(async tx=>{const prior=(await tx.get(ref)).data();if(prior?.status==='RUNNING')tx.update(ref,{status:'UNCONFIRMED'});});}catch{}throw error;}
 }
 };
}
