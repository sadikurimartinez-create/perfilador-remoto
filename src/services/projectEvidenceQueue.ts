"use client";
import Dexie,{type Table} from 'dexie';
import type {FieldDraftPhoto} from '@/services/fieldProjectDraftStore';
import type {CabinetCompletionResult} from '@/components/cabinet/cabinetCompletionContract';
import {currentPerfiladorDataEpoch,currentCaseDraft,PANDILLAS_CUSTODY_ID} from '@/utils/perfiladorDataEpoch';
export type QueuedEvidence={id:string;actorId:string;projectId:string;file:File;kind:'PHOTO'|'DOCUMENT';live:boolean;context?:string;metadata?:Record<string,any>;lat?:number|null;lng?:number|null;needsLocation?:boolean;createdAt:number;dataEpoch?:string};
export type CabinetEvidenceBridge={key:string;actorId:string;projectId:string;result:CabinetCompletionResult;createdAt:number;completedEvidenceIndexes:number[];completedPoiIds:string[];captureIds:string[];poiIds:Record<string,string>;retryCount?:number;dataEpoch?:string};
type CabinetCreationDraft={actorId:string;name:string;result:CabinetCompletionResult;photos?:FieldDraftPhoto[];projectId?:string|null;updatedAt:number;dataEpoch?:string};
class EvidenceQueueDB extends Dexie{
 items!:Table<QueuedEvidence,string>;bridges!:Table<CabinetEvidenceBridge,string>;cabinetDrafts!:Table<CabinetCreationDraft,string>;
 constructor(){super('EigoProjectEvidenceQueue');this.version(1).stores({items:'id,[actorId+projectId],createdAt',bridges:'key,[actorId+projectId]',cabinetDrafts:'actorId'});}
}
const db=new EvidenceQueueDB();let writes:Promise<unknown>=Promise.resolve();
function serialized<T>(fn:()=>Promise<T>){const next=writes.then(fn,fn);writes=next.catch(()=>undefined);return next;}
export function newEvidenceCaptureId(){if(typeof crypto.randomUUID==='function')return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
export function queueEvidence(item:QueuedEvidence){return serialized(()=>db.items.put({...item,dataEpoch:currentPerfiladorDataEpoch()}));}
export async function listQueuedEvidence(actorId:string,projectId:string){await writes;return (await db.items.where('[actorId+projectId]').equals([actorId,projectId]).sortBy('createdAt')).filter(row=>!!currentCaseDraft(row));}
export function removeQueuedEvidence(id:string){return serialized(()=>db.items.delete(id));}
export function saveCabinetBridge(bridge:CabinetEvidenceBridge){return serialized(()=>db.bridges.put({...bridge,dataEpoch:currentPerfiladorDataEpoch()}));}
export async function readCabinetBridge(actorId:string,projectId:string){await writes;return currentCaseDraft(await db.bridges.get(actorId+':'+projectId));}
export function removeCabinetBridge(actorId:string,projectId:string){return serialized(()=>db.bridges.delete(actorId+':'+projectId));}
export function saveCabinetCreationDraft(draft:CabinetCreationDraft){return serialized(()=>db.cabinetDrafts.put({...draft,dataEpoch:currentPerfiladorDataEpoch()}));}
export async function readCabinetCreationDraft(actorId:string){await writes;return currentCaseDraft(await db.cabinetDrafts.get(actorId));}
export function clearObsoleteQueuedEvidence(epoch:string){return serialized(async()=>{let count=0;for(const table of [db.items,db.bridges,db.cabinetDrafts])count+=await table.filter(row=>row.projectId!==PANDILLAS_CUSTODY_ID&&row.dataEpoch!==epoch).delete();return count;});}
export function removeCabinetCreationDraft(actorId:string){return serialized(()=>db.cabinetDrafts.delete(actorId));}

export function countPendingProjectEvidence(actorId:string,projectId:string){
 return Promise.all([db.items.where('[actorId+projectId]').equals([actorId,projectId]).count(),db.bridges.get(actorId+':'+projectId)]).then(([count,bridge])=>count+(bridge?1:0));
}
