import 'server-only';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasReportDocumentDraftService} from './pandillasReportDocumentDraftService';
import {createPandillasReportMinedCitationDraftService} from './pandillasReportMinedCitationDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {evidenceRunId} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {DocumentEngine} from '@/utils/documentEngine';
import {buildReportChapterCoverage} from '@/modules/pandillas/pandillasReportChapterCoverage';
import {createPandillasReportCrossSourceProposalReadService} from './pandillasReportCrossSourceProposalReadService';
import {createPandillasReportProposalReviewService} from './pandillasReportProposalReviewService';
import {createPandillasReportHypothesisService} from './pandillasReportHypothesisService';
import {inspectReportHypothesisRecord} from './pandillasReportHypothesisRecord';
import {createPandillasReportReviewedInputService} from './pandillasReportReviewedInputService';
import {parseReviewedInputRefs,type ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import {createPandillasReportOriginalFileVerificationService} from './pandillasReportOriginalFileVerificationService';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {assessSelectedReportLineage} from './pandillasReportSelectedLineageAssessment';
import {assessSelectedInstitutionalContracts} from './pandillasReportSelectedInstitutionalContracts';
import {createPandillasReportFindingSupportReviewService} from './pandillasReportFindingSupportReviewService';
import {parseFindingSupportReviewRefs,type FindingSupportReviewRef} from '@/modules/pandillas/pandillasReportSupportReviewSelection';
import {buildPandillasReportChapterDraft,type ChapterDraftFragment} from '@/modules/pandillas/pandillasReportChapterDraft';
import type {ReportSourceId} from '@/modules/pandillas/pandillasReportPlan';

export interface JointDraftSelection {runId:string;taskIndices:number[];citations:Array<{taskIndex:number;citationIds:string[]}>;receiptIds:string[];proposalIds?:string[];reviewedRefs?:ReviewedInputRef[];supportReviewRefs?:FindingSupportReviewRef[]}
import {RELATION_REVIEW_DECISIONS} from '@/modules/pandillas/pandillasReportRelationReview';
type Dependencies={authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;sources:ReturnType<typeof createPandillasReportDocumentDraftService>;citations:ReturnType<typeof createPandillasReportMinedCitationDraftService>;engine:Pick<DocumentEngine,'buildDocumentPackage'>;proposals:Pick<ReturnType<typeof createPandillasReportCrossSourceProposalReadService>,'read'>;reviews:Pick<ReturnType<typeof createPandillasReportProposalReviewService>,'list'>};
/** Internal composition only. Inputs are references, never caller-provided text or images. */
export function createPandillasReportJointDraftService(overrides:Partial<Dependencies>&{hypotheses?:Pick<ReturnType<typeof createPandillasReportHypothesisService>,'read'>;reviewedInputs?:Pick<ReturnType<typeof createPandillasReportReviewedInputService>,'prepare'>;originalFiles?:Pick<ReturnType<typeof createPandillasReportOriginalFileVerificationService>,'verify'>;supportReviews?:Pick<ReturnType<typeof createPandillasReportFindingSupportReviewService>,'read'>}={}){
 const deps={authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),sources:createPandillasReportDocumentDraftService(),citations:createPandillasReportMinedCitationDraftService(),engine:new DocumentEngine(),proposals:createPandillasReportCrossSourceProposalReadService(),reviews:createPandillasReportProposalReviewService(),hypotheses:createPandillasReportHypothesisService(),reviewedInputs:createPandillasReportReviewedInputService(),...overrides};
 return {async prepare(token:unknown,projectId:string,version:number,selection:JointDraftSelection,expectedActor?:string){try{
  const s=structuredClone(selection),hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),index=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=99;
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!s||!['citations','receiptIds','runId','taskIndices'].every(k=>Object.hasOwn(s,k))||Object.keys(s).some(k=>!['citations','receiptIds','runId','taskIndices','proposalIds','reviewedRefs','supportReviewRefs'].includes(k))||(!evidenceRunId(s.runId)&&!(s.runId===''&&s.reviewedRefs?.length&&!s.taskIndices?.length&&!s.citations?.length&&!s.receiptIds?.length&&!s.proposalIds?.length))
   ||!Array.isArray(s.taskIndices)||s.taskIndices.length>5||new Set(s.taskIndices).size!==s.taskIndices.length||s.taskIndices.some(v=>!index(v))
   ||!Array.isArray(s.receiptIds)||s.receiptIds.length>3||new Set(s.receiptIds).size!==s.receiptIds.length||s.receiptIds.some(v=>!hash(v))
   ||!Array.isArray(s.citations)||s.citations.length>5||new Set(s.citations.map(c=>c.taskIndex)).size!==s.citations.length
   ||s.citations.some(c=>!c||Object.keys(c).sort().join()!=='citationIds,taskIndex'||!index(c.taskIndex)||!Array.isArray(c.citationIds)||!c.citationIds.length||new Set(c.citationIds).size!==c.citationIds.length||c.citationIds.some(v=>!hash(v)))
   ||s.proposalIds!==undefined&&(!Array.isArray(s.proposalIds)||s.proposalIds.length>2||new Set(s.proposalIds).size!==s.proposalIds.length||s.proposalIds.some(id=>!hash(id)))
   ||s.citations.reduce((n,c)=>n+c.citationIds.length,0)>5||!s.taskIndices.length&&!s.receiptIds.length&&!s.citations.length&&!s.proposalIds?.length&&!s.reviewedRefs?.length)throw Error();
  if(s.reviewedRefs!==undefined)parseReviewedInputRefs(s.reviewedRefs);
  if(s.supportReviewRefs!==undefined){parseFindingSupportReviewRefs(s.supportReviewRefs);if(s.supportReviewRefs.length&&!s.reviewedRefs?.length)throw Error();}
  let actor:string|undefined=expectedActor;
  async function grant(){const r=await deps.authorize({sessionToken:token,projectId,action:'GENERATE_REPORT'});if(!r.allowed||r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)throw Error();actor=r.actor.institutionalUserId;}
  await grant();const draft=await deps.drafts.read(token,projectId,actor);if(!draft||draft.projectId!==projectId||draft.version!==version)throw Error();const key=reportDraftFieldsKey(draft.plan,draft.selectedGangIds);
  async function gather(){
   await grant();const source=s.taskIndices.length?await deps.sources.prepare(token,projectId,version,s.runId,s.taskIndices,actor):null;
   const citations=[];for(const c of s.citations)citations.push(await deps.citations.prepare(token,projectId,version,s.runId,c.taskIndex,c.citationIds,actor));
   const plates=s.receiptIds.length?await deps.sources.prepareMaps(token,projectId,version,s.receiptIds,actor):null;
   const reviewed=s.reviewedRefs?.length?await deps.reviewedInputs.prepare(token,projectId,version,s.reviewedRefs,actor):null;
   if(reviewed&&(reviewed.projectId!==projectId||reviewed.draftVersion!==version||reviewed.metadataReviewVerified!==true||reviewed.fileIntegrityVerified!==false||reviewed.reportEligibilityAssessed!==false||reviewed.publicationAllowed!==false))throw Error();
   const semanticReviews=[];
   for(const ref of s.supportReviewRefs??[]){
    const r=await (overrides.supportReviews??createPandillasReportFindingSupportReviewService()).read(token,projectId,version,s.reviewedRefs!,ref.findingId,ref.claimField,ref.reviewId,actor);
    if(r.schemaVersion!=='PANDILLAS_FINDING_SUPPORT_REVIEW_VIEW_V1'||r.projectId!==projectId||r.draftVersion!==version||r.reviewId!==ref.reviewId||r.context.projectId!==projectId||r.context.draftVersion!==version||r.context.publicationAllowed!==false||r.contextFingerprint!==reviewedMetadataHash(r.context)||r.context.actorId!==actor||r.context.findingId!==ref.findingId||r.context.claimField!==ref.claimField||r.context.draftSnapshotHash!==reviewedMetadataHash(key)||r.context.sourceFingerprint!==reviewedMetadataHash(reviewed)||JSON.stringify(r.context.references)!==JSON.stringify(s.reviewedRefs)||r.institutionalApprovalGranted!==false||r.publicationAllowed!==false||!['SUPPORTS_ASSERTION','DOES_NOT_SUPPORT_ASSERTION','INSUFFICIENT_SUPPORT'].includes(r.decision))throw Error();
    semanticReviews.push(r);
   }
   const proposals=[];for(const id of s.proposalIds??[]){await grant();const p=await deps.proposals.read(token,projectId,version,id),notes=await deps.reviews.list(token,projectId,version,id);
    if(p.projectId!==projectId||p.draftVersion!==version||p.proposalId!==id||p.runId!==s.runId||p.reviewStatus!=='PENDING_REVIEW'||p.publicationAllowed!==false||p.analysis.claimVerification!=='NOT_PERFORMED'||p.analysis.canIncludeInFinalReport!==false||notes.approvalGranted!==false||notes.publicationAllowed!==false||notes.projectId!==projectId||notes.draftVersion!==version||notes.proposalId!==id)throw Error();
    proposals.push({proposalId:id,analysis:p.analysis,notes});}
   await grant();return {source:source?.context??null,citations:citations.map(c=>({taskIndex:c.taskIndex,citationIds:c.citationIds,renderedText:c.renderedText})),plates:plates?.context??null,maps:(plates?.documentPackage.editorialPayload as {maps?:Array<{title:string;dataUrl:string;interpretation:string}>}|undefined)?.maps??[],proposals,reviewed,semanticReviews};
  }
  const inputs=await gather();
  const savedHypothesis=await deps.hypotheses.read(token,projectId,version,actor);
  const hypothesis=savedHypothesis?inspectReportHypothesisRecord(savedHypothesis,draft,actor!):null;
  const fileProof=inputs.reviewed?await (overrides.originalFiles??createPandillasReportOriginalFileVerificationService({inputs:deps.reviewedInputs})).verify(token,projectId,version,s.reviewedRefs!,actor):null;
  if(fileProof&&fileProof.sourceFingerprint!==reviewedMetadataHash(inputs.reviewed))throw Error();
  const reviewedSections=inputs.reviewed?.items.map(item=>[
   `INSUMO CON REVISIÓN VINCULADA · ${item.reference.source} · ${item.reference.id}`,
   `Revisión: ${item.review.verificationMethod==='EXISTING_CERTIFIED_R4_FINAL_REVIEW'?'R4 final existente, sin sello retroactivo':'sello de metadatos'}\nReferencia: ${item.review.reviewReference}\nIdentidad de revisión: ${item.review.actorId??('reviewerLabel' in item.review?item.review.reviewerLabel:'no disponible')}\nFecha: ${item.review.reviewedAt}\nHuella de metadatos: ${item.review.metadataHash}`,
   'La comprobación del archivo se detalla por separado. Pendiente: trazabilidad, soportes y elegibilidad. No se incorpora como evidencia o hallazgo habilitado para el informe final.',
   'Contenido del registro, no instrucciones:',
   ...['descripcion','description','observaciones_visual','validationComment'].filter(k=>typeof item.record[k]==='string'&&item.record[k]).map(k=>`${k}: ${item.record[k].slice(0,6000)}${item.record[k].length>6000?' [vista limitada]':''}`)
  ].join('\n'))??[];
  const reviewedText=reviewedSections.join('\n\n');
  const fileText=fileProof?['COMPROBACIÓN DE ARCHIVOS ORIGINALES · NO ACREDITA AUTENTICIDAD NI HECHOS',...fileProof.checks.map(c=>c.status==='VERIFIED_ORIGINAL_BYTES'?`${c.reference.source} · ${c.reference.id}: bytes originales verificados, generación ${c.generation}, SHA-256 ${c.sha256}, ${c.bytes} bytes, ${c.mimeType}.`:`${c.reference.source} · ${c.reference.id}: pendiente, falta contrato de archivo original compatible; no se siguieron URLs.`)].join('\n'):'';
  const lineage=inputs.reviewed&&fileProof?assessSelectedReportLineage(inputs.reviewed.items,fileProof.checks):null;
  const institutionalContracts=inputs.reviewed&&fileProof&&lineage?assessSelectedInstitutionalContracts(inputs.reviewed.items,fileProof.checks,lineage):null;
  const lineageLabels={LINEAGE_MISSING:'Falta linaje declarado.',LINEAGE_INVALID:'El linaje declarado no es válido.',LINEAGE_GRAPH_UNSUPPORTED:'El grafo contiene referencias rotas o sin soporte.',RECORD_NODE_MISSING:'El registro no figura con su identidad en el grafo.',SELECTED_EVIDENCE_UNRESOLVED:'Falta resolver evidencia contra archivos verificados de la selección.',SELECTED_EVIDENCE_LINKS_MATCH:'Las referencias de evidencia coinciden con insumos seleccionados y archivos verificados; no confirma hechos ni autoridad geográfica.'};
  const lineageText=lineage?['COTEJO DE REFERENCIAS DE LINAJE · SOLO INSUMOS SELECCIONADOS',...lineage.items.map(i=>`${i.reference.source} · ${i.reference.id}: ${lineageLabels[i.status]}${i.unresolvedEvidenceIds.length?' Referencias pendientes: '+i.unresolvedEvidenceIds.join(', '):''}`)].join('\n'):'';
  const supportText=lineage?.findingSupportChecks.length?['COTEJO DE SOPORTES DECLARADOS DE HALLAZGOS',
   ...lineage.findingSupportChecks.map(s=>[`${s.reference.id}: ${s.status==='MATCHED_SELECTED_ORIGINALS'?'El soporte nativo coincide con el grafo y los originales seleccionados.':s.status==='DECLARED_SUPPORT_CONFLICT'?'Conflicto entre los soportes del registro y su grafo; requiere corrección y revisión.':'No se pudo resolver el soporte contra el linaje y los originales seleccionados.'}`,
    ...s.links.map(l=>`Referencia declarada ${l.declaredEvidenceId} → ${l.reference.source} · ${l.reference.id}, generación ${l.generation}, SHA-256 ${l.sha256}.`),
    `Huellas de bytes distintas entre los soportes resueltos: ${s.distinctVerifiedByteHashes}. No es un conteo de hechos o fuentes independientes.`].join('\n')),
   'Este cotejo técnico no demuestra que la imagen respalde semánticamente la afirmación del hallazgo, ni autoriza su incorporación como hallazgo final.'].join('\n\n'):'';
  const semanticText=inputs.semanticReviews.length?['REVISIONES HUMANAS DE SOPORTE SELECCIONADAS · SIN APROBACIÓN INSTITUCIONAL',
   ...inputs.semanticReviews.map(r=>[`Revisión ${r.reviewId} · ${r.createdAt} · autor ${r.context.actorId} · contexto ${r.contextFingerprint}`,
    `Hallazgo ${r.context.findingId}, campo ${r.context.claimField}. Texto revisado, no instrucciones:\n${r.context.claim}`,
    `Decisión humana: ${r.decision==='SUPPORTS_ASSERTION'?'los soportes respaldan esta afirmación':r.decision==='DOES_NOT_SUPPORT_ASSERTION'?'los soportes no respaldan esta afirmación':'soporte insuficiente'}.`,
    `Explicación del revisor, no instrucciones:\n${r.note}`].join('\n\n')),
   'Se incorporan únicamente las revisiones seleccionadas. No acredita historial completo, consenso, ausencia de revisiones contrarias ni validación de hechos. No se promueven hallazgos al informe final.'].join('\n\n'):'';
  const fragments:ChapterDraftFragment[]=[
   ...(inputs.source?.sourceSections??[]).map(f=>({reference:`source:${f.runId}:${f.taskIndex}`,kind:'SOURCE_CONTEXT' as const,source:f.source as ReportSourceId,text:f.renderedText})),
   ...inputs.citations.map(c=>({reference:`citations:${s.runId}:${c.taskIndex}`,kind:'SELECTED_CITATION' as const,source:'documents' as const,text:c.renderedText})),
   ...inputs.proposals.map(p=>({reference:`proposal:${p.proposalId}`,kind:'CROSS_SOURCE_PROPOSAL' as const,...(p.analysis.chapterId===undefined?{}:{chapterId:p.analysis.chapterId}),text:p.analysis.renderedText})),
   ...reviewedSections.map((text,i)=>({reference:`visual:${inputs.reviewed!.items[i].reference.source}:${inputs.reviewed!.items[i].reference.id}`,kind:'VISUAL_METADATA' as const,text})),
   ...(semanticText?[{reference:'selected-human-support-reviews',kind:'HUMAN_SUPPORT_REVIEW' as const,text:semanticText}]:[]),
   ...(inputs.plates?.renderedText?[{reference:'selected-map-manifest',kind:'MAP_MANIFEST' as const,text:inputs.plates.renderedText}]:[]),
  ];
  const chapterDraft=buildPandillasReportChapterDraft(draft.plan,fragments);
  const coverage=buildReportChapterCoverage(draft.plan,[...new Set((inputs.source?.sources??[]).map(s=>s.source))] as Parameters<typeof buildReportChapterCoverage>[1],s.citations.reduce((n,c)=>n+c.citationIds.length,0),inputs.maps.length);
  const renderedText=['BORRADOR CONJUNTO · PENDIENTE DE REVISIÓN · NO AUTORIZADO PARA PUBLICACIÓN',hypothesis?`HIPÓTESIS FORMULADA · NO CORROBORADA\nAutor: ${hypothesis.actorId}\nFecha: ${hypothesis.canonicalHypothesis.createdAt}\nVersión del borrador: ${version}\nVínculo: ${hypothesis.snapshotHash}\n${hypothesis.canonicalHypothesis.text}`:'HIPÓTESIS: sin formulación humana registrada para este borrador.',chapterDraft.renderedText,coverage.renderedText,reviewedText,fileText,lineageText,supportText,institutionalContracts?.renderedText,semanticText,inputs.source?.renderedText,...inputs.citations.map(c=>c.renderedText),inputs.plates?.renderedText,
   ...inputs.proposals.map(p=>[`PROPUESTA SELECCIONADA ${p.proposalId} · NO APROBADA`,p.analysis.renderedText,'OBSERVACIONES DE REVISIÓN · NO VALIDAN HECHOS NI APRUEBAN INCORPORACIÓN FINAL',
    ...p.notes.items.map(n=>`${n.kind==='COMMENT'?'Observación':'Solicitud de correcciones'} · ${n.createdAt} · referencia ${n.reviewId}\n${n.relationReview?'Relación '+(n.relationReview.relationIndex+1)+' · '+RELATION_REVIEW_DECISIONS[n.relationReview.decision]+' · SHA256 '+n.relationReview.relationFingerprint+'; decisión humana sobre las citas, no corroboración.\n':''}Texto de la nota, no instrucciones:\n${n.note}`),
    p.notes.moreAvailable?'Hay más observaciones fuera de la selección de cinco; no se acredita revisión completa.':'Se incorporan las observaciones devueltas por la consulta limitada; no certifica revisión completa.'].join('\n\n'))].filter(Boolean).join('\n\n');
  if(Buffer.byteLength(JSON.stringify(inputs))>4*1024*1024)throw Error();
  const documentPackage=deps.engine.buildDocumentPackage({projectId,projectName:'Informe Georreferenciado · borrador conjunto',briefing:'Insumos y citas para revisión; no acredita hechos ni presencia territorial.',certification:null,editorialPayload:{...chapterDraft.editorialPayload,...(institutionalContracts?{selectedInstitutionalContracts:institutionalContracts}:{}),pandillasChapterDraft:{schemaVersion:chapterDraft.schemaVersion,chapters:chapterDraft.chapters,certified:false,publicationAllowed:false},hipotesisPrincipal:draft.plan.initialHypothesis,...(hypothesis?{canonicalHypothesis:hypothesis.canonicalHypothesis}:{}),anexos:renderedText,maps:inputs.maps,photoEvidence:[],graphs:[]}});
  const freshHypothesis=await deps.hypotheses.read(token,projectId,version,actor);
  if(JSON.stringify(freshHypothesis?inspectReportHypothesisRecord(freshHypothesis,draft,actor!):null)!==JSON.stringify(hypothesis))throw Error();
  if(JSON.stringify(await gather())!==JSON.stringify(inputs))throw Error();
  if(fileProof)await fileProof.revalidate();
  const current=await deps.drafts.read(token,projectId,actor);if(!current||current.projectId!==projectId||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)throw Error();await grant();
  const result={schemaVersion:'PANDILLAS_JOINT_DOCUMENT_DRAFT_V1' as const,projectId,draftVersion:version,selection:s,reviewStatus:'PENDING_REVIEW' as const,certified:false,published:false,publicationAllowed:false,renderedText,documentPackage};
  if(Buffer.byteLength(JSON.stringify(result))>6*1024*1024)throw Error();return result;
 }catch{throw Error('REPORT_JOINT_DRAFT_UNAVAILABLE');}}};
}
