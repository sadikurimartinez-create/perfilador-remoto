import 'server-only';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,type ReportDraftView} from '@/modules/pandillas/pandillasReportDraftContract';
import {emptyPandillasReportPlan} from '@/modules/pandillas/pandillasReportPlan';
import {parseReportIdentity} from '@/modules/pandillas/pandillasReportIdentity';
import {createDocumentGovernanceService} from './documentGovernanceService';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;now:()=>string;uuid:()=>string;governance:ReturnType<typeof createDocumentGovernanceService>};
/** One atomic user counter, immutable registration and new draft revision.
 * Version numbers never restart: existing receipt/revision locators stay valid. */
export function createPandillasReportCreationService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,now:()=>new Date().toISOString(),uuid:randomUUID,governance:createDocumentGovernanceService(),...overrides};
 async function grant(token:unknown,projectId:string,expected?:string){
  let actor='';for(const action of ['READ','WRITE'] as const){const r=await deps.authorize({sessionToken:token,projectId,action});
   if(!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||expected&&r.actor.institutionalUserId!==expected||actor&&actor!==r.actor.institutionalUserId)throw Error('REPORT_CREATE_DENIED');actor=r.actor.institutionalUserId;}return actor;
 }
 return {async create(token:unknown,input:{projectId:string;expectedVersion:number;requestId:string;initials?:string}):Promise<ReportDraftView>{
  const {projectId,expectedVersion,requestId}=input;
  if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||expectedVersion>=Number.MAX_SAFE_INTEGER
   ||typeof requestId!=='string'||!/^[a-f0-9-]{36}$/.test(requestId))throw Error('REPORT_CREATE_INVALID');
  const actor=await grant(token,projectId),db=deps.database(),id=deps.uuid(),now=deps.now();
  const reservation=await deps.governance.prepareReservation({module:'Pan',scopeId:projectId,authorId:actor,projectId});
  return db.runTransaction(async tx=>{
   const draftRef=db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`);
   const key=createHash('sha256').update(JSON.stringify([actor,projectId,requestId])).digest('hex');
   const requestRef=db.doc(`pandillasReportCreationRequests/${key}`);
   const [project,saved,prior]=await Promise.all([tx.get(db.doc(`projects/${projectId}`)),tx.get(draftRef),tx.get(requestRef)]);
   const p=project.data();if(!p||p.deleted!==undefined&&p.deleted!==false||p.estado==='ARCHIVADO'||p.status==='ARCHIVADO')throw Error('REPORT_CREATE_DENIED');
   const previous=saved.exists?readStoredReportDraft(saved.data(),projectId,actor):null;
   if(prior.exists){const v=prior.data()!;if(v.projectId!==projectId||v.ownerUserId!==actor||v.requestId!==requestId)throw Error('REPORT_CREATE_INVALID');
    const revision=await tx.get(draftRef.collection('revisions').doc(String(v.version)));await grant(token,projectId,actor);
    return readStoredReportDraft(revision.data(),projectId,actor);}
   if((previous?.version??0)!==expectedVersion)throw Error('REPORT_CREATE_CONFLICT');
   const staged=await reservation.stage(tx).catch(error=>{if(error instanceof Error&&error.message==='DOCUMENT_INITIALS_IN_USE')throw Error('REPORT_INITIALS_IN_USE');throw error;}),reserved=staged.identity;
   const identity=parseReportIdentity({id:previous?.reportIdentity?.id??id,initials:reserved.initials,sequence:reserved.sequence,createdAt:reserved.createdAt,folio:reserved.folio});
   const revision=draftRef.collection('revisions').doc(String(expectedVersion+1));if((await tx.get(revision)).exists)throw Error('REPORT_CREATE_CONFLICT');
   const previousRef=previous?.reportIdentity?db.doc(`projects/${projectId}/pandillasReportRegistrations/${previous.reportIdentity.id}`):null;
   const previousRegistration=previousRef?(await tx.get(previousRef)).data():null;
   if(previousRef&&previousRegistration?.ownerUserId!==actor)throw Error('REPORT_CREATE_DENIED');
   await grant(token,projectId,actor);
   const record={schemaVersion:'PANDILLAS_REPORT_DRAFT_V2',projectId,ownerUserId:actor,version:expectedVersion+1,
    createdAt:now,updatedAt:now,plan:{...emptyPandillasReportPlan(),selectedSources:emptyPandillasReportPlan().selectedSources.filter(s=>s!=='scince'),areaClassifications:{}},selectedGangIds:[],reportIdentity:identity};
   staged.commit();
   if(previousRef)tx.set(previousRef,{...previousRegistration,...identity,latestVersion:record.version});
   else tx.create(db.doc(`projects/${projectId}/pandillasReportRegistrations/${identity.id}`),{...identity,projectId,ownerUserId:actor,initialVersion:record.version,latestVersion:record.version});
   tx.create(requestRef,{projectId,ownerUserId:actor,requestId,version:record.version});tx.create(revision,record);tx.set(draftRef,record);
   return readStoredReportDraft(record,projectId,actor);
  });
 }};
}
