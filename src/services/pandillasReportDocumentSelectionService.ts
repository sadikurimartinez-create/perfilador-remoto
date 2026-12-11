import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService,readStoredReportDraft} from './pandillasReportDraftService';
import {createPandillasReportDocumentReadService} from './pandillasReportDocumentReadService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {parseReportSelectedDocuments,parseReportDocumentSelection,type ReportSelectedDocument} from '@/modules/pandillas/pandillasReportDocumentSelectionContract';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;reader:ReturnType<typeof createPandillasReportDocumentReadService>};
const fail=():never=>{throw Error('REPORT_FILE_SELECTION_UNAVAILABLE');};
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
/** Per-actor selection, CAS independent of plan revision. A plan change invalidates
 * the selection; references are never copied to the new plan automatically. */
export function createPandillasReportDocumentSelectionService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),reader:createPandillasReportDocumentReadService(),...overrides};
 async function run(token:unknown,projectId:string,version:number,save?:{expectedRevision:number;documents:ReportSelectedDocument[]},expectedActor?:string){try{
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)fail();
  const requested=save?parseReportSelectedDocuments(save.documents):undefined;if(save&&(!Number.isSafeInteger(save.expectedRevision)||save.expectedRevision<0||save.expectedRevision>=Number.MAX_SAFE_INTEGER))fail();
  let actor:string|undefined=expectedActor;
  async function grant(){for(const action of ['READ','WRITE'] as const){const r=await deps.authorize({sessionToken:token,projectId,action});if(!r.allowed)throw Error();if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&r.actor.institutionalUserId!==actor)fail();actor=r.actor.institutionalUserId;}}
  await grant();const draft=await deps.drafts.read(token,projectId);if(!draft||draft.projectId!==projectId||draft.version!==version||!draft.plan.selectedSources.includes('documents'))fail();
  const fields=reportDraftFieldsKey(draft!.plan,draft!.selectedGangIds),draftKey=hash(fields),db=deps.database(),ref=db.doc(`projects/${projectId}/pandillasReportDocumentSelections/${actor}`);
  function stored(data:any){if(!data)return null;if(data.schemaVersion!=='PANDILLAS_DOCUMENT_SELECTION_V1'||data.projectId!==projectId||data.ownerUserId!==actor||!Number.isSafeInteger(data.draftVersion)||data.draftVersion<1||!Number.isSafeInteger(data.revision)||data.revision<1||typeof data.draftKey!=='string'||!/^[a-f0-9]{64}$/.test(data.draftKey))fail();return {...data,documents:parseReportSelectedDocuments(data.documents)};}
  const prior=stored((await ref.get()).data()),matches=prior?.draftVersion===version&&prior?.draftKey===draftKey;
  const documents=requested??(matches?prior!.documents:[]),verified=[];let total=0;
  for(const d of documents){const file=await deps.reader.read(token,projectId,version,d.documentId,d.revision,actor);if(file.projectId!==projectId||file.draftVersion!==version||file.documentId!==d.documentId||file.revision!==d.revision||file.sourceSha256!==d.sha256)fail();total+=file.bytes.length;if(total>20*1024*1024)fail();verified.push(file);}
  for(const file of verified)await file.revalidate();await grant();
  const revision=await db.runTransaction(async tx=>{
   const current=stored((await tx.get(ref)).data()),record=(await tx.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`))).data();
   const currentDraft=readStoredReportDraft(record,projectId,actor!);if(currentDraft.version!==version||reportDraftFieldsKey(currentDraft.plan,currentDraft.selectedGangIds)!==fields||JSON.stringify(current)!==JSON.stringify(prior))fail();
   for(const d of documents){const data=(await tx.get(db.doc(`projects/${projectId}/documents/${d.documentId}`))).data();if(!data||data.deleted!==undefined&&data.deleted!==false||data.reportSource?.revision!==d.revision||data.reportSource?.sha256!==d.sha256)fail();}
   await grant();if(!save)return prior?.revision??0;
   if((current?.revision??0)!==save.expectedRevision)fail();const next=save.expectedRevision+1;
   tx.set(ref,{schemaVersion:'PANDILLAS_DOCUMENT_SELECTION_V1',projectId,ownerUserId:actor,draftVersion:version,draftKey,revision:next,documents});return next;
  });
  for(const file of verified)await file.revalidate();
  const final=await deps.drafts.read(token,projectId);if(!final||final.version!==version||reportDraftFieldsKey(final.plan,final.selectedGangIds)!==fields)fail();await grant();
  const latest=stored((await ref.get()).data());if((latest?.revision??0)!==revision||save&&JSON.stringify(latest!.documents)!==JSON.stringify(documents)||!save&&JSON.stringify(latest)!==JSON.stringify(prior))fail();
  return parseReportDocumentSelection({schemaVersion:'PANDILLAS_DOCUMENT_SELECTION_VIEW_V1',projectId,draftVersion:version,selectionRevision:revision,matchesDraft:save?true:matches,documents,analysisPerformed:false},projectId,version);
 }catch{throw Error('REPORT_FILE_SELECTION_UNAVAILABLE');}}
 return {read:(token:unknown,projectId:string,version:number)=>run(token,projectId,version),save:(token:unknown,projectId:string,version:number,expectedRevision:number,documents:ReportSelectedDocument[])=>run(token,projectId,version,{expectedRevision,documents}),
  /** Private bound checkpoint, not part of the HTTP view. No repeated downloads. */
  async bind(token:unknown,projectId:string,version:number,actorId:string,expectedFieldsKey:string){try{
   if(!reportContextId(actorId))fail();const selection=await run(token,projectId,version,undefined,actorId);
   const db=deps.database(),ref=db.doc(`projects/${projectId}/pandillasReportDocumentSelections/${actorId}`),draftKey=hash(expectedFieldsKey);
   async function revalidate(){try{
    for(const action of ['READ','WRITE'] as const){const r=await deps.authorize({sessionToken:token,projectId,action});if(!r.allowed||r.projectId!==projectId||r.actor.institutionalUserId!==actorId)fail();}
    const current=await deps.drafts.read(token,projectId);if(!current||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==expectedFieldsKey)fail();
    const stored=(await ref.get()).data();
    if(selection.matchesDraft){if(!stored||stored.schemaVersion!=='PANDILLAS_DOCUMENT_SELECTION_V1'||stored.ownerUserId!==actorId||stored.projectId!==projectId||stored.draftVersion!==version||stored.draftKey!==draftKey||stored.revision!==selection.selectionRevision||JSON.stringify(parseReportSelectedDocuments(stored.documents))!==JSON.stringify(selection.documents))fail();}
    else if((stored?.revision??0)!==selection.selectionRevision)fail();
    const grant=await deps.authorize({sessionToken:token,projectId,action:'WRITE'});if(!grant.allowed||grant.projectId!==projectId||grant.actor.institutionalUserId!==actorId)fail();
   }catch{throw Error('REPORT_FILE_SELECTION_UNAVAILABLE');}}
   await revalidate();return {selection,revalidate};
  }catch{throw Error('REPORT_FILE_SELECTION_UNAVAILABLE');}}
 };
}
