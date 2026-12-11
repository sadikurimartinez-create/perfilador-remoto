import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {getInstitutionalAccessPool} from '@/lib/db';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasDcahCandidateReader} from './pandillasDcahCandidateReader';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {parseTerritoryReview} from '@/modules/pandillas/pandillasReportTerritoryReviewClient';
import {assertPendingNominalAssociations,assertDocumentedInfluenceZones} from '@/types/pandillasInfluenceZones';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
type Code='REPORT_TERRITORY_INVALID'|'REPORT_TERRITORY_UNAUTHENTICATED'|'REPORT_TERRITORY_DENIED'|'REPORT_TERRITORY_CONFLICT'|'REPORT_TERRITORY_UNAVAILABLE'|'REPORT_TERRITORY_LIMIT';
export class ReportTerritoryReviewError extends Error{constructor(readonly code:Code){super(code);}}
export function createPandillasReportTerritoryReviewService(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;
 reader:ReturnType<typeof createPandillasDcahCandidateReader>;
}>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,
  reader:createPandillasDcahCandidateReader({query:async(_sql,values)=>getInstitutionalAccessPool().query('SELECT * FROM public.ceipol_dcah_candidate_read($1,$2)',values)}),...overrides};
 const fail=(code:Code='REPORT_TERRITORY_UNAVAILABLE'):never=>{throw new ReportTerritoryReviewError(code);};
 const active=(v:any)=>{if(!v||v.deleted!==undefined&&v.deleted!==false||v.estado==='ARCHIVADO'||v.status==='ARCHIVADO')return fail('REPORT_TERRITORY_DENIED');};
 async function access(token:unknown,projectId:string,action:'READ'|'WRITE',actor?:string){
  const r=await deps.authorize({sessionToken:token,projectId,action});
  if(!r.allowed)return fail(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(r.code)?'REPORT_TERRITORY_UNAUTHENTICATED':r.code==='PROJECT_ACCESS_UNAVAILABLE'?'REPORT_TERRITORY_UNAVAILABLE':'REPORT_TERRITORY_DENIED');
  if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)return fail('REPORT_TERRITORY_DENIED');return r.actor.institutionalUserId;
 }
 return {async review(token:unknown,projectId:string,version:number){
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)return fail('REPORT_TERRITORY_INVALID');
  try{
   const actor=await access(token,projectId,'READ');
   async function resolve(){
    await access(token,projectId,'READ',actor);await access(token,projectId,'WRITE',actor);const db=deps.database();
    return db.runTransaction(async tx=>{
     active((await tx.get(db.doc(`projects/${projectId}`))).data());
     const stored=(await tx.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`))).data();
     if(!stored)return fail('REPORT_TERRITORY_CONFLICT');const draft=readStoredReportDraft(stored,projectId,actor);
     if(draft.version!==version||!draft.selectedGangIds.length)return fail('REPORT_TERRITORY_CONFLICT');
     const rows=await Promise.all(draft.selectedGangIds.map(id=>tx.get(db.doc(`pandillas/${id}`)))),custodians=new Set<string>();
     const masters=rows.map((row,i)=>{const master=row.data()??fail('REPORT_TERRITORY_DENIED'),id=draft.selectedGangIds[i];active(master);
      if(master.id!==undefined&&master.id!==id)return fail('REPORT_TERRITORY_DENIED');
      const custody=resolveLegacyPandillasCustody({id,projectId:master.projectId}).custodyProjectId;
      if(!reportContextId(custody))return fail('REPORT_TERRITORY_DENIED');custodians.add(custody);
      return {id,custody,name:typeof master.nombre==='string'?master.nombre.slice(0,160):id,
       ...(Object.hasOwn(master,'asociacionesTerritorialesNominalesPendientes')?{asociacionesTerritorialesNominalesPendientes:master.asociacionesTerritorialesNominalesPendientes}:{}),
       ...(Object.hasOwn(master,'zonasInfluenciaDocumentadas')?{zonasInfluenciaDocumentadas:master.zonasInfluenciaDocumentadas}:{} )};});
     for(const custody of custodians){active((await tx.get(db.doc(`projects/${custody}`))).data());await access(token,custody,'READ',actor);}
     const total=masters.reduce((n,m)=>n+(m.asociacionesTerritorialesNominalesPendientes?.items?.length??0)+(m.zonasInfluenciaDocumentadas?.items?.length??0),0);
     if(!Number.isSafeInteger(total)||total>20)return fail('REPORT_TERRITORY_LIMIT');
     await access(token,projectId,'WRITE',actor);
     return {masters,fingerprint:hash([reportDraftFieldsKey(draft.plan,draft.selectedGangIds),masters])};
    });
   }
   const context=await resolve(),gangs=[];
   const fresh=async()=>{if((await resolve()).fingerprint!==context.fingerprint)return fail('REPORT_TERRITORY_CONFLICT');};
   for(const master of context.masters){await fresh();
    const result=await deps.reader.resolveMasterReferences(master.id,master,'BASE_CARTOGRAPHY');
    await fresh();
    if(result.status==='INVALID_MASTER_REFERENCES'){gangs.push({gangId:master.id,gangName:master.name,...result});continue;}
    assertPendingNominalAssociations(master.asociacionesTerritorialesNominalesPendientes,master.id);
    assertDocumentedInfluenceZones(master.zonasInfluenciaDocumentadas,master.id);
    const stored=[...(master.asociacionesTerritorialesNominalesPendientes?.items??[]).filter((r:any)=>r.lifecycleStatus==='ACTIVE').map((r:any)=>({kind:'NOMINAL_MIGRATION_PROPOSAL',id:r.associationId,r,snapshotName:r.settlementName})),
     ...(master.zonasInfluenciaDocumentadas?.items??[]).filter((r:any)=>['PENDING','VALIDATED'].includes(r.reviewStatus)).map((r:any)=>({kind:'DOCUMENTED_REFERENCE_REVIEW',id:r.zoneReferenceId,r,snapshotName:null}))];
    if(stored.length!==result.items.length||new Set(result.items.map(item=>JSON.stringify([item.kind,item.referenceId]))).size!==result.items.length)return fail();
    const items=result.items.map(item=>{const matches=stored.filter(s=>s.kind===item.kind&&s.id===item.referenceId);if(matches.length!==1)return fail();const {r,snapshotName}=matches[0];
     return {...item,storedDatasetVersionBound:r.datasetVersionId!==undefined,storedReference:{cvegeo:r.cvegeo,municipalityCode:r.municipalityCode,snapshotName,datasetVersionId:r.datasetVersionId??null,categoryCode:r.categoryCode,reviewStatus:r.reviewStatus}};
    });
    gangs.push({gangId:master.id,gangName:master.name,...result,items});
   }
   await fresh();const result={schemaVersion:'PANDILLAS_TERRITORY_REVIEW_V1' as const,projectId,draftVersion:version,
    status:'TECHNICAL_REVIEW_ONLY' as const,productionEligible:false as const,canExecute:false as const,masterWrites:0 as const,gangs};
   if(Buffer.byteLength(JSON.stringify(result))>4*1024*1024)return fail('REPORT_TERRITORY_LIMIT');return parseTerritoryReview(result,projectId,version);
  }catch(error){if(error instanceof ReportTerritoryReviewError)throw error;return fail();}
 }};
}
