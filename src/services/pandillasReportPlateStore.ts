import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {serializePrivateReportEvidence} from './pandillasReportEvidenceStore';
import type {createPandillasReportTerritoryPlateService} from './pandillasReportTerritoryPlateService';
type Plate=Extract<Awaited<ReturnType<ReturnType<typeof createPandillasReportTerritoryPlateService>['generate']>>,{status:'DRAFT_REQUIRES_REVIEW'}>;
/** Private server binding, supplied by the authenticated admitted-scope resolver.
 * Not an upload DTO and not authority to render/admit/include a map. */
export interface ReportPlateBinding{projectId:string;actorId:string;draftVersion:number;snapshotKey:string}
export interface PrivateReportPlateReference{schemaVersion:'PANDILLAS_PRIVATE_PLATE_V1';objectPath:string;generation:string;bytes:number;objectSha256:string;svgSha256:string;manifestSha256:string}
const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const fail=(code='REPORT_PLATE_STORAGE_UNAVAILABLE'):never=>{throw Error(code);};
const hashValid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function scopeKey(b:ReportPlateBinding){
 if(!b||!reportContextId(b.projectId)||!reportContextId(b.actorId)||!Number.isSafeInteger(b.draftVersion)||b.draftVersion<1||!hashValid(b.snapshotKey))return fail('REPORT_PLATE_STORAGE_BINDING_INVALID');
 return sha(JSON.stringify([b.projectId,b.actorId,b.draftVersion,b.snapshotKey]));
}
function plateValid(b:ReportPlateBinding,p:Plate){
 if(!p||p.status!=='DRAFT_REQUIRES_REVIEW'||p.projectId!==b.projectId||p.draftVersion!==b.draftVersion||p.snapshotKey!==b.snapshotKey
  ||p.mapId!=='territory'||p.mimeType!=='image/svg+xml'||p.certified!==false||p.publicationAllowed!==false||p.canInclude!==false||p.artifactsGenerated!==1
  ||typeof p.svg!=='string'||!hashValid(p.sha256)||sha(p.svg)!==p.sha256||Buffer.byteLength(p.svg)!==p.byteLength
  ||!p.manifest||p.manifest.baseMapUsed!==false||!Array.isArray(p.manifest.territories)||!p.manifest.territories.length
  ||p.manifest.territories.length>20||!Array.isArray(p.manifest.gangs)||!p.manifest.gangs.length||p.manifest.gangs.length>20)return fail('REPORT_PLATE_STORAGE_BINDING_INVALID');
}
/** Immutable JSON envelope with SVG + manifest. No public/signed URL or token.
 * Checkpoint MUST freshly revalidate identity, draft, grants, custody and admitted
 * scope. Only trusted renderer output belongs here; this is not an SVG sanitizer.
 * A receipt failure may leave a private orphan; exact retries never overwrite it. */
export function createPandillasReportPlateStore(overrides:Partial<{bucket:typeof getInstitutionalAdminBucket}>={}){
 const deps={bucket:getInstitutionalAdminBucket,...overrides};
 const objectPath=(b:ReportPlateBinding,svgHash:string)=>`projects/${b.projectId}/pandillas-report-plates/${scopeKey(b)}/${svgHash}.json`;
 const store={
  async put(binding:ReportPlateBinding,plate:Plate,checkpoint:()=>Promise<void>):Promise<PrivateReportPlateReference>{
   if(typeof checkpoint!=='function')return fail('REPORT_PLATE_STORAGE_BINDING_INVALID');
   scopeKey(binding);plateValid(binding,plate);
   const b=JSON.parse(serializePrivateReportEvidence(binding).toString('utf8')) as ReportPlateBinding;
   const p=JSON.parse(serializePrivateReportEvidence(plate).toString('utf8')) as Plate,manifestSha256=sha(serializePrivateReportEvidence(p.manifest));
   const envelope={schemaVersion:'PANDILLAS_PRIVATE_PLATE_V1',binding:b,reviewStatus:'PENDING_REVIEW',publicationAllowed:false,manifestSha256,plate:p};
   const bytes=serializePrivateReportEvidence(envelope),objectSha256=sha(bytes),path=objectPath(b,p.sha256);
   await checkpoint();const file=deps.bucket().file(path);
   try{await file.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/json',cacheControl:'private, no-store',metadata:{sha256:objectSha256}}});}
   catch(e:any){if(e?.code!==412)return fail();}
   const [metadata]=await file.getMetadata(),generation=String(metadata.generation??'');
   if(!/^[1-9][0-9]*$/.test(generation)||Number(metadata.size)!==bytes.length||metadata.metadata?.sha256!==objectSha256)return fail('REPORT_PLATE_STORAGE_IMMUTABLE_CONFLICT');
   const [stored]=await deps.bucket().file(path,{generation}).download();
   if(stored.length!==bytes.length||sha(stored)!==objectSha256)return fail('REPORT_PLATE_STORAGE_IMMUTABLE_CONFLICT');
   await checkpoint();
   return {schemaVersion:'PANDILLAS_PRIVATE_PLATE_V1',objectPath:path,generation,bytes:bytes.length,objectSha256,svgSha256:p.sha256,manifestSha256};
  },
  async read(binding:ReportPlateBinding,reference:PrivateReportPlateReference,checkpoint:()=>Promise<void>):Promise<Plate>{
   if(typeof checkpoint!=='function')return fail('REPORT_PLATE_STORAGE_BINDING_INVALID');scopeKey(binding);
   const b=structuredClone(binding),r=structuredClone(reference);
   if(!r||r.schemaVersion!=='PANDILLAS_PRIVATE_PLATE_V1'||![r.svgSha256,r.objectSha256,r.manifestSha256].every(hashValid)
    ||r.objectPath!==objectPath(b,r.svgSha256)||!/^[1-9][0-9]*$/.test(r.generation)||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>2*1024*1024)return fail('REPORT_PLATE_STORAGE_BINDING_INVALID');
   await checkpoint();const file=deps.bucket().file(r.objectPath,{generation:r.generation}),[metadata]=await file.getMetadata();
   if(String(metadata.generation)!==r.generation||Number(metadata.size)!==r.bytes||metadata.metadata?.sha256!==r.objectSha256)return fail('REPORT_PLATE_STORAGE_INTEGRITY_FAILED');
   const [bytes]=await file.download();if(bytes.length!==r.bytes||sha(bytes)!==r.objectSha256)return fail('REPORT_PLATE_STORAGE_INTEGRITY_FAILED');
   let envelope;try{envelope=JSON.parse(bytes.toString('utf8'));}catch{return fail('REPORT_PLATE_STORAGE_INTEGRITY_FAILED');}
   if(envelope.schemaVersion!==r.schemaVersion||envelope.reviewStatus!=='PENDING_REVIEW'||envelope.publicationAllowed!==false
    ||!envelope.binding||['projectId','actorId','draftVersion','snapshotKey'].some(k=>envelope.binding[k]!==b[k as keyof ReportPlateBinding])
    ||envelope.manifestSha256!==r.manifestSha256||sha(serializePrivateReportEvidence(envelope.plate?.manifest))!==r.manifestSha256)return fail('REPORT_PLATE_STORAGE_INTEGRITY_FAILED');
   plateValid(b,envelope.plate);if(envelope.plate.sha256!==r.svgSha256)return fail('REPORT_PLATE_STORAGE_INTEGRITY_FAILED');
   await checkpoint();return envelope.plate;
  },
 };
 const protect=async<T>(work:()=>Promise<T>):Promise<T>=>{try{return await work();}catch(e){if(e instanceof Error&&/^REPORT_(PLATE_STORAGE|EVIDENCE)_[A-Z_]+$/.test(e.message))throw e;return fail();}};
 return {put:(...args:Parameters<typeof store.put>)=>protect(()=>store.put(...args)),read:(...args:Parameters<typeof store.read>)=>protect(()=>store.read(...args))};
}
