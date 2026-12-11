import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {parsePandillasReportPlan} from '@/modules/pandillas/pandillasReportPlan';
import {reportContextId,parseReportGangIds,type ReportDraftView} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import type {Firestore,Transaction} from 'firebase-admin/firestore';
import {parseReportIdentity} from '@/modules/pandillas/pandillasReportIdentity';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;now:()=>string};
export class ReportDraftError extends Error {
  constructor(readonly code:'REPORT_DRAFT_INVALID'|'REPORT_DRAFT_UNAUTHENTICATED'|'REPORT_DRAFT_DENIED'|'REPORT_DRAFT_CONFLICT'|'REPORT_DRAFT_UNAVAILABLE'){super(code);}
}
/** Server-only validation shared by draft reads and preparation. */
export function readStoredReportDraft(record:any,projectId:string,actor:string):ReportDraftView {
  if(!record||!['PANDILLAS_REPORT_DRAFT_V1','PANDILLAS_REPORT_DRAFT_V2'].includes(record.schemaVersion)||record.projectId!==projectId
    ||record.ownerUserId!==actor||!Number.isSafeInteger(record.version)||record.version<1
    ||typeof record.updatedAt!=='string'||!Number.isFinite(Date.parse(record.updatedAt))
    ||typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt)))throw new ReportDraftError('REPORT_DRAFT_UNAVAILABLE');
  let plan,selectedGangIds;try{plan=parsePandillasReportPlan(record.plan,{allowIncomplete:true});
    if(record.schemaVersion==='PANDILLAS_REPORT_DRAFT_V1'&&Object.hasOwn(record,'selectedGangIds'))throw Error();
    selectedGangIds=parseReportGangIds(record.schemaVersion==='PANDILLAS_REPORT_DRAFT_V1'?[]:record.selectedGangIds);
  }catch{throw new ReportDraftError('REPORT_DRAFT_UNAVAILABLE');}
  return {projectId,version:record.version,updatedAt:record.updatedAt,plan,selectedGangIds,
    ...(record.reportIdentity?{reportIdentity:parseReportIdentity(record.reportIdentity)}:{})};
}
export function createPandillasReportDraftService(overrides:Partial<Dependencies>={}) {
  const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,now:()=>new Date().toISOString(),...overrides};
  async function access(sessionToken:unknown,projectId:string,write=false,expectedActor?:string) {
    const read=await deps.authorize({sessionToken,projectId,action:'READ'});
    if(!read.allowed)throw new ReportDraftError(read.code==='PROJECT_ACCESS_UNAUTHENTICATED'||read.code==='PROJECT_ACCESS_IDENTITY_NOT_FOUND'?'REPORT_DRAFT_UNAUTHENTICATED':read.code==='PROJECT_ACCESS_UNAVAILABLE'?'REPORT_DRAFT_UNAVAILABLE':'REPORT_DRAFT_DENIED');
    const actor=read.actor.institutionalUserId;
    if(!reportContextId(actor)||expectedActor!==undefined&&actor!==expectedActor)throw new ReportDraftError('REPORT_DRAFT_DENIED');
    if(write) {
      const grant=await deps.authorize({sessionToken,projectId,action:'WRITE'});
      if(!grant.allowed||grant.actor.institutionalUserId!==actor)throw new ReportDraftError('REPORT_DRAFT_DENIED');
    }
    return actor;
  }
  function activeProject(data:any) {
    if(!data||data.deleted!==undefined&&data.deleted!==false||data.estado==='ARCHIVADO'||data.status==='ARCHIVADO')throw new ReportDraftError('REPORT_DRAFT_DENIED');
  }
  /** MASTER documents are read only to resolve their existing custody. No client
   * custody, names, membership or private dossier payload is accepted or returned.
   * Transaction reads track changes of custody/lifecycle before commit. */
  async function sourceCustodies(transaction:Transaction,db:Firestore,ids:string[]) {
    const custodians=new Set<string>();
    const snapshots=await Promise.all(ids.map(id=>transaction.get(db.doc(`pandillas/${id}`))));
    for(const [index,snapshot] of snapshots.entries()) {
      const id=ids[index],gang=snapshot.data();
      if(!snapshot.exists||!gang||gang.deleted!==undefined&&gang.deleted!==false
        ||gang.estado==='ARCHIVADO'||gang.status==='ARCHIVADO'
        ||gang.id!==undefined&&gang.id!==id)throw new ReportDraftError('REPORT_DRAFT_DENIED');
      try{const custody=resolveLegacyPandillasCustody({id,projectId:gang.projectId});
        if(!reportContextId(custody.custodyProjectId))throw Error();custodians.add(custody.custodyProjectId);
      }catch{throw new ReportDraftError('REPORT_DRAFT_DENIED');}
    }
    const projects=await Promise.all([...custodians].map(custody=>transaction.get(db.doc(`projects/${custody}`))));
    for(const project of projects)activeProject(project.data());
    return custodians;
  }
  return {
    async read(sessionToken:unknown,projectId:string,expectedActor?:string):Promise<ReportDraftView|null> {
      if(!reportContextId(projectId))throw new ReportDraftError('REPORT_DRAFT_INVALID');
      const actor=await access(sessionToken,projectId,false,expectedActor),db=deps.database();
      return db.runTransaction(async transaction=>{
        const project=await transaction.get(db.doc(`projects/${projectId}`));activeProject(project.data());
        const saved=await transaction.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`));
        const draft=saved.exists?readStoredReportDraft(saved.data(),projectId,actor):null;
        const custodians=await sourceCustodies(transaction,db,draft?.selectedGangIds??[]);
        for(const custody of custodians)await access(sessionToken,custody,false,actor);
        await access(sessionToken,projectId,false,actor);
        for(const custody of custodians)await access(sessionToken,custody,false,actor);
        return draft;
      });
    },
    async save(sessionToken:unknown,projectId:string,expectedVersion:number,value:unknown,selection?:unknown):Promise<ReportDraftView> {
      if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||expectedVersion>=Number.MAX_SAFE_INTEGER)throw new ReportDraftError('REPORT_DRAFT_INVALID');
      let plan,selectedGangIds;try{plan=parsePandillasReportPlan(value,{allowIncomplete:true});selectedGangIds=parseReportGangIds(selection===undefined?[]:selection);}catch{throw new ReportDraftError('REPORT_DRAFT_INVALID');}
      if(plan.areaClassifications&&Object.keys(plan.areaClassifications).some(id=>!selectedGangIds.includes(id)))throw new ReportDraftError('REPORT_DRAFT_INVALID');
      const actor=await access(sessionToken,projectId,true),db=deps.database();
      return db.runTransaction(async transaction=>{
        const project=await transaction.get(db.doc(`projects/${projectId}`));activeProject(project.data());
        const ref=db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`),saved=await transaction.get(ref);
        const previous=saved.exists?readStoredReportDraft(saved.data(),projectId,actor):null;
        if((previous?.version??0)!==expectedVersion)throw new ReportDraftError('REPORT_DRAFT_CONFLICT');
        if(selection===undefined&&previous?.selectedGangIds.length)throw new ReportDraftError('REPORT_DRAFT_INVALID');
        const revision=ref.collection('revisions').doc(String(expectedVersion+1));
        if((await transaction.get(revision)).exists)throw new ReportDraftError('REPORT_DRAFT_CONFLICT');
        const registration=previous?.reportIdentity?db.doc(`projects/${projectId}/pandillasReportRegistrations/${previous.reportIdentity.id}`):null;
        const registered=registration?(await transaction.get(registration)).data():null;
        if(registration&&(!registered||registered.ownerUserId!==actor||registered.id!==previous!.reportIdentity!.id))throw new ReportDraftError('REPORT_DRAFT_DENIED');
        const custodians=await sourceCustodies(transaction,db,selectedGangIds);
        for(const custody of custodians)await access(sessionToken,custody,false,actor);
        await access(sessionToken,projectId,true,actor);
        for(const custody of custodians)await access(sessionToken,custody,false,actor);
        const now=deps.now();if(!Number.isFinite(Date.parse(now)))throw new ReportDraftError('REPORT_DRAFT_UNAVAILABLE');
        const record={schemaVersion:'PANDILLAS_REPORT_DRAFT_V2',projectId,ownerUserId:actor,version:expectedVersion+1,
          createdAt:saved.exists?saved.data()!.createdAt:now,updatedAt:now,plan,selectedGangIds,
          ...(previous?.reportIdentity?{reportIdentity:previous.reportIdentity}:{})};
        transaction.create(revision,record);transaction.set(ref,record);
        if(registration)transaction.set(registration,{...registered,latestVersion:record.version,updatedAt:now});
        return {projectId,version:record.version,updatedAt:now,plan,selectedGangIds,
          ...(previous?.reportIdentity?{reportIdentity:previous.reportIdentity}:{})};
      });
    },
    async open(sessionToken:unknown,projectId:string,reportId:string,expectedVersion:number):Promise<ReportDraftView>{
      if(!reportContextId(projectId)||!/^[a-f0-9-]{36}$/.test(reportId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw new ReportDraftError('REPORT_DRAFT_INVALID');
      const actor=await access(sessionToken,projectId,true),db=deps.database();
      const registrationRef=db.doc(`projects/${projectId}/pandillasReportRegistrations/${reportId}`);
      const registered=(await registrationRef.get()).data();
      if(!registered||registered.ownerUserId!==actor||registered.projectId!==projectId||registered.id!==reportId)throw new ReportDraftError('REPORT_DRAFT_DENIED');
      const ref=db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`);
      // Compatibility for reports saved before the head pointer was introduced.
      const candidates=registered.latestVersion===undefined?await ref.collection('revisions').where('reportIdentity.id','==',reportId).limit(201).get():null;
      if(candidates&&candidates.docs.length>200)throw new ReportDraftError('REPORT_DRAFT_UNAVAILABLE');
      const fallback=candidates?.docs.reduce((max,doc)=>Math.max(max,Number(doc.data().version)||0),0);
      return db.runTransaction(async tx=>{
        activeProject((await tx.get(db.doc(`projects/${projectId}`))).data());
        const currentSnap=await tx.get(ref),current=currentSnap.exists?readStoredReportDraft(currentSnap.data(),projectId,actor):null;
        if((current?.version??0)!==expectedVersion)throw new ReportDraftError('REPORT_DRAFT_CONFLICT');
        const registration=(await tx.get(registrationRef)).data();
        if(!registration||registration.ownerUserId!==actor||registration.id!==reportId)throw new ReportDraftError('REPORT_DRAFT_DENIED');
        const head=current?.reportIdentity?.id===reportId?current.version:registration.latestVersion??fallback;
        if(!Number.isSafeInteger(head)||head<1)throw new ReportDraftError('REPORT_DRAFT_UNAVAILABLE');
        const original=readStoredReportDraft((await tx.get(ref.collection('revisions').doc(String(head)))).data(),projectId,actor);
        if(original.reportIdentity?.id!==reportId)throw new ReportDraftError('REPORT_DRAFT_DENIED');
        const custodians=await sourceCustodies(tx,db,original.selectedGangIds);
        for(const custody of custodians)await access(sessionToken,custody,false,actor);
        await access(sessionToken,projectId,true,actor);
        if(current?.reportIdentity?.id===reportId)return current;
        if(expectedVersion>=Number.MAX_SAFE_INTEGER)throw new ReportDraftError('REPORT_DRAFT_INVALID');
        const revision=ref.collection('revisions').doc(String(expectedVersion+1));if((await tx.get(revision)).exists)throw new ReportDraftError('REPORT_DRAFT_CONFLICT');
        const previousRegistration=current?.reportIdentity?db.doc(`projects/${projectId}/pandillasReportRegistrations/${current.reportIdentity.id}`):null;
        const previous=previousRegistration?(await tx.get(previousRegistration)).data():null;
        if(previousRegistration&&previous?.ownerUserId!==actor)throw new ReportDraftError('REPORT_DRAFT_DENIED');
        const now=deps.now(),record={schemaVersion:'PANDILLAS_REPORT_DRAFT_V2',projectId,ownerUserId:actor,version:expectedVersion+1,
          createdAt:original.reportIdentity!.createdAt,updatedAt:now,plan:original.plan,selectedGangIds:original.selectedGangIds,reportIdentity:original.reportIdentity};
        if(previousRegistration)tx.set(previousRegistration,{...previous,latestVersion:current!.version});
        tx.set(registrationRef,{...registration,latestVersion:record.version,updatedAt:now});tx.create(revision,record);tx.set(ref,record);
        return readStoredReportDraft(record,projectId,actor);
      });
    },
  };
}
