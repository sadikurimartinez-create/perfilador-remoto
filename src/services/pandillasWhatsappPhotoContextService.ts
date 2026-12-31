import 'server-only';
import {randomUUID} from 'node:crypto';
import type {Firestore,Transaction} from 'firebase-admin/firestore';
import type {WaFinding,WaReviewChoice} from '@/modules/pandillas/whatsappReview';
import {selectWaPhotoCandidates,WA_PHOTO_CONTEXT_MS,type WaPhotoContext,type WaPhotoCandidate,type WaPhotoMessage} from '@/modules/pandillas/whatsappReviewPhotoContext';
import {waDigest} from './pandillasWhatsappExtraction';
import type {whatsappOperations} from './whatsappOperationsClient';

const digest=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value);
const validMessage=(value:any):value is WaPhotoMessage=>!!value&&uuid(value.id)&&uuid(value.groupId)&&typeof value.text==='string'&&value.text.length<=100000&&[value.sourceSentAt,value.receivedAt].every(v=>typeof v==='string'&&Number.isFinite(Date.parse(v)))&&Array.isArray(value.media)&&value.media.every((m:any)=>uuid(m?.assetId)&&typeof m.mimeType==='string'&&typeof m.state==='string'&&[m.receivedAt,m.sourceSentAt].every(v=>typeof v==='string'&&Number.isFinite(Date.parse(v))));
type PhotoContextRecord={findingId:string;fingerprint:string;findingVersion:number;actorId:string;createdAt:string;expiresAt:string;candidates:WaPhotoCandidate[]};
export function createPandillasWhatsappPhotoContextService(db:Firestore,operations:typeof whatsappOperations,now:()=>Date){
 async function read(contextId:string,finding:WaFinding,actorId:string,checkExpiry=true):Promise<PhotoContextRecord>{
  if(!digest(contextId))throw Error('WA_REVIEW_INPUT_INVALID');
  const value=(await db.doc('pandillasWaPhotoContexts/'+contextId).get()).data() as PhotoContextRecord|undefined;
  if(!value||value.actorId!==actorId||value.findingId!==finding.id||value.fingerprint!==finding.fingerprint||value.findingVersion!==finding.version||checkExpiry&&Date.parse(value.expiresAt)<=now().getTime())throw Error('WA_REVIEW_PHOTO_CONTEXT_EXPIRED');
  return value;
 }
 async function changed(candidates:WaPhotoCandidate[],tx?:Transaction){
  for(const candidate of candidates){
   if(!candidate.providerMessageId)continue;
   const ref=db.doc('pandillasWaSourceChanges/'+waDigest([candidate.groupId,candidate.providerMessageId]));
   const row=tx?await tx.get(ref):await ref.get();
   if(row.exists&&row.data()!.sourceId!==candidate.sourceMessageId)throw Error('WA_REVIEW_SOURCE_CHANGED');
  }
 }
 async function create(finding:WaFinding,actorId:string):Promise<WaPhotoContext>{
  if(finding.kind!=='INTEGRANTE')throw Error('WA_REVIEW_INPUT_INVALID');
  const messages:WaPhotoMessage[]=[],warnings:string[]=[];
  // A single-field range in a per-group collection needs no composite index.
  for(const source of finding.sources){
   const time=Date.parse(source.sourceSentAt),rows=await db.collection('pandillasWaMessageContext/'+source.groupId+'/messages').where('sourceSentAt','>=',new Date(time-WA_PHOTO_CONTEXT_MS).toISOString()).where('sourceSentAt','<=',new Date(time+WA_PHOTO_CONTEXT_MS).toISOString()).orderBy('sourceSentAt').limit(301).get();
   if(rows.docs.length>300){warnings.push('El contexto archivado supera el límite de consulta; las imágenes mostradas pueden ser parciales.');continue;}
   messages.push(...rows.docs.map(row=>row.data()).filter(validMessage));
  }
  // Existing bridge is read-only. No changes to the collector or its cursor.
  // Its 50-message window is supplemental, not a claim of historic completeness.
  try{
   const recent=await operations({action:'list',actorId,groupIds:[...new Set(finding.sources.map(source=>source.groupId))]});
   if(!Array.isArray(recent.messages))throw Error('INVALID_CONTEXT');
   // Archived versions carry provider IDs needed to detect edits/revocations.
   messages.unshift(...recent.messages.filter(validMessage));
   warnings.push('Se consulta el contexto histórico archivado y los últimos mensajes disponibles del colector. Las imágenes son candidatas por cercanía; confirma su relación con el integrante.');
  }catch{warnings.push('No se pudo consultar el contexto reciente del colector. Se muestran las fuentes originales y el contexto archivado disponible.');}
  const candidates=selectWaPhotoCandidates(finding.sources,messages);
  // Exclude edits/revocations already observed, including when cached originals remain.
  const usable:WaPhotoCandidate[]=[];
  for(const candidate of candidates){try{await changed([candidate]);usable.push(candidate);}catch(error){if((error as Error).message!=='WA_REVIEW_SOURCE_CHANGED')throw error;}}
  const record:PhotoContextRecord={findingId:finding.id,findingVersion:finding.version,fingerprint:finding.fingerprint,actorId,createdAt:now().toISOString(),expiresAt:new Date(now().getTime()+1800000).toISOString(),candidates:usable};
  const contextId=waDigest([record,randomUUID()]);await db.doc('pandillasWaPhotoContexts/'+contextId).create(record);
  return {contextId,candidates:usable,notice:[...new Set(warnings)].join(' ')};
 }
 async function selection(finding:WaFinding,actorId:string,choice:WaReviewChoice){
  if(!choice.memberPhotos?.length)return [];
  const context=await read(choice.photoContextId!,finding,actorId),selected=choice.memberPhotos.map(photo=>context.candidates.find(candidate=>candidate.assetId===photo.assetId&&candidate.sourceMessageId===photo.sourceMessageId));
  if(selected.some(candidate=>!candidate))throw Error('WA_REVIEW_ACCESS_DENIED');
  const candidates=selected as WaPhotoCandidate[];await changed(candidates);return candidates;
 }
 async function candidate(finding:WaFinding,actorId:string,contextId:string,assetId:string){
  const context=await read(contextId,finding,actorId),photo=context.candidates.find(value=>value.assetId===assetId);
  if(!photo)throw Error('WA_REVIEW_ACCESS_DENIED');await changed([photo]);return photo;
 }
 return {create,selection,candidate,changed};
}
