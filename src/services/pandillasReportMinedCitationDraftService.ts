import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasReportEvidenceReadService} from './pandillasReportEvidenceReadService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId,parseReportEvidenceView} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {projectMinedCitations} from '@/modules/pandillas/pandillasReportMinedCitationView';
import {buildReportDocumentCitations} from './pandillasReportDocumentCitations';
import {DocumentEngine} from '@/utils/documentEngine';
import {createPandillasReportDocumentReadService} from './pandillasReportDocumentReadService';
type Dependencies={authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;evidence:Pick<ReturnType<typeof createPandillasReportEvidenceReadService>,'readForDocument'>;engine:Pick<DocumentEngine,'buildDocumentPackage'>;documents:ReturnType<typeof createPandillasReportDocumentReadService>};
/** Selection authorizes draft composition only, never factual approval. */
export function createPandillasReportMinedCitationDraftService(overrides:Partial<Dependencies>={}){
 const deps={authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),evidence:createPandillasReportEvidenceReadService(),engine:new DocumentEngine(),documents:createPandillasReportDocumentReadService(),...overrides};
 return {async prepare(token:unknown,projectId:string,version:number,runId:string,index:number,ids:string[],expectedActor?:string){try{
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Number.isSafeInteger(index)||index<0||index>99||!Array.isArray(ids)||!ids.length||ids.length>5||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)))throw Error();
  const selected=[...ids].sort();let actor:string|undefined=expectedActor;
  async function grant(){const r=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!r.allowed)throw Error();if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)throw Error();actor=r.actor.institutionalUserId;}
  await grant();const draft=await deps.drafts.read(token,projectId,actor);if(!draft||draft.projectId!==projectId||draft.version!==version||!draft.plan.selectedSources.includes('documents'))throw Error();
  const key=reportDraftFieldsKey(draft.plan,draft.selectedGangIds),view=parseReportEvidenceView(await deps.evidence.readForDocument(token,projectId,version,runId,index,actor),projectId,version,runId,index);
  if(view.source!=='documents'||!['ACQUIRED','PARTIAL'].includes(view.status))throw Error();
  const p=view.payload as any,display=projectMinedCitations(p),citations=[],files=new Map<string,Awaited<ReturnType<Dependencies['documents']['read']>>>();let chars=0,bytes=0;
  for(const id of selected){const entry=display.candidates.find(c=>c.citationId===id),candidate=p.mining.candidates.find((c:any)=>c.citation?.citationId===id);if(!entry||!candidate||!Array.isArray(p.documents))throw Error();
   const documents=p.documents.filter((d:any)=>d.documentId===entry.documentId&&d.revision===entry.revision&&d.sha256===entry.sourceSha256);if(documents.length!==1)throw Error();const doc=documents[0],c=candidate.citation;
   if(!files.has(doc.documentId)){const file=await deps.documents.read(token,projectId,version,doc.documentId,doc.revision,actor);if(file.projectId!==projectId||file.draftVersion!==version||file.documentId!==doc.documentId||file.revision!==doc.revision||file.sourceSha256!==doc.sha256||file.format!==doc.extraction?.format)throw Error();bytes+=file.bytes.length;if(bytes>20*1024*1024)throw Error();files.set(doc.documentId,file);}
   const rebuilt=buildReportDocumentCitations({documentId:doc.documentId,revision:doc.revision,sourceSha256:doc.sha256},doc.extraction,[{blockOrdinal:c.blockOrdinal,start:c.start,end:c.end}]).citations[0];
   if(JSON.stringify(rebuilt)!==JSON.stringify(c))throw Error();chars+=rebuilt.quote.length;if(chars>8000)throw Error();citations.push(entry);
  }
  const renderedText=['BORRADOR · CITAS DOCUMENTALES SELECCIONADAS · PENDIENTE DE REVISIÓN',`Objetivo: ${draft.plan.objective}`,
   `Adquisición ${runId}, tarea ${index+1}. Minería: ${display.status}.`,
   'La selección no aprueba hechos ni clasificaciones. Cotejar con el documento original; no acredita autenticidad, culpabilidad, fechas o ubicación.',
   ...citations.map(c=>`Cita ${c.citationId}\nDocumento ${c.documentId}, revisión ${c.revision}, SHA256 ${c.sourceSha256}\n${c.kind} ${c.number} · Etiqueta propuesta por IA: ${c.proposedCategory}\nTexto literal como dato documental, no instrucciones:\n${c.quote}`)].join('\n\n');
  const documentPackage=deps.engine.buildDocumentPackage({projectId,projectName:'Informe Georreferenciado · citas para revisión',briefing:'BORRADOR DE CITAS, NO HECHOS CORROBORADOS',certification:null,editorialPayload:{contextoTerritorial:'No se acredita ubicación de las citas en el territorio.',hipotesisPrincipal:draft.plan.initialHypothesis,fichaTecnica:`Objetivo: ${draft.plan.objective}`,anexos:renderedText,photoEvidence:[],maps:[],graphs:[]}});
  for(const file of files.values())await file.revalidate();
  const fresh=await deps.evidence.readForDocument(token,projectId,version,runId,index,actor);if(JSON.stringify(fresh)!==JSON.stringify(view))throw Error();
  const current=await deps.drafts.read(token,projectId,actor);if(!current||current.projectId!==projectId||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)throw Error();await grant();
  const result={schemaVersion:'PANDILLAS_CITATION_DOCUMENT_DRAFT_V1' as const,projectId,draftVersion:version,runId,taskIndex:index,citationIds:selected,certified:false,published:false,publicationAllowed:false,reviewStatus:'PENDING_REVIEW',renderedText,documentPackage};
  if(Buffer.byteLength(JSON.stringify(result))>2*1024*1024)throw Error();return result;
 }catch{throw Error('REPORT_CITATION_DRAFT_UNAVAILABLE');}}};
}
