'use client';
import {db} from '@/lib/localDb';
import {clearObsoleteFieldDrafts} from './fieldProjectDraftStore';
import {clearObsoleteQueuedEvidence} from './projectEvidenceQueue';
import {PERFILADOR_DATA_EPOCH_KEY,PANDILLAS_CUSTODY_ID,validatePerfiladorDataEpoch} from '@/utils/perfiladorDataEpoch';
export async function reconcilePerfiladorDataEpoch(fetcher:typeof fetch=fetch){
 const response=await fetcher('/api/perfilador/data-epoch',{credentials:'same-origin',cache:'no-store'});
 if(!response.ok)throw Error('No se pudo verificar el estado de los expedientes. Reintenta antes de recuperar borradores.');
 const state=validatePerfiladorDataEpoch(await response.json());if(!state.epoch)return state;
 const previous=localStorage.getItem(PERFILADOR_DATA_EPOCH_KEY),first=previous!==state.epoch,retired=new Set(state.retiredProjectHashes),known=new Map<string,boolean>();
 async function deleted(id:unknown){if(typeof id!=='string'||id===PANDILLAS_CUSTODY_ID)return false;if(known.has(id))return known.get(id)!;const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))).map(n=>n.toString(16).padStart(2,'0')).join(''),value=retired.has(digest);known.set(id,value);return value;}
 // Never clear users, authentication, preferences or other modules' databases.
 for(const table of [db.projects,db.photos,db.analyses,db.osint_events,db.osint_snapshots]){
  const rows:Record<string,any>[]=await table.toArray(),keys=[];for(const row of rows){const id='projectId' in row?row.projectId:row.id;if(id!==PANDILLAS_CUSTODY_ID&&(first||await deleted(id)))keys.push(table.schema.primKey.keyPath==='projectId'?id:row.id);}
  if(keys.length)await (table as any).bulkDelete(keys);
 }
 await clearObsoleteFieldDrafts(state.epoch);await clearObsoleteQueuedEvidence(state.epoch);
 for(const key of Object.keys(localStorage))if(key.startsWith('eigo_wa_project_sweep_v1_')&&(first||await deleted(key.slice('eigo_wa_project_sweep_v1_'.length))))localStorage.removeItem(key);
 // Advance only after every store confirms cleanup; failures remain retryable.
 localStorage.setItem(PERFILADOR_DATA_EPOCH_KEY,state.epoch);return state;
}
