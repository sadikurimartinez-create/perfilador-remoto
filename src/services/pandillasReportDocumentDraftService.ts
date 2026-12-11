import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasReportEvidenceReadService} from './pandillasReportEvidenceReadService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {buildPandillasDocumentSourceContext} from '@/modules/pandillas/pandillasReportDocumentContext';
import {DocumentEngine} from '@/utils/documentEngine';
import {createPandillasReportPlateReceiptService} from './pandillasReportPlateReceiptService';
import {createPandillasSocioeconomicContextService} from './pandillasSocioeconomicContextService';
type Code='REPORT_DOCUMENT_INVALID'|'REPORT_DOCUMENT_DENIED'|'REPORT_DOCUMENT_CONFLICT'|'REPORT_DOCUMENT_UNAVAILABLE';
export class ReportDocumentDraftError extends Error{constructor(readonly code:Code){super(code);}}
export function createPandillasReportDocumentDraftService(overrides:Partial<{
 authorize:typeof authorizeInstitutionalProjectAccess;drafts:ReturnType<typeof createPandillasReportDraftService>;
 evidence:{read:ReturnType<typeof createPandillasReportEvidenceReadService>['readForDocument']};engine:Pick<DocumentEngine,'buildDocumentPackage'>;
 plates:Pick<ReturnType<typeof createPandillasReportPlateReceiptService>,'readArtifact'>;
 socioeconomic:Pick<ReturnType<typeof createPandillasSocioeconomicContextService>,'read'>;
}>={}){
 const evidence=createPandillasReportEvidenceReadService();
 const deps={authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),evidence:{read:evidence.readForDocument},plates:createPandillasReportPlateReceiptService(),engine:new DocumentEngine(),socioeconomic:createPandillasSocioeconomicContextService(),...overrides};
 const fail=(code:Code='REPORT_DOCUMENT_UNAVAILABLE'):never=>{throw new ReportDocumentDraftError(code);};
 return {
  /** Explicit user selection + GENERATE_REPORT authorizes draft composition only;
   * it never promotes artifact.canInclude into a final/publication decision. */
  async prepareMaps(token:unknown,projectId:string,version:number,receiptIds:string[],expectedActor?:string){
   if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!Array.isArray(receiptIds)||!receiptIds.length||receiptIds.length>3
    ||new Set(receiptIds).size!==receiptIds.length||receiptIds.some(id=>typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)))return fail('REPORT_DOCUMENT_INVALID');
   try{
    const selected=[...receiptIds].sort();
    async function grant(actor?:string){const r=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&r.actor.institutionalUserId!==actor)return fail('REPORT_DOCUMENT_DENIED');return r.actor.institutionalUserId;}
    const actor=await grant(expectedActor),draft=await deps.drafts.read(token,projectId,actor);if(!draft||draft.projectId!==projectId||draft.version!==version||!draft.plan.selectedMaps.includes('territory'))return fail('REPORT_DOCUMENT_CONFLICT');
    const key=reportDraftFieldsKey(draft.plan,draft.selectedGangIds),plates=[];let bytes=0;
    for(const id of selected){await grant(actor);const plate=await deps.plates.readArtifact(token,projectId,version,id,actor);
     if(plate.projectId!==projectId||plate.draftVersion!==version||plate.receiptId!==id||plate.status!=='DRAFT_REQUIRES_REVIEW'||plate.mimeType!=='image/svg+xml'
      ||plate.certified!==false||plate.publicationAllowed!==false||plate.canInclude!==false||typeof plate.svg!=='string')return fail('REPORT_DOCUMENT_CONFLICT');
     bytes+=Buffer.byteLength(plate.svg);if(bytes>1024*1024)return fail('REPORT_DOCUMENT_INVALID');plates.push(structuredClone(plate));
    }
    const renderedText=['BORRADOR · LÁMINAS SOLICITADAS PARA REVISIÓN DOCUMENTAL',`Objetivo solicitado: ${draft.plan.objective}`,
     `Periodo solicitado: ${draft.plan.startDate} a ${draft.plan.endDate}. No es fecha de la cartografía.`,
     'La selección expresa del usuario permite componer este borrador; no aprueba hallazgos, certificación ni publicación.',
     ...plates.map((p,i)=>`Lámina ${i+1}: colonias y radios. Recibo ${p.receiptId}. SVG SHA-256 ${p.svgSha256}. Manifiesto SHA-256 ${p.manifestSha256}. Pendiente de revisión documental.`),
     'Esquemas aproximados sin mapa base. Los radios incluyen áreas externas. El sombreado no acredita presencia o control territorial.'].join('\n\n');
    const context={schemaVersion:'PANDILLAS_MAP_DOCUMENT_CONTEXT_V1' as const,projectId,draftVersion:version,reviewStatus:'PENDING_REVIEW' as const,publicationAllowed:false as const,
     canIncludeInFinalReport:false as const,renderedText,maps:plates.map(p=>({receiptId:p.receiptId,svgSha256:p.svgSha256,manifestSha256:p.manifestSha256,reviewStatus:'PENDING_REVIEW' as const}))};
    const documentPackage=deps.engine.buildDocumentPackage({projectId,projectName:'Informe Georreferenciado · borrador de láminas',briefing:'LÁMINAS PARA REVISIÓN; NO CERTIFICADO',certification:null,
     editorialPayload:{contextoTerritorial:'Láminas solicitadas para borrador documental; no acredita influencia territorial.',hipotesisPrincipal:draft.plan.initialHypothesis,fichaTecnica:`Objetivo solicitado: ${draft.plan.objective}`,anexos:renderedText,
      photoEvidence:[],graphs:[],maps:plates.map((p,i)=>({title:`BORRADOR · Colonias y radios · Lámina ${i+1}`,dataUrl:'data:image/svg+xml;base64,'+Buffer.from(p.svg,'utf8').toString('base64'),interpretation:'Lámina para revisión documental. No es conclusión, certificado ni autorización de publicación.'}))}});
    for(let i=0;i<selected.length;i++){await grant(actor);const fresh=await deps.plates.readArtifact(token,projectId,version,selected[i],actor);if(JSON.stringify(fresh)!==JSON.stringify(plates[i]))return fail('REPORT_DOCUMENT_CONFLICT');}
    const current=await deps.drafts.read(token,projectId,actor);if(!current||current.projectId!==projectId||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)return fail('REPORT_DOCUMENT_CONFLICT');await grant(actor);
    const result={schemaVersion:'PANDILLAS_MAP_DOCUMENT_DRAFT_V1' as const,status:'DRAFT_FOR_REVIEW' as const,projectId,draftVersion:version,receiptIds:selected,certified:false as const,published:false as const,publicationAllowed:false as const,context,
     documentPackage:{...documentPackage,metadata:{...documentPackage.metadata,title:'BORRADOR · Informe Georreferenciado · Láminas'}}};
    if(Buffer.byteLength(JSON.stringify(result))>4*1024*1024)return fail('REPORT_DOCUMENT_INVALID');return result;
   }catch(e){if(e instanceof ReportDocumentDraftError)throw e;return fail();}
  },
 async prepare(token:unknown,projectId:string,version:number,runId:string,indices:number[],expectedActor?:string){
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Array.isArray(indices)||!indices.length||indices.length>5
   ||new Set(indices).size!==indices.length||indices.some(i=>!Number.isSafeInteger(i)||i<0||i>99))return fail('REPORT_DOCUMENT_INVALID');
  try{
   async function grant(actor?:string){const r=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});
    if(!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&r.actor.institutionalUserId!==actor)return fail('REPORT_DOCUMENT_DENIED');return r.actor.institutionalUserId;}
   const actor=await grant(expectedActor),draft=await deps.drafts.read(token,projectId,actor);if(!draft||draft.projectId!==projectId||draft.version!==version)return fail('REPORT_DOCUMENT_CONFLICT');
   const key=reportDraftFieldsKey(draft.plan,draft.selectedGangIds),views=[];let size=0;
   for(const index of indices){await grant(actor);const value=await deps.evidence.read(token,projectId,version,runId,index,actor);
    size+=Buffer.byteLength(JSON.stringify(value),'utf8');if(size>4*1024*1024)return fail('REPORT_DOCUMENT_INVALID');views.push(value);}
   const context=buildPandillasDocumentSourceContext(draft,views);
   const socioeconomic=draft.reportIdentity?await deps.socioeconomic.read(token,projectId,version):null;
   if(draft.reportIdentity&&!socioeconomic)return fail('REPORT_DOCUMENT_CONFLICT');
   if(socioeconomic)context.renderedText+="\n\n"+socioeconomic.renderedText;
   const documentPackage=deps.engine.buildDocumentPackage({projectId,projectName:'Informe Georreferenciado · borrador de fuentes',
    briefing:'INSUMOS PARA REVISIÓN; NO PUBLICAR COMO HECHOS CORROBORADOS',certification:null,
    editorialPayload:{contextoTerritorial:'BORRADOR DE FUENTES. La admisión y representación territorial se verifican por separado.',
     hipotesisPrincipal:draft.plan.initialHypothesis,fichaTecnica:`Objetivo solicitado: ${draft.plan.objective}`,anexos:context.renderedText,
     photoEvidence:[],maps:[],graphs:[]}});
   const current=await deps.drafts.read(token,projectId,actor);if(!current||current.projectId!==projectId||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)return fail('REPORT_DOCUMENT_CONFLICT');
   if(socioeconomic){const fresh=await deps.socioeconomic.read(token,projectId,version);if(fresh?.sha256!==socioeconomic.sha256)return fail('REPORT_DOCUMENT_CONFLICT');}
   // Re-read the selected sources after composition: custody, receipt and object
   // changes cannot escape through an otherwise unchanged report draft.
   for(let i=0;i<indices.length;i++){const fresh=await deps.evidence.read(token,projectId,version,runId,indices[i],actor);
    if(JSON.stringify(fresh)!==JSON.stringify(views[i]))return fail('REPORT_DOCUMENT_CONFLICT');}
   await grant(actor);
   return {schemaVersion:'PANDILLAS_REPORT_DOCUMENT_DRAFT_V1' as const,status:'DRAFT_FOR_REVIEW' as const,projectId,draftVersion:version,runId,
    certified:false as const,published:false as const,publicationAllowed:false as const,context,
    documentPackage:{...documentPackage,metadata:{...documentPackage.metadata,title:'BORRADOR · Informe Georreferenciado · Insumos de fuentes'}}};
  }catch(error){if(error instanceof ReportDocumentDraftError)throw error;return fail();}
 }};
}
