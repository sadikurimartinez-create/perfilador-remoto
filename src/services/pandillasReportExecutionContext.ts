import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {assertPendingNominalAssociations,assertDocumentedInfluenceZones} from '@/types/pandillasInfluenceZones';
import {parseBaseMapLink} from '@/modules/pandillas/pandillasBaseMapLink';

const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const fingerprint=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
/** Internal context only. A context hash is NOT territorial admission or execution authority.
 * No geometry lookup, provider request, database write or READY result exists here. */
export function createPandillasReportExecutionContext(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;
}>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,...overrides};
 const fail=(code='REPORT_EXECUTION_CONTEXT_DENIED'):never=>{throw Error(code);};
 const active=(data:any)=>{if(!data||data.deleted!==undefined&&data.deleted!==false||data.estado==='ARCHIVADO'||data.status==='ARCHIVADO')fail();};
 async function access(token:unknown,projectId:string,action:'READ'|'WRITE',actor?:string){
  const r=await deps.authorize({sessionToken:token,projectId,action});
  if(!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&r.actor.institutionalUserId!==actor)return fail();
  return r.actor.institutionalUserId;
 }
 async function read(token:unknown,projectId:string,version:number){
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)return fail('REPORT_EXECUTION_CONTEXT_INVALID');
  try{
   const [actorId,writerId]=await Promise.all([access(token,projectId,'READ'),access(token,projectId,'WRITE')]);
   if(actorId!==writerId)return fail();
   const db=deps.database();
   return await db.runTransaction(async tx=>{
    const [project,saved]=await Promise.all([tx.get(db.doc(`projects/${projectId}`)),tx.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actorId}`))]);
    active(project.data());
    const draft=readStoredReportDraft(saved.data(),projectId,actorId);
    if(draft.version!==version)return fail('REPORT_EXECUTION_CONTEXT_CONFLICT');
    const snapshots=await Promise.all(draft.selectedGangIds.map(id=>tx.get(db.doc(`pandillas/${id}`))));
    const masters=snapshots.map((snapshot,index)=>{
     const id=draft.selectedGangIds[index],data=snapshot.data();active(data);
     if(data!.id!==undefined&&data!.id!==id)return fail();
     const custodyProjectId=resolveLegacyPandillasCustody({id,projectId:data!.projectId}).custodyProjectId;
     if(!reportContextId(custodyProjectId))return fail();
     return {id,custodyProjectId,data:data!};
    });
    const custodies=[...new Set(masters.map(m=>m.custodyProjectId))].sort();
    await Promise.all(custodies.map(async id=>{const [project]=await Promise.all([tx.get(db.doc(`projects/${id}`)),access(token,id,'READ',actorId)]);active(project.data());}));
    // Only inspect references after access to every custody has been established.
    const gangs=await Promise.all(masters.map(async({id,custodyProjectId,data})=>{
     const nominal=data.asociacionesTerritorialesNominalesPendientes,documented=data.zonasInfluenciaDocumentadas;
     if((nominal?.items?.length??0)+(documented?.items?.length??0)>500)return fail('REPORT_EXECUTION_CONTEXT_LIMIT');
     assertPendingNominalAssociations(nominal,id);assertDocumentedInfluenceZones(documented,id);
     const storedLink=(await tx.get(db.doc(`projects/${custodyProjectId}/pandillasBaseMapLinks/${id}`))).data();
     const visualReference=storedLink?parseBaseMapLink(storedLink,id,custodyProjectId,data.coloniasAsociadas):null;
     return {id,custodyProjectId,nominal:nominal??null,documented:documented??null,visualReference,...(data.inegiInfluenceSelection?{selectedInfluence:data.inegiInfluenceSelection}:{})};
    }));
    const context={actorId,projectId,draftVersion:version,draftUpdatedAt:draft.updatedAt,plan:draft.plan,selectedGangIds:draft.selectedGangIds,gangs};
    if(Buffer.byteLength(canonical(context))>2*1024*1024)return fail('REPORT_EXECUTION_CONTEXT_LIMIT');
    await Promise.all([access(token,projectId,'READ',actorId),access(token,projectId,'WRITE',actorId),
     ...custodies.map(id=>access(token,id,'READ',actorId))]);
    return {...structuredClone(context),contextFingerprint:fingerprint(context),territoryAdmissionGranted:false as const,executionAllowed:false as const};
   });
  }catch(error){if(error instanceof Error&&/^REPORT_EXECUTION_CONTEXT_/.test(error.message))throw error;return fail('REPORT_EXECUTION_CONTEXT_UNAVAILABLE');}
 }
 return {read,async revalidate(token:unknown,projectId:string,version:number,expectedFingerprint:string){
  if(!/^[a-f0-9]{64}$/.test(expectedFingerprint))return fail('REPORT_EXECUTION_CONTEXT_INVALID');
  const current=await read(token,projectId,version);
  if(current.contextFingerprint!==expectedFingerprint)return fail('REPORT_EXECUTION_CONTEXT_CONFLICT');
  return current;
 }};
}
