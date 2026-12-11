import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasReportDocumentDraftService} from './pandillasReportDocumentDraftService';
import {createPandillasReportCrossSourceProposalStore,type CrossSourceProposalBinding} from './pandillasReportCrossSourceProposalStore';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {analyticalReportChapter} from '@/modules/pandillas/pandillasReportOutline';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex'),digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=():never=>{throw Error('REPORT_CROSS_SOURCE_PROPOSALS_UNAVAILABLE');};
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;sources:Pick<ReturnType<typeof createPandillasReportDocumentDraftService>,'prepare'>;store:ReturnType<typeof createPandillasReportCrossSourceProposalStore>};
/** Metadata listing does not establish that original input content is still
 * current. Opening a proposal rebuilds and checks its exact input fingerprint. */
export function createPandillasReportCrossSourceProposalReadService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),sources:createPandillasReportDocumentDraftService(),store:createPandillasReportCrossSourceProposalStore(),...overrides};
 async function context(token:unknown,projectId:string,version:number,expectedActor?:string){
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)fail();const r=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});
  if(!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||expectedActor!==undefined&&r.actor.institutionalUserId!==expectedActor)return fail();
  const actor=r.actor.institutionalUserId,draft=await deps.drafts.read(token,projectId,actor);if(!draft||draft.projectId!==projectId||draft.version!==version)return fail();
  const snapshotKey=createHash('sha256').update(reportDraftFieldsKey(draft.plan,draft.selectedGangIds)).digest('hex');return {actor,draft,snapshotKey};
 }
 function binding(record:any,id:string,p:string,v:number,actor:string,snapshot:string):CrossSourceProposalBinding{
  const b=record?.binding;if(!digest(id)||record?.schemaVersion!=='PANDILLAS_PRIVATE_CROSS_SOURCE_PROPOSAL_V1'||record.reviewStatus!=='PENDING_REVIEW'||record.publicationAllowed!==false||typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt))||!digest(record.analysisHash)||!b||(Object.keys(b).sort().join()!==(Object.hasOwn(b,'chapterId')?'actorId,chapterId,draftVersion,projectId,runId,snapshotKey,taskIndices':'actorId,draftVersion,projectId,runId,snapshotKey,taskIndices')||Object.hasOwn(b,'chapterId')&&!analyticalReportChapter(b.chapterId))||b.projectId!==p||b.actorId!==actor||b.draftVersion!==v||b.snapshotKey!==snapshot||!evidenceRunId(b.runId)||!Array.isArray(b.taskIndices)||b.taskIndices.length<2||b.taskIndices.length>5||new Set(b.taskIndices).size!==b.taskIndices.length||b.taskIndices.some((i:any)=>!Number.isSafeInteger(i)||i<0||i>99)||hash([b,record.analysisHash])!==id)return fail();return b;
 }
 return {
  async list(token:unknown,projectId:string,version:number){try{const initial=await context(token,projectId,version),query=()=>deps.database().collection(`projects/${projectId}/pandillasReportCrossSourceProposals`).where('binding.actorId','==',initial.actor).where('binding.draftVersion','==',version).limit(6).get();
   const rows=await query(),items=rows.docs.slice(0,5).map(row=>{const r=row.data(),b=binding(r,row.id,projectId,version,initial.actor,initial.snapshotKey);return {proposalId:row.id,runId:b.runId,taskIndices:b.taskIndices,...(b.chapterId===undefined?{}:{chapterId:b.chapterId}),createdAt:r.createdAt,analysisHash:r.analysisHash,status:'PENDING_REVIEW' as const,inputVerification:'NOT_PERFORMED' as const};});
   const fresh=await context(token,projectId,version,initial.actor);if(fresh.snapshotKey!==initial.snapshotKey)fail();if(hash((await query()).docs.map(d=>[d.id,d.data()]))!==hash(rows.docs.map(d=>[d.id,d.data()])))fail();
   if((await context(token,projectId,version,initial.actor)).snapshotKey!==initial.snapshotKey)fail();
   return {schemaVersion:'PANDILLAS_CROSS_SOURCE_PROPOSAL_LIST_V1' as const,projectId,draftVersion:version,items,moreAvailable:rows.docs.length>5,publicationAllowed:false as const};
  }catch{return fail();}},
  async read(token:unknown,projectId:string,version:number,id:string){try{if(!digest(id))fail();const initial=await context(token,projectId,version),ref=deps.database().doc(`projects/${projectId}/pandillasReportCrossSourceProposals/${id}`),raw=(await ref.get()).data()??fail(),b=binding(raw,id,projectId,version,initial.actor,initial.snapshotKey);
   const fresh=async()=>{const current=await context(token,projectId,version,initial.actor);if(current.snapshotKey!==initial.snapshotKey)fail();const inputs=[];
    for(const [i,index]of b.taskIndices.entries()){const p=await deps.sources.prepare(token,projectId,version,b.runId,[index],initial.actor),sources=p.context.sources;if(sources.length!==1||sources[0].runId!==b.runId||sources[0].taskIndex!==index||!['ACQUIRED','PARTIAL'].includes(sources[0].status))fail();inputs.push({handle:`INPUT_${i+1}`,runId:b.runId,taskIndex:index,source:sources[0].source,text:p.context.renderedText});}
    const scopedChapter=analyticalReportChapter(b.chapterId);if(scopedChapter&&scopedChapter.id!=='10'&&inputs.some(i=>!scopedChapter.sources.some(source=>source===i.source)))fail();
    const fingerprint=createHash('sha256').update(JSON.stringify({projectId,draftVersion:version,objective:current.draft.plan.objective,hypothesis:current.draft.plan.initialHypothesis,inputs,...(b.chapterId===undefined?{}:{chapterId:b.chapterId})})).digest('hex');if(fingerprint!==raw.analysis?.inputFingerprint)fail();
   };
   if(b.chapterId!==undefined){const chapter=analyticalReportChapter(b.chapterId)!;if(raw.analysis?.chapterId!==b.chapterId||chapter.id!=='10'&&raw.analysis.relations?.some((r:any)=>r.support?.some((s:any)=>!chapter.sources.includes(s.source))))fail();}
   const analysis=await deps.store.read(b,id,fresh);await fresh();
   return {schemaVersion:'PANDILLAS_CROSS_SOURCE_PROPOSAL_VIEW_V1' as const,projectId,draftVersion:version,proposalId:id,runId:b.runId,taskIndices:b.taskIndices,reviewStatus:'PENDING_REVIEW' as const,publicationAllowed:false as const,analysis};
  }catch{return fail();}},
 };
}
