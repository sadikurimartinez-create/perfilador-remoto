import {parseInformationReservation,INFORMATION_RESERVATION_NOTICE} from '@/modules/pandillas/informationReservation';
import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody,resolvePandillasMasterVersion} from '@/modules/pandillas/pandillasMasterContracts';

type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess};
const fail=():never=>{throw Error('REPORT_DOSSIER_INVENTORY_UNAVAILABLE');};
const active=(v:any)=>{if(!v||v.deleted!==undefined&&v.deleted!==false||v.estado==='ARCHIVADO'||v.status==='ARCHIVADO')fail();};
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const present=(v:unknown)=>typeof v==='string'&&!!v.trim();
/** Internal, read-only inventory. Not an acquisition adapter or personal-data
 * export. Counts indicate fields recorded, never corroborated events or links.
 * SQL grants and Firestore reads are not a distributed atomic transaction. */
export function createPandillasReportDossierInventoryService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,...overrides};
 return {async inspect(token:unknown,projectId:string,expectedVersion:number,expected?:{actorId:string;gangIds:string[]}){
  if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1)fail();
  try{
  let actor:string|undefined=expected?.actorId;
  async function grant(id:string,action:'READ'|'WRITE'){
   const r=await deps.authorize({sessionToken:token,projectId:id,action});
   if(!r.allowed)throw Error('REPORT_DOSSIER_INVENTORY_UNAVAILABLE');
   if(r.projectId!==id||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)fail();
   actor=r.actor.institutionalUserId;
  }
  await grant(projectId,'READ');await grant(projectId,'WRITE');const db=deps.database();
  async function snapshot(){return db.runTransaction(async tx=>{
   active((await tx.get(db.doc(`projects/${projectId}`))).data());
   const saved=await tx.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`));if(!saved.exists)fail();
   const draft=readStoredReportDraft(saved.data(),projectId,actor!);
   if(draft.version!==expectedVersion||!draft.plan.selectedSources.includes('dossier')||!draft.selectedGangIds.length)fail();
   if(expected&&JSON.stringify([...draft.selectedGangIds].sort())!==JSON.stringify([...expected.gangIds].sort()))fail();
   const gangs=[];let textBytes=0;
   const field=(v:unknown)=>{if(v===undefined||v===null)return null;if(typeof v!=='string'||v.length>20000)fail();textBytes+=Buffer.byteLength(v as string,'utf8');if(textBytes>1048576)fail();return v as string;};
   for(const id of draft.selectedGangIds){
    const doc=await tx.get(db.doc(`pandillas/${id}`)),g=doc.data();active(g);
    if(!doc.exists||g!.id!==undefined&&g!.id!==id)fail();
    const custody=resolveLegacyPandillasCustody({id,projectId:g!.projectId});
    active((await tx.get(db.doc(`projects/${custody.custodyProjectId}`))).data());
    await grant(custody.custodyProjectId,'READ');
    const version=resolvePandillasMasterVersion(g!);
    if(version.updatedAt===null||!Array.isArray(g!.integrantes)||g!.integrantes.length>500||g!.integrantes.some((m:any)=>!m||typeof m!=='object'||Array.isArray(m)))fail();
    // Only field-presence booleans enter the inventory. No personal text, names,
    // addresses, roles, ratings, photos or inferred family relations.
    const sourceFields=g!.integrantes.map((m:any)=>[field(m.antecedentes),field(m.detencionesPrevias)]);
    const modus=field(g!.modusOperandi);
    const members:Array<{antecedents:boolean;detentions:boolean}>=sourceFields.map((m:any)=>({antecedents:present(m[0]),detentions:present(m[1])}));
    gangs.push({gangId:id,custodyProjectId:custody.custodyProjectId,masterVersion:version.updatedAt,
     ...(parseInformationReservation(g!.informationReservation)?{informationReservation:{unverified:true as const,notes:''},reservationNotice:INFORMATION_RESERVATION_NOTICE,reservationNotesRequireSeparateReview:true}:{}),
     memberEntries:members.length,withRecordedAntecedents:members.filter(m=>m.antecedents).length,
     withRecordedDetentions:members.filter(m=>m.detentions).length,modusOperandiRecorded:present(modus),
     // Digest binds changes to relevant private source text without exporting it.
     sourceDigest:hash([sourceFields,modus])});
   }
   return {draft,gangs};
  },{readOnly:true});}
   const first=await snapshot();await grant(projectId,'READ');await grant(projectId,'WRITE');
   const second=await snapshot();if(hash(first)!==hash(second))fail();
   await grant(projectId,'READ');await grant(projectId,'WRITE');
   for(const id of new Set(second.gangs.map(g=>g.custodyProjectId)))await grant(id,'READ');
   return {schemaVersion:'PANDILLAS_REPORT_DOSSIER_INVENTORY_V1' as const,projectId,draftVersion:expectedVersion,
    status:'INVENTORY_ONLY' as const,reviewStatus:'PENDING_REVIEW' as const,
    gangs:second.gangs.map(({custodyProjectId,sourceDigest,...row})=>row),
    snapshotFingerprint:hash(second),personalDataIncluded:false,sourceTextIncluded:false,
    relationshipsInferred:false,independentEvents:null,providerCalls:0,canIncludeInFinalReport:false,
    limitations:['Entradas y campos registrados, no personas únicas ni hechos corroborados.',
     'No se filtra por fecha del hecho: estos campos legacy carecen de fecha y referencia documental estructurada.',
     'No se extraen parentescos, culpabilidad, probabilidades o relaciones por coincidencias.',
     'Pendiente vincular evidencia explícita y revisión al informe.']};
  }catch{fail();}
 }};
}
