import 'server-only';
import {perfiladorInterestRadius,PERFILADOR_AREA_POLICY} from '@/utils/perfiladorAnalysisArea';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {InstitutionalPandillasRepository} from './institutionalPandillasRepository';
import {createPandillasSelectedBaseMapService} from './pandillasSelectedBaseMapService';
import {buildEvidenceLineage} from '@/utils/evidenceLineage';
import {buildPerfiladorPandillasCross,parsePandillasCrossRequest,pandillasCrossSummary,crossGeometryValid,type PerfiladorPandillasCross,type CrossMatch} from '@/modules/pandillas/perfiladorCross';
import type {GangEntity} from '@/modules/pandillas/pandillas.mapper';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export const perfiladorCrossHash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
export const perfiladorCrossProjectScope=(p:Record<string,any>)=>({policy:PERFILADOR_AREA_POLICY,id:p.id,canonicalGeography:p.canonicalGeography??null,latitude:p.latitude??null,longitude:p.longitude??null,geometryType:p.geometryType??null});
const active=(p:any)=>p&&(p.deleted===undefined||p.deleted===false)&&p.status!=='ARCHIVADO'&&p.estado!=='ARCHIVADO'&&!p.lifecycleDeletionPending;
const catalogScope=(gangs:GangEntity[])=>gangs.map(g=>({id:g.id,projectId:g.projectId,nombre:g.nombre,aliasConocidos:g.aliasConocidos,zonaInfluencia:g.zonaInfluencia,coloniasAsociadas:g.coloniasAsociadas,coordenadas:g.coordenadas,poligono:g.poligono,geometrias:g.geometrias,integrantes:(g.integrantes??[]).map(m=>({nombre:m.nombre,alias:m.alias,georreferencia:m.georreferencia,domicilioConocido:m.domicilioConocido,domicilios:m.domicilios})),updatedAt:g.updatedAt})).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
export function createPerfiladorPandillasCrossService(overrides:Partial<{
 identity:typeof resolveInstitutionalSessionIdentity;authorize:typeof authorizeInstitutionalProjectAccess;
 list:()=>Promise<GangEntity[]>;readProject:(id:string)=>Promise<Record<string,any>|null>;
 context:(token:unknown,ids:string[])=>Promise<PerfiladorPandillasCross['contextAreas']>;
 save:(projectId:string,expectedProjectScope:string,cross:PerfiladorPandillasCross,actor:{id:string;username:string;role:string},token:unknown)=>Promise<void>;now:()=>Date;
}>={}){
 const d={identity:resolveInstitutionalSessionIdentity,authorize:authorizeInstitutionalProjectAccess,list:async()=>{
  const rows=await new InstitutionalPandillasRepository().listMasterGangs();return rows.map(({scope,custody,...g})=>({...g,projectId:custody.custodyProjectId}));
 },readProject:async(id:string)=>{const doc=await getInstitutionalAdminDb().doc('projects/'+id).get();return doc.exists?{...doc.data(),id:doc.id}:null;},
 context:async(token:unknown,ids:string[])=>{
  const areas:PerfiladorPandillasCross['contextAreas']=[];
  for(let i=0;i<ids.length;i+=20){const result=await createPandillasSelectedBaseMapService().read(token,ids.slice(i,i+20));
   for(const gang of result.gangs)for(const item of gang.items??[]){const value=(item as any).value;if(value?.visualizationEligibility==='BASE_CARTOGRAPHY_ONLY'&&crossGeometryValid(value.geometry))areas.push({gangId:gang.gangId,label:value.name,geometry:value.geometry});}
  }return areas;
 },save:savePerfiladorPandillasCross,now:()=>new Date(),...overrides};
 async function query(token:unknown,raw:unknown){
  const request=parsePandillasCrossRequest(raw),actor=await d.identity(token);
  async function checkpoint(action:'READ'|'WRITE'='READ'){
   const access=await d.authorize({sessionToken:token,projectId:request.projectId,action});
   if(!access.allowed||access.projectId!==request.projectId||access.actor.institutionalUserId!==actor.institutionalUserId)throw Error('PANDILLAS_CROSS_DENIED');
   const fresh=await d.identity(token);if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.username!==actor.username||fresh.role!==actor.role)throw Error('PANDILLAS_CROSS_DENIED');
  }
  await checkpoint();
  const project=await d.readProject(request.projectId);if(!active(project)||project?.id!==request.projectId)throw Error('PANDILLAS_CROSS_DENIED');
  request.radiusMeters=perfiladorInterestRadius(project as Record<string,any>);
  const scopeHash=perfiladorCrossHash(perfiladorCrossProjectScope(project!)),gangs=await d.list(),catalogHash=perfiladorCrossHash(catalogScope(gangs));
  const cross=buildPerfiladorPandillasCross(request,project!,gangs,d.now().toISOString());
  cross.catalogSnapshotHash=catalogHash;
  try{if(cross.matches.length)cross.contextAreas=await d.context(token,cross.matches.map(m=>m.gangId));}
  catch{cross.contextUnavailable=true;cross.limitations.push('La cartografía de referencia seleccionada en Pandillas no estuvo disponible. Las demás coincidencias conservan su alcance.');}
  // Selected INEGI areas are cartographic context, never accredited gang control or observations.
  if(cross.contextAreas.length)cross.limitations.push('Las áreas INEGI son cartografía de referencia seleccionada en Pandillas; no acreditan control o influencia de una pandilla.');
  cross.summary=pandillasCrossSummary(cross);
  if(Buffer.byteLength(JSON.stringify(cross))>500000)throw Error('PANDILLAS_CROSS_CAPACITY');
  async function revalidate(action:'READ'|'WRITE'='READ'){
   await checkpoint(action);const fresh=await d.readProject(request.projectId);
   if(!active(fresh)||perfiladorCrossHash(perfiladorCrossProjectScope(fresh!))!==scopeHash||perfiladorCrossHash(catalogScope(await d.list()))!==catalogHash)throw Error('PANDILLAS_CROSS_CHANGED');
  }
  await revalidate();
  const fingerprint=perfiladorCrossHash({actorId:actor.institutionalUserId,request,scopeHash,catalogHash,matches:cross.matches,contextAreas:cross.contextAreas,contextUnavailable:cross.contextUnavailable});
  return {cross:{...cross,fingerprint} as PerfiladorPandillasCross,actor,scopeHash,revalidate};
 }
 return {async query(token:unknown,raw:unknown){return (await query(token,raw)).cross;},
 async attach(token:unknown,raw:unknown,expectedFingerprint:unknown){
  if(typeof expectedFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(expectedFingerprint))throw Error('PANDILLAS_CROSS_INVALID');
  const s=await query(token,raw);if(s.cross.fingerprint!==expectedFingerprint)throw Error('PANDILLAS_CROSS_CHANGED');
  await s.revalidate('WRITE');
  await d.save(s.cross.projectId,s.scopeHash,s.cross,{id:s.actor.institutionalUserId,username:s.actor.username,role:s.actor.role},token);
  return {...s.cross,saved:true};
 }};
}
export function perfiladorPandillasCrossEvidence(cross:PerfiladorPandillasCross,actor:{id:string;username:string;role:string}){
 const id='pandillas-cross-'+cross.fingerprint,sourceId='INSTITUTIONAL_PANDILLAS_CATALOG';
 return {id,evidenceId:id,sourceEvidenceId:id,projectId:cross.projectId,expedienteId:cross.projectId,
  geographyId:cross.geographyId,traceabilityId:id,sourceId,source:'INSTITUTIONAL_PANDILLAS',
  sourceType:'DOCUMENTARY_CATALOG',sourceStatus:'AUTHORITATIVE',providerId:'INSTITUTIONAL_PANDILLAS',sourceReference:'firestore://perfilador-remoto/pandillas',rawSourceReference:'firestore://perfilador-remoto/pandillas',epistemicClass:'EVIDENCE',acquisitionMode:'DERIVED',acquisitionStatus:'ACQUIRED',
  semanticRole:'SOURCE_FACT',humanValidationStatus:'APPROVED',validationSource:'ADR_020_24_HUMAN_ACTION',
  validatedBy:{uid:'user:'+actor.id,name:actor.username,role:actor.role},validatedAt:cross.queriedAt,observedAt:cross.queriedAt,acquiredAt:cross.queriedAt,
  title:'Cruce del expediente con Pandillas',description:cross.summary,text:cross.summary,
  snapshot:{dataset:{datasetId:id},queriedAt:cross.queriedAt,request:cross.request,scannedGangs:cross.scannedGangs,scannedMembers:cross.scannedMembers,totalMatches:cross.totalMatches,matches:cross.matches.map(m=>({gangId:m.gangId,reasons:m.reasons,memberMatches:m.memberMatches,distanceMeters:m.distanceMeters}))},
  limitations:cross.limitations,lineage:buildEvidenceLineage({evidenceId:id,sourceId,sourceReference:'Consulta documental de Pandillas '+cross.queriedAt,geographyId:cross.geographyId}),
 };
}
async function savePerfiladorPandillasCross(projectId:string,expectedScope:string,cross:PerfiladorPandillasCross,actor:{id:string;username:string;role:string},token:unknown){
 const access=await authorizeInstitutionalProjectAccess({sessionToken:token,projectId,action:'WRITE'});
 if(!access.allowed||access.actor.institutionalUserId!==actor.id)throw Error('PANDILLAS_CROSS_DENIED');
 const db=getInstitutionalAdminDb(),evidence=perfiladorPandillasCrossEvidence(cross,actor),id=evidence.evidenceId;
 const receipt=db.doc('projects/'+projectId+'/perfiladorPandillasCrosses/'+cross.fingerprint);
 await db.runTransaction(async tx=>{
  const ref=db.doc('projects/'+projectId),snapshot=await tx.get(ref),priorReceipt=await tx.get(receipt),project=snapshot.data();
  if(!active(project)||perfiladorCrossHash(perfiladorCrossProjectScope({...project,id:projectId}))!==expectedScope)throw Error('PANDILLAS_CROSS_CHANGED');
  // Keep the existing legacy evidence projection synchronized without merging conflicts.
  const rootEvidence=project!.evidence,nestedEvidence=project!.iaAnalysis?.evidence;
  if(rootEvidence!==undefined&&!Array.isArray(rootEvidence)||nestedEvidence!==undefined&&!Array.isArray(nestedEvidence))throw Error('PANDILLAS_CROSS_CHANGED');
  if(rootEvidence?.length&&nestedEvidence?.length&&perfiladorCrossHash(rootEvidence)!==perfiladorCrossHash(nestedEvidence))throw Error('PANDILLAS_CROSS_CHANGED');
  const evidenceRows=rootEvidence?.length?rootEvidence:nestedEvidence?.length?nestedEvidence:rootEvidence??[];
  const fresh=await resolveInstitutionalSessionIdentity(token);
  if(fresh.institutionalUserId!==actor.id||fresh.username!==actor.username||fresh.role!==actor.role)throw Error('PANDILLAS_CROSS_DENIED');
  const stored=priorReceipt.data();
  if(stored&&stored.actorId!==actor.id)throw Error('PANDILLAS_CROSS_CHANGED');
  const accepted=stored?.cross??cross,acceptedEvidence=stored?.evidence??evidence;
  const row={id,engine:'Pandillas · cruce documental y geográfico',source:'INSTITUTIONAL_PANDILLAS',provider:'INSTITUTIONAL_CATALOG',type:'Contextualizada',status:'Integrado',
   sweepStatus:accepted.status,generatedAt:accepted.queriedAt,traceabilityId:id,evidenceIds:[id],result:{nombre:accepted.matches.map((m:CrossMatch)=>m.name).join('; '),hallazgo:accepted.summary},data:accepted.summary,context:accepted.request.query,
   humanValidationStatus:'APPROVED',validatedAt:acceptedEvidence.validatedAt,validatedBy:acceptedEvidence.validatedBy,geographyId:accepted.geographyId};
  const sweeps=Array.isArray(project!.sweeps)?project!.sweeps:[];
  const next={...project,evidence:evidenceRows.some((e:any)=>e.evidenceId===id)?evidenceRows:[...evidenceRows,acceptedEvidence],sweeps:sweeps.some((s:any)=>s.id===id)?sweeps:[...sweeps,row],perfiladorPandillasCross:accepted};
  if(Buffer.byteLength(JSON.stringify(next))>900000)throw Error('PANDILLAS_CROSS_CAPACITY');
  if(!stored)tx.create(receipt,{schema:'PERFILADOR_PANDILLAS_RECEIPT_V1',actorId:actor.id,cross,evidence,scopeHash:expectedScope});
  tx.update(ref,{evidence:next.evidence,sweeps:next.sweeps,perfiladorPandillasCross:accepted,...(nestedEvidence!==undefined?{'iaAnalysis.evidence':next.evidence}:{})});
  if(!stored)tx.create(db.doc('audit_logs/'+id),{projectId,action:'PERFILADOR_PANDILLAS_CROSS_ACCEPTED',actorInstitutionalUserId:actor.id,timestamp:accepted.queriedAt,traceabilityId:id,fingerprint:cross.fingerprint,source:'SERVER'});
 });
}

/** Only server receipts may supply the documentary result to institutional reports. */
export async function resolvePerfiladorPandillasReportBindings(project:Record<string,any>,token:unknown,overrides:Partial<{
 list:()=>Promise<GangEntity[]>;receipt:(fingerprint:string)=>Promise<any>;
 sourcePolicy:'CURRENT_CATALOG'|'RECEIPT_AS_CAPTURED';
}>={}){
 // Report annotations are a server projection, never a persisted/client grant.
 project={...project};delete project.perfiladorPandillasCrossReportState;
 const rows=Array.isArray(project.evidence)?project.evidence:[],managed=rows.filter((e:any)=>e?.source==='INSTITUTIONAL_PANDILLAS'&&typeof e.evidenceId==='string'&&e.evidenceId.startsWith('pandillas-cross-'));
 if(!managed.length)return project.perfiladorPandillasCross?{...project,perfiladorPandillasCross:undefined}:project;
 const d={list:async()=>{const rows=await new InstitutionalPandillasRepository().listMasterGangs();return rows.map(({scope,custody,...g})=>({...g,projectId:custody.custodyProjectId}));},
  receipt:async(fingerprint:string)=>(await getInstitutionalAdminDb().doc('projects/'+project.id+'/perfiladorPandillasCrosses/'+fingerprint).get()).data(),...overrides};
 if(typeof token!=='string'||!token)throw Error('PANDILLAS_CROSS_DENIED');
 const catalog=await d.list(),current=new Set(catalog.map(g=>g.id)),catalogHash=perfiladorCrossHash(catalogScope(catalog)),excluded=new Set<string>();
 let verifiedCross:PerfiladorPandillasCross|undefined,retainedSnapshot=false;
 for(const item of managed){
  const hash=item.evidenceId.slice('pandillas-cross-'.length);
  if(!/^[a-f0-9]{64}$/.test(hash))throw Error('PANDILLAS_CROSS_CHANGED');
  const receipt=await d.receipt(hash),cross=receipt?.cross;
  if(receipt?.schema!=='PERFILADOR_PANDILLAS_RECEIPT_V1'||!cross||cross.projectId!==project.id||cross.fingerprint!==hash
   ||perfiladorCrossHash(receipt.evidence)!==perfiladorCrossHash(item))throw Error('PANDILLAS_CROSS_CHANGED');
  if(project.perfiladorPandillasCross?.fingerprint===hash){if(perfiladorCrossHash(project.perfiladorPandillasCross)!==perfiladorCrossHash(cross))throw Error('PANDILLAS_CROSS_CHANGED');verifiedCross=cross;}
  const scopeChanged=receipt.scopeHash!==perfiladorCrossHash(perfiladorCrossProjectScope(project)),referenceUnavailable=cross.matches.some((m:CrossMatch)=>!current.has(m.gangId)),catalogChanged=!!cross.catalogSnapshotHash&&cross.catalogSnapshotHash!==catalogHash;
  const dated=typeof cross.queriedAt==='string'&&Number.isFinite(Date.parse(cross.queriedAt));
  if(scopeChanged||referenceUnavailable||catalogChanged&&(overrides.sourcePolicy!=='RECEIPT_AS_CAPTURED'||!dated))excluded.add(item.evidenceId);
  else if(catalogChanged&&project.perfiladorPandillasCross?.fingerprint===hash)retainedSnapshot=true;
 }
 const reportState=retainedSnapshot&&verifiedCross&&!excluded.has('pandillas-cross-'+verifiedCross.fingerprint)?{schema:'PANDILLAS_CAPTURED_REPORT_SOURCE_V1',status:'AS_CAPTURED',queriedAt:verifiedCross.queriedAt,receiptFingerprint:verifiedCross.fingerprint,currentCatalogEquivalent:false,limitations:['Se utiliza la consulta documental guardada en la fecha indicada por su fuente. El catálogo recibió cambios posteriores; esta consulta no acredita su estado actual.','Las coincidencias son referencias documentales y geográficas, no prueba de pertenencia individual, actividad delictiva ni control territorial.']}:undefined;
 if(reportState)return {...project,evidence:rows.filter((e:any)=>!excluded.has(e.evidenceId)),sweeps:(project.sweeps??[]).filter((s:any)=>!excluded.has(s.id)),perfiladorPandillasCross:verifiedCross,perfiladorPandillasCrossReportState:reportState};
 if(!excluded.size&&(!project.perfiladorPandillasCross||verifiedCross))return project;
 return {...project,evidence:rows.filter((e:any)=>!excluded.has(e.evidenceId)),sweeps:(project.sweeps??[]).filter((s:any)=>!excluded.has(s.id)),perfiladorPandillasCross:verifiedCross&&!excluded.has('pandillas-cross-'+verifiedCross.fingerprint)?verifiedCross:undefined};
}
