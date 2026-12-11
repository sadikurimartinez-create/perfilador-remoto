import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasReportDocumentDraftService} from './pandillasReportDocumentDraftService';
import {analyzeReportCrossSources,type CrossSourceInput} from './pandillasReportCrossSourceAnalysis';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {DocumentEngine} from '@/utils/documentEngine';
import {createHash} from 'crypto';
import {createPandillasReportCrossSourceProposalStore} from './pandillasReportCrossSourceProposalStore';
import {analyticalReportChapter} from '@/modules/pandillas/pandillasReportOutline';
type Dependencies={authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;sources:Pick<ReturnType<typeof createPandillasReportDocumentDraftService>,'prepare'>;analyze:typeof analyzeReportCrossSources;engine:Pick<DocumentEngine,'buildDocumentPackage'>;store:ReturnType<typeof createPandillasReportCrossSourceProposalStore>};
/** Server-owned selections only. Explicit generation conserves a private,
 * pending proposal; never approves or publishes it. No automatic execution. */
export function createPandillasReportCrossSourceDraftService(overrides:Partial<Dependencies>={}){
 const deps={authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),sources:createPandillasReportDocumentDraftService(),analyze:analyzeReportCrossSources,engine:new DocumentEngine(),store:createPandillasReportCrossSourceProposalStore(),...overrides};
 return {async prepare(token:unknown,projectId:string,version:number,runId:string,indices:number[],signal?:AbortSignal,chapterId?:string){try{
  if(chapterId!==undefined&&!analyticalReportChapter(chapterId))throw Error();
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Array.isArray(indices)||indices.length<2||indices.length>5||new Set(indices).size!==indices.length||indices.some(i=>!Number.isSafeInteger(i)||i<0||i>99))throw Error();
  const selected=[...indices].sort((a,b)=>a-b);let actor:string|undefined;
  async function grant(){if(signal?.aborted)throw Error();const r=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(signal?.aborted||!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)throw Error();actor=r.actor.institutionalUserId;const write=await deps.authorize({sessionToken:token,projectId,action:'WRITE'});if(signal?.aborted||!write.allowed||write.projectId!==projectId||write.actor.institutionalUserId!==actor)throw Error();}
  await grant();const draft=await deps.drafts.read(token,projectId,actor);if(!draft||draft.projectId!==projectId||draft.version!==version)throw Error();const key=reportDraftFieldsKey(draft.plan,draft.selectedGangIds);
  async function readInputs(){await grant();const current=await deps.drafts.read(token,projectId,actor);if(!current||current.projectId!==projectId||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)throw Error();
   const inputs:CrossSourceInput[]=[];for(const [i,index]of selected.entries()){const prepared=await deps.sources.prepare(token,projectId,version,runId,[index],actor),source=prepared.context.sources;
    if(source.length!==1||source[0].runId!==runId||source[0].taskIndex!==index||!['ACQUIRED','PARTIAL'].includes(source[0].status))throw Error();
    inputs.push({handle:`INPUT_${i+1}`,runId,taskIndex:index,source:source[0].source as CrossSourceInput['source'],text:prepared.context.renderedText});}
   return inputs;
  }
  const inputs=await readInputs(),snapshot=JSON.stringify(inputs),fresh=async()=>{if(JSON.stringify(await readInputs())!==snapshot)throw Error();await grant();};
  const scope=chapterId===undefined?{}:{chapterId};
  const analysis=await deps.analyze({projectId,draftVersion:version,objective:draft.plan.objective,hypothesis:draft.plan.initialHypothesis,inputs,...scope},fresh);
  await fresh();const documentPackage=deps.engine.buildDocumentPackage({projectId,projectName:'Informe Georreferenciado · cruce propuesto para revisión',briefing:'PROPUESTAS DE IA; NO HECHOS CORROBORADOS',certification:null,editorialPayload:{contextoTerritorial:'Sin atribución espacial de las propuestas.',hipotesisPrincipal:draft.plan.initialHypothesis,fichaTecnica:`Objetivo: ${draft.plan.objective}`,anexos:analysis.renderedText,maps:[],photoEvidence:[],graphs:[]}});await fresh();
  const proposalReceipt=await deps.store.put({projectId,actorId:actor!,draftVersion:version,runId,taskIndices:selected,snapshotKey:createHash('sha256').update(key).digest('hex'),...scope},analysis,fresh);await fresh();
  return {schemaVersion:'PANDILLAS_CROSS_SOURCE_DRAFT_V1' as const,projectId,draftVersion:version,runId,taskIndices:selected,certified:false,published:false,publicationAllowed:false,analysis,documentPackage,proposalReceipt};
 }catch{throw Error('REPORT_CROSS_SOURCE_DRAFT_UNAVAILABLE');}}};
}
