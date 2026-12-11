import 'server-only';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {reportPlanIssues} from '@/modules/pandillas/pandillasReportPlan';
import {buildReportSourceRequests} from '@/modules/pandillas/pandillasReportSourceRequests';
import {assertPendingNominalAssociations,assertDocumentedInfluenceZones} from '@/types/pandillasInfluenceZones';
import {parseBaseMapLink} from '@/modules/pandillas/pandillasBaseMapLink';
import {parseReportPreparationView,type ReportPreparationBlocker,type ReportPreparationView} from '@/modules/pandillas/pandillasReportPreparationContract';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;now:()=>string;id:()=>string};
type Code='REPORT_PREPARATION_INVALID'|'REPORT_PREPARATION_UNAUTHENTICATED'|'REPORT_PREPARATION_DENIED'|'REPORT_PREPARATION_CONFLICT'|'REPORT_PREPARATION_UNAVAILABLE'|'REPORT_PREPARATION_NOT_FOUND';
export class ReportPreparationError extends Error {constructor(readonly code:Code){super(code);}}
/** Read-only preparation of a server-owned draft. No executor, provider requests,
 * geometry admission, persisted run or report certification is created here. */
export function createPandillasReportPreparationService(overrides:Partial<Dependencies>={}){
  const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,now:()=>new Date().toISOString(),id:randomUUID,...overrides};
  const active=(data:any)=>{if(!data||data.deleted!==undefined&&data.deleted!==false||data.estado==='ARCHIVADO'||data.status==='ARCHIVADO')throw new ReportPreparationError('REPORT_PREPARATION_DENIED');};
  async function access(token:unknown,projectId:string,action:'READ'|'WRITE',expectedActor?:string){
    const r=await deps.authorize({sessionToken:token,projectId,action});
    if(!r.allowed)throw new ReportPreparationError(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(r.code)?'REPORT_PREPARATION_UNAUTHENTICATED':r.code==='PROJECT_ACCESS_UNAVAILABLE'?'REPORT_PREPARATION_UNAVAILABLE':'REPORT_PREPARATION_DENIED');
    if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||expectedActor!==undefined&&r.actor.institutionalUserId!==expectedActor)throw new ReportPreparationError('REPORT_PREPARATION_DENIED');
    return r.actor.institutionalUserId;
  }
  return {async prepare(token:unknown,projectId:string,expectedVersion:number):Promise<ReportPreparationView>{
    if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw new ReportPreparationError('REPORT_PREPARATION_INVALID');
    const actor=await access(token,projectId,'READ');await access(token,projectId,'WRITE',actor);
    const db=deps.database(),inspectionId=deps.id();
    return db.runTransaction(async transaction=>{
      active((await transaction.get(db.doc(`projects/${projectId}`))).data());
      const saved=await transaction.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`));
      if(!saved.exists)throw new ReportPreparationError('REPORT_PREPARATION_NOT_FOUND');
      let draft:ReturnType<typeof readStoredReportDraft>;
      try{draft=readStoredReportDraft(saved.data(),projectId,actor);}catch{throw new ReportPreparationError('REPORT_PREPARATION_UNAVAILABLE');}
      if(draft.version!==expectedVersion)throw new ReportPreparationError('REPORT_PREPARATION_CONFLICT');
      const blockers:ReportPreparationBlocker[]=[];
      const add=(code:ReportPreparationBlocker['code'],gangId:string|null=null,source:ReportPreparationBlocker['source']=null)=>{
        if(!blockers.some(b=>b.code===code&&b.gangId===gangId&&b.source===source))blockers.push({code,gangId,source});
      };
      const complete=reportPlanIssues(draft.plan).length===0;
      const requests=complete?buildReportSourceRequests(draft.plan):[];
      if(!complete)add('PLAN_INCOMPLETE');if(!draft.selectedGangIds.length)add('GANG_SELECTION_REQUIRED');
      const snapshots=await Promise.all(draft.selectedGangIds.map(id=>transaction.get(db.doc(`pandillas/${id}`))));
      const custodians=new Set<string>();
      for(const [index,snapshot] of snapshots.entries()){
        const gangId=draft.selectedGangIds[index],gang=snapshot.data();active(gang);
        if(!snapshot.exists||gang!.id!==undefined&&gang!.id!==gangId)throw new ReportPreparationError('REPORT_PREPARATION_DENIED');
        try{const c=resolveLegacyPandillasCustody({id:gangId,projectId:gang!.projectId});
          if(!reportContextId(c.custodyProjectId))throw Error();custodians.add(c.custodyProjectId);
        }catch{throw new ReportPreparationError('REPORT_PREPARATION_DENIED');}
      }
      const projects=await Promise.all([...custodians].map(id=>transaction.get(db.doc(`projects/${id}`))));
      for(const project of projects)active(project.data());
      await Promise.all([...custodians].map(custody=>access(token,custody,'READ',actor)));
      // Resolve custody first; consume territorial metadata only after every
      // source READ has been established for this same institutional actor.
      for(const [index,snapshot] of snapshots.entries()){
        const gangId=draft.selectedGangIds[index],gang=snapshot.data()!;
        let referenced=false;
        try{
          const custody=resolveLegacyPandillasCustody({id:gangId,projectId:gang.projectId}).custodyProjectId;
          const storedLink=(await transaction.get(db.doc(`projects/${custody}/pandillasBaseMapLinks/${gangId}`))).data();
          const visualReference=storedLink?parseBaseMapLink(storedLink,gangId,custody,gang.coloniasAsociadas):null;
          // A confirmed visual correspondence is a real reference, but supplies
          // neither an operational association nor an approved circle.
          if(visualReference){referenced=true;add('TERRITORY_VISUAL_ONLY',gangId);}
          const nominal=gang!.asociacionesTerritorialesNominalesPendientes,documented=gang!.zonasInfluenciaDocumentadas;
          if(nominal?.items?.length>500||documented?.items?.length>500)throw Error();
          assertPendingNominalAssociations(nominal,gangId);assertDocumentedInfluenceZones(documented,gangId);
          const activeNominal=nominal?.items.filter((r:any)=>r.lifecycleStatus==='ACTIVE')??[];
          if(activeNominal.length){referenced=true;add('TERRITORY_REFERENCE_PENDING',gangId);}
          const activeZones=documented?.items.filter((r:any)=>['PENDING','VALIDATED'].includes(r.reviewStatus))??[];
          if(activeZones.length){referenced=true;if(activeZones.some((r:any)=>r.reviewStatus==='PENDING'))add('TERRITORY_REFERENCE_PENDING',gangId);}
          if(!referenced)add('TERRITORY_REFERENCE_REQUIRED',gangId);
          else{
            const references=[...activeNominal,...activeZones,...(visualReference?[visualReference]:[])];
            if(references.some(r=>r.datasetVersionId===undefined))add('TERRITORY_VERSION_BINDING_REQUIRED',gangId);
            if(references.some(r=>r.datasetVersionId!==undefined&&r.datasetVersionId!=='dcah-2025-01-f97573fe50a0-eb0a67b6ece0'))add('TERRITORY_VERSION_CONFLICT',gangId);
            add('TERRITORY_GEOMETRY_REVIEW_REQUIRED',gangId);
          }
        }catch{add('TERRITORY_REFERENCE_INVALID',gangId);}
        // Current DCAH reader has no admitted release and getEligibleGeometry
        // returns no geometry. Names, legacy circles and client VALIDATED flags
        // cannot replace that boundary. Do not make an unneeded catalog query.
        add('TERRITORY_SOURCE_NOT_ADMITTED',gangId);
      }
      if(draft.plan.selectedSources.includes('scince')){
        const permission=await deps.authorize({sessionToken:token,projectId,action:'ANALYZE_SCINCE'});
        if(permission.allowed){if(permission.actor.institutionalUserId!==actor||permission.projectId!==projectId)throw new ReportPreparationError('REPORT_PREPARATION_DENIED');}
        else if(permission.code==='PROJECT_ACCESS_UNAVAILABLE')throw new ReportPreparationError('REPORT_PREPARATION_UNAVAILABLE');
        else if(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(permission.code))throw new ReportPreparationError('REPORT_PREPARATION_UNAUTHENTICATED');
        else add('SCINCE_ACTION_REQUIRED',null,'scince');
      }
      for(const source of draft.plan.selectedSources){
        if(source==='x'||source==='telegram')add('SOURCE_PENDING',null,source);
        if(source==='graffiti')add('INPUT_BINDING_REQUIRED',null,source);
        if(source==='documents')add('DOCUMENT_SELECTION_VERIFICATION_REQUIRED',null,source);
        if(source==='dossier')add('DOSSIER_DOCUMENTARY_EVIDENCE_REQUIRED',null,source);
        if(source==='incidence')add('INCIDENCE_DATASET_CHECK_REQUIRED',null,source);
        if(source!=='x'&&source!=='telegram'&&requests.some(r=>r.source===source&&r.binding==='SOURCE_ADAPTER_BINDING_PENDING'))
          add('SOURCE_ADAPTER_BINDING_REQUIRED',null,source);
      }
      add('EXECUTION_NOT_ACTIVATED');
      await access(token,projectId,'READ',actor);await access(token,projectId,'WRITE',actor);
      await Promise.all([...custodians].map(custody=>access(token,custody,'READ',actor)));
      const result:ReportPreparationView={schemaVersion:'PANDILLAS_REPORT_PREPARATION_V1',inspectionId,checkedAt:deps.now(),projectId,
        draftVersion:draft.version,status:'BLOCKED',canExecute:false,providerCalls:0,selectedGangIds:draft.selectedGangIds,
        sourceRequests:draft.plan.selectedSources.map(source=>{const request=requests.find(r=>r.source===source);
          return {source,criteriaFingerprint:request?createHash('sha256').update(JSON.stringify(request)).digest('hex'):null};}),blockers};
      return parseReportPreparationView(result,projectId,expectedVersion);
    });
  }};
}
