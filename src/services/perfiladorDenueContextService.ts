import 'server-only';
import {perfiladorInterestRadius,perfiladorAnalysisArea,PERFILADOR_AREA_POLICY} from '@/utils/perfiladorAnalysisArea';
import {createHash} from 'crypto';
import {gzipSync,gunzipSync} from 'zlib';
import {FieldValue} from 'firebase-admin/firestore';
import {getInstitutionalAdminBucket,getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import {prepareDenuePoisForProject,mergeStructuredRecords} from '@/utils/institutionalStructuredPersistence';
import {scopeDenueCirclePois} from '@/utils/denueCircleScope';
const MAX_BYTES=16*1024*1024;
const hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const stable=(value:any):string=>Array.isArray(value)?'['+value.map(stable).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}':JSON.stringify(value);
export function denueContextGeographyFingerprint(value:unknown){
 const geo=deserializeCanonicalGeographyFromFirestore(value as any);if(!geo||geo.validationStatus!=='VALID')throw Error('DENUE_CONTEXT_GEOGRAPHY_REQUIRED');
 const area=perfiladorAnalysisArea({canonicalGeography:geo});
 return hash(stable({policy:PERFILADOR_AREA_POLICY,id:geo.geographyId,type:geo.type,geometry:geo.geometry,center:area?.center,radiusMeters:area?.radiusMeters}));
}
type Dependencies={database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket};
const dependencies=(overrides:Partial<Dependencies>)=>({database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,...overrides});
const validReference=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
async function putJson(bucket:ReturnType<Dependencies['bucket']>,path:string,value:unknown){
 const raw=Buffer.from(JSON.stringify(value));if(raw.length>MAX_BYTES)throw Error('DENUE_CONTEXT_CAPACITY_EXCEEDED');
 const sha256=hash(raw),file=bucket.file(path);
 try{await file.save(gzipSync(raw),{resumable:false,preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/octet-stream',cacheControl:'private, no-store',contentDisposition:'attachment'}});}
 catch(error){if(Number((error as any)?.code)!==412)throw error;const existing=gunzipSync((await file.download())[0],{maxOutputLength:MAX_BYTES});if(hash(existing)!==sha256)throw Error('DENUE_CONTEXT_STORAGE_CONFLICT');}
 return sha256;
}
async function readJson(bucket:ReturnType<Dependencies['bucket']>,path:string,sha256:string){
 const compressed=(await bucket.file(path).download())[0];if(compressed.length>MAX_BYTES)throw Error('DENUE_CONTEXT_CAPACITY_EXCEEDED');
 const raw=gunzipSync(compressed,{maxOutputLength:MAX_BYTES});if(hash(raw)!==sha256)throw Error('DENUE_CONTEXT_INTEGRITY_FAILED');return JSON.parse(raw.toString('utf8'));
}
export async function stagePerfiladorDenueQuery(input:{projectId:string;actorId:string;reference:string;geography:unknown;result:any},overrides:Partial<Dependencies>={}){
 if(!validReference(input.reference))throw Error('DENUE_CONTEXT_REFERENCE_INVALID');
 const deps=dependencies(overrides),db=deps.database(),geographyFingerprint=denueContextGeographyFingerprint(input.geography),storagePath='projects/'+input.projectId+'/private-denue/queries/'+input.reference+'.json.gz';
 const sha256=await putJson(deps.bucket(),storagePath,{version:'PERFILADOR_DENUE_QUERY_V1',projectId:input.projectId,actorId:input.actorId,geographyFingerprint,result:input.result});
 await db.doc('projects/'+input.projectId+'/denueQueryReceipts/'+input.reference).create({projectId:input.projectId,actorId:input.actorId,reference:input.reference,geographyFingerprint,radiusMeters:input.result.queryArea?.radiusMeters||500,storagePath,sha256,createdAt:new Date().toISOString()});
}
/** Root references are checked against a server-only registry and an immutable private blob. */
export async function readPerfiladorDenueContext(projectId:string,project:any,overrides:Partial<Dependencies>={}):Promise<{pois:any[];contextRef:any|null;stale:boolean}>{
 const reference=project.denueContextRef,legacy=(Array.isArray(project.denuePois)?project.denuePois:[]).filter((p:any)=>p.expedienteId===projectId&&p.isCriminalEvidence===false&&p.epistemicIntegrity?.acquisitionMode==='OBSERVED'&&p.epistemicIntegrity?.acquisitionStatus==='ACQUIRED'&&p.epistemicIntegrity?.isSimulated!==true);
 if(!reference)return {pois:[],contextRef:null,stale:legacy.length>0};
 const deps=dependencies(overrides),db=deps.database();
 if(typeof reference.contextId!=='string'||!/^[a-f0-9]{64}$/.test(reference.contextId))throw Error('DENUE_CONTEXT_REFERENCE_INVALID');
 const trusted=(await db.doc('projects/'+projectId+'/denueContexts/'+reference.contextId).get()).data();
 if(!trusted||trusted.projectId!==projectId||trusted.sha256!==reference.sha256||trusted.contextId!==reference.contextId||trusted.storagePath!=='projects/'+projectId+'/private-denue/contexts/'+reference.contextId+'.json.gz')throw Error('DENUE_CONTEXT_REFERENCE_INVALID');
 if(trusted.geographyFingerprint!==denueContextGeographyFingerprint(project.canonicalGeography)||(trusted.radiusMeters||500)!==perfiladorInterestRadius(project))return {pois:[],contextRef:trusted,stale:true};
 const payload=await readJson(deps.bucket(),trusted.storagePath,trusted.sha256);
 if(payload.version!=='PERFILADOR_DENUE_CONTEXT_V1'||payload.projectId!==projectId||payload.geographyFingerprint!==trusted.geographyFingerprint||!Array.isArray(payload.pois)||payload.pois.length!==trusted.count||payload.pois.some((p:any)=>p.expedienteId!==projectId||p.isCriminalEvidence!==false))throw Error('DENUE_CONTEXT_INTEGRITY_FAILED');
 const area=perfiladorAnalysisArea(project);if(!area)throw Error('DENUE_CONTEXT_GEOGRAPHY_REQUIRED');
 return {pois:scopeDenueCirclePois(payload.pois,area).pois,contextRef:trusted,stale:false};
}
/** Explicit source incorporation; raw acquisition and every canonical POI remain outside the root document. */
export async function incorporatePerfiladorDenueQuery(projectId:string,actorId:string,reference:string,overrides:Partial<Dependencies>={}){
 if(!validReference(reference))throw Error('DENUE_CONTEXT_REFERENCE_INVALID');
 const deps=dependencies(overrides),db=deps.database(),parentRef=db.doc('projects/'+projectId),parent=(await parentRef.get()).data();
 if(!parent||parent.deleted||['ARCHIVADO','CERRADO'].includes(parent.estado)||parent.status==='ARCHIVADO')throw Error('DENUE_CONTEXT_PROJECT_UNAVAILABLE');
 const previous=await readPerfiladorDenueContext(projectId,parent,deps);
 if(previous.contextRef?.queryReferences?.includes(reference)&&!previous.stale)return {contextRef:previous.contextRef,count:previous.pois.length};
 const receipt=(await db.doc('projects/'+projectId+'/denueQueryReceipts/'+reference).get()).data();
 if(!receipt||receipt.projectId!==projectId||receipt.actorId!==actorId||receipt.storagePath!=='projects/'+projectId+'/private-denue/queries/'+reference+'.json.gz'||!Number.isFinite(Date.parse(receipt.createdAt))||Date.now()-Date.parse(receipt.createdAt)>2*60*60*1000)throw Error('DENUE_CONTEXT_QUERY_EXPIRED');
 if(receipt.geographyFingerprint!==denueContextGeographyFingerprint(parent.canonicalGeography)||(receipt.radiusMeters||500)!==perfiladorInterestRadius(parent))throw Error('DENUE_CONTEXT_GEOGRAPHY_CHANGED');
 const query=await readJson(deps.bucket(),receipt.storagePath,receipt.sha256);
 if(query.version!=='PERFILADOR_DENUE_QUERY_V1'||query.projectId!==projectId||query.actorId!==actorId||query.geographyFingerprint!==receipt.geographyFingerprint||query.result?.exito!==true||query.result.denueStatus!=='SUCCESS')throw Error('DENUE_CONTEXT_INTEGRITY_FAILED');
 const incoming=prepareDenuePoisForProject(query.result,{expedienteId:projectId,canonicalGeography:parent.canonicalGeography,radiusMeters:query.result.queryArea?.radiusMeters||500});
 if(!incoming.length)throw Error('DENUE_CONTEXT_NO_COMPATIBLE_POIS');
 const pois=mergeStructuredRecords(previous.stale?[]:previous.pois,incoming,p=>p.traceabilityId),queryReferences=[...new Set([...(previous.stale?[]:previous.contextRef?.queryReferences||[]),reference])];
 const payload={version:'PERFILADOR_DENUE_CONTEXT_V1',projectId,geographyFingerprint:receipt.geographyFingerprint,radiusMeters:receipt.radiusMeters||500,pois,queryReferences,legacySource:parent.denuePois||[]};
 const contextId=hash(JSON.stringify(payload)),storagePath='projects/'+projectId+'/private-denue/contexts/'+contextId+'.json.gz',sha256=await putJson(deps.bucket(),storagePath,payload);
 const contextRef={version:'PERFILADOR_DENUE_CONTEXT_REF_V1',projectId,contextId,storagePath,sha256,geographyFingerprint:receipt.geographyFingerprint,radiusMeters:receipt.radiusMeters||500,count:pois.length,queryReferences,incorporatedAt:new Date().toISOString(),incorporatedBy:actorId};
 const stored=await db.runTransaction(async tx=>{
  const current=(await tx.get(parentRef)).data(),manifestRef=db.doc('projects/'+projectId+'/denueContexts/'+contextId),existing=(await tx.get(manifestRef)).data();
  if(!current||current.deleted||['ARCHIVADO','CERRADO'].includes(current.estado)||current.status==='ARCHIVADO'||denueContextGeographyFingerprint(current.canonicalGeography)!==receipt.geographyFingerprint||perfiladorInterestRadius(current)!==(receipt.radiusMeters||500))throw Error('DENUE_CONTEXT_GEOGRAPHY_CHANGED');
  if(current.denueContextRef?.contextId===contextId&&existing)return existing;
  if((current.denueContextRef?.contextId||null)!==(parent.denueContextRef?.contextId||null))throw Error('DENUE_CONTEXT_CHANGED_RETRY');
  if(!existing)tx.create(manifestRef,contextRef);
  tx.update(parentRef,{denueContextRef:existing||contextRef,denuePois:FieldValue.delete(),institutionalSourceRevision:(Number.isSafeInteger(current.institutionalSourceRevision)?current.institutionalSourceRevision:0)+1});
  if(!existing)tx.create(db.doc('audit_logs/denue-context-'+contextId),{projectId,actorInstitutionalUserId:actorId,action:'DENUE_CONTEXT_INCORPORATED',contextId,sourceCount:pois.length,createdAt:contextRef.incorporatedAt});
  return existing||contextRef;
 });
 return {contextRef:stored,count:pois.length};
}
