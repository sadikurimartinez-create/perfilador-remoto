import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {parseReportDocumentCatalog,type ReportDocumentCatalogItem} from '@/modules/pandillas/pandillasReportDocumentCatalogContract';
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>};
const formats:Record<string,'TXT'|'DOCX'|'PDF'>={'text/plain':'TXT','application/pdf':'PDF','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'DOCX'};
const fail=():never=>{throw Error('REPORT_DOCUMENT_CATALOG_UNAVAILABLE');};
/** Metadata only. Does not read bytes, claim storage availability or establish
 * authenticity. Selection uses the independent versioned byte reader. */
export function createPandillasReportDocumentCatalogService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),...overrides};
 return {async read(token:unknown,projectId:string,version:number){try{
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)fail();let actor:string|undefined;
  async function grant(){for(const action of ['READ','WRITE'] as const){const r=await deps.authorize({sessionToken:token,projectId,action});if(!r.allowed)throw Error();if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)fail();actor=r.actor.institutionalUserId;}}
  await grant();const draft=await deps.drafts.read(token,projectId);if(!draft||draft.projectId!==projectId||draft.version!==version||!draft.plan.selectedSources.includes('documents'))fail();
  const fields=reportDraftFieldsKey(draft!.plan,draft!.selectedGangIds),db=deps.database();
  async function query(){const snap=await db.collection(`projects/${projectId}/documents`).where('reportSource.schemaVersion','==','PANDILLAS_DOCUMENT_FILE_V1').limit(26).get();
   return snap.docs.map(doc=>{const d=doc.data();return{id:doc.id,projectId:d.projectId??null,expedienteId:d.expedienteId===undefined?projectId:d.expedienteId,name:d.name??null,type:d.type??null,storagePath:d.storagePath??null,reportSource:d.reportSource??null,deleted:d.deleted===undefined?false:d.deleted,estado:d.estado??null,status:d.status??null,storedId:d.id??null};});}
  const rows=await query(),items:ReportDocumentCatalogItem[]=[];let skipped=0;
  for(const d of rows.slice(0,25)){
   const b=d.reportSource,format=b&&Object.hasOwn(formats,b.mimeType)?formats[b.mimeType]:null;
   if(!/^[a-f0-9]{64}$/.test(d.id)||d.storedId!==d.id||d.projectId!==projectId||d.expedienteId!==projectId||d.deleted!==false||d.estado==='ARCHIVADO'||d.status==='ARCHIVADO'
    ||!b||Object.keys(b).sort().join(',')!=='bytes,generation,mimeType,revision,schemaVersion,sha256'||!reportContextId(b.revision)||typeof b.generation!=='string'||!/^[1-9][0-9]{0,29}$/.test(b.generation)||typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256)||!format||d.type!==b.mimeType
    ||d.storagePath!==`projects/${projectId}/report-documents/${d.id}/${b.sha256}.${format.toLowerCase()}`){skipped++;continue;}
   const item={documentId:d.id,revision:b.revision,sha256:b.sha256,name:d.name,format,bytes:b.bytes};
   try{parseReportDocumentCatalog({schemaVersion:'PANDILLAS_DOCUMENT_CATALOG_V1',projectId,draftVersion:version,items:[item],moreAvailable:false,skippedRegistrations:0,selectionOrder:'BOUNDED_SAMPLE_NOT_LATEST',byteAvailability:'NOT_VERIFIED',analysisPerformed:false},projectId,version);items.push(item);}catch{skipped++;}
  }
  await grant();const current=await deps.drafts.read(token,projectId);if(!current||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==fields)fail();
  if(JSON.stringify(await query())!==JSON.stringify(rows))fail();await grant();
  return parseReportDocumentCatalog({schemaVersion:'PANDILLAS_DOCUMENT_CATALOG_V1',projectId,draftVersion:version,items,moreAvailable:rows.length>25,skippedRegistrations:skipped,selectionOrder:'BOUNDED_SAMPLE_NOT_LATEST',byteAvailability:'NOT_VERIFIED',analysisPerformed:false},projectId,version);
 }catch{throw Error('REPORT_DOCUMENT_CATALOG_UNAVAILABLE');}}};
}
