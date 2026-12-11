import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService,readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey,type ReportDraftView} from '@/modules/pandillas/pandillasReportDraftContract';
import {buildReportHypothesisRecord,inspectReportHypothesisRecord} from './pandillasReportHypothesisRecord';

type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;now:()=>string};
const fail=():never=>{throw Error('REPORT_HYPOTHESIS_UNAVAILABLE');};
/** Explicit formulation of the current owned draft, never factual validation.
 * No HTTP caller supplies text, author, timestamp, support or validation status. */
export function createPandillasReportHypothesisService(overrides:Partial<Dependencies>={}) {
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),now:()=>new Date().toISOString(),...overrides};
 async function access(token:unknown,p:string,v:number,write:boolean,expectedActor?:string){
  if(!reportContextId(p)||!Number.isSafeInteger(v)||v<1)fail();
  let actor=expectedActor;
  for(const action of (write?['GENERATE_REPORT','WRITE']:['GENERATE_REPORT']) as Array<'GENERATE_REPORT'|'WRITE'>){
   const grant=await deps.authorize({sessionToken:token,projectId:p,action});
   if(!grant.allowed)return fail();
   if(grant.projectId!==p||!reportContextId(grant.actor.institutionalUserId)||actor!==undefined&&actor!==grant.actor.institutionalUserId)return fail();
   actor=grant.actor.institutionalUserId;
  }
  const draft=await deps.drafts.read(token,p,actor);
  if(!draft||draft.projectId!==p||draft.version!==v) return fail();
  return {actor:actor!,draft};
 }
 function same(a:ReportDraftView,b:ReportDraftView){if(a.projectId!==b.projectId||a.version!==b.version||reportDraftFieldsKey(a.plan,a.selectedGangIds)!==reportDraftFieldsKey(b.plan,b.selectedGangIds))fail();}
 return {
  async formulate(token:unknown,p:string,v:number){try{
   const {actor,draft}=await access(token,p,v,true),candidate=buildReportHypothesisRecord(draft,actor,deps.now()),db=deps.database();
   const parent=db.doc(`projects/${p}/pandillasReportDrafts/${actor}`),ref=db.doc(`${parent.path}/hypotheses/${v}`);
   const fresh=async()=>same(draft,(await access(token,p,v,true,actor)).draft);
   await fresh();
   await db.runTransaction(async tx=>{
    const current=await tx.get(parent),old=await tx.get(ref);
    same(draft,readStoredReportDraft(current.data(),p,actor));
    await fresh();
    if(old.exists)inspectReportHypothesisRecord(old.data(),draft,actor);else tx.create(ref,candidate);
   });
   await fresh();const saved=inspectReportHypothesisRecord((await ref.get()).data(),draft,actor);await fresh();return saved;
  }catch{return fail();}},
  async read(token:unknown,p:string,v:number,expectedActor?:string){try{
   const {actor,draft}=await access(token,p,v,false,expectedActor),ref=deps.database().doc(`projects/${p}/pandillasReportDrafts/${actor}/hypotheses/${v}`),snapshot=await ref.get();
   same(draft,(await access(token,p,v,false,actor)).draft);
   if(!snapshot.exists)return null;
   const record=inspectReportHypothesisRecord(snapshot.data(),draft,actor),again=await ref.get();
   if(JSON.stringify(inspectReportHypothesisRecord(again.data(),draft,actor))!==JSON.stringify(record))fail();
   same(draft,(await access(token,p,v,false,actor)).draft);return record;
  }catch{return fail();}},
 };
}
