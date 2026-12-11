import 'server-only';
import {assessReportItemEligibility} from '@/utils/institutionalReportPublicationContract';
import {evaluateHumanValidation} from '@/utils/humanValidationPolicy';
import type {ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import type {OriginalFileCheck} from './pandillasReportOriginalFileVerificationService';
import type {assessSelectedReportLineage} from './pandillasReportSelectedLineageAssessment';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {assessNativeSourceContract} from './pandillasReportNativeSourceContract';
import {isCertifiedR4FinalReview} from '@/utils/certifiedR4PhotoReview';

type Item={reference:ReviewedInputRef;record:any};
type Lineage=ReturnType<typeof assessSelectedReportLineage>;
const same=(a:ReviewedInputRef,b:ReviewedInputRef)=>a.source===b.source&&a.id===b.id;
/** Trusted internal assessment of current selected native records, not admission.
 * No repair/projection of missing native evidence IDs, approvals or origin.
 * A permissive legacy eligibility result cannot bypass original/authority checks. */
export function assessSelectedInstitutionalContracts(items:Item[],files:OriginalFileCheck[],lineage:Lineage){
 if(!Array.isArray(items)||items.length>10||new Set(items.map(i=>i.reference.source+':'+i.reference.id)).size!==items.length)throw Error('REPORT_SELECTED_INSTITUTIONAL_CONTRACT_INVALID');
 const assessments=items.map(item=>{
  const itemType=item.reference.source==='STREETVIEW_FINDING'?'FINDING' as const:'EVIDENCE' as const;
  const native=assessReportItemEligibility(item.record,{itemType}),human=evaluateHumanValidation(item.record.multimodalEvidence??item.record);
  const nativeSourceContract=assessNativeSourceContract(item.reference,item.record);
  const nativeDocumentReviewContract=item.reference.source==='DOCUMENT_PHOTO'
   ?isCertifiedR4FinalReview(item.record)?'EXISTING_CERTIFIED_R4_FINAL_REVIEW' as const:'NOT_SATISFIED' as const:null;
  const currentLineage=lineage.items.filter(i=>same(i.reference,item.reference));
  const support=lineage.findingSupportChecks.filter(i=>same(i.reference,item.reference));
  const original=files.filter(i=>same(i.reference,item.reference));
  const originalBytesVerified=itemType==='EVIDENCE'
   ?original.length===1&&original[0].status==='VERIFIED_ORIGINAL_BYTES'
   :support.length===1&&support[0].status==='MATCHED_SELECTED_ORIGINALS'&&support[0].links.length>0&&support[0].links.every(link=>files.some(f=>same(f.reference,link.reference)&&f.status==='VERIFIED_ORIGINAL_BYTES'&&f.sha256===link.sha256&&f.generation===link.generation));
  const selectedLineageMatched=currentLineage.length===1&&currentLineage[0].status==='SELECTED_EVIDENCE_LINKS_MATCH';
  const verifiedOriginal=original.length===1&&original[0].status==='VERIFIED_ORIGINAL_BYTES'
   ?{sha256:original[0].sha256,generation:original[0].generation}:null;
  const selectedFindingSupportLinks=itemType==='FINDING'&&support.length===1&&support[0].status==='MATCHED_SELECTED_ORIGINALS'
   ?support[0].links.map(link=>({...link,reference:{...link.reference}})):[];
  const blockers=[...native.exclusions.map(e=>e.reasonCode),
   ...(human.reportEligibilityLabel!=='REPORT_ELIGIBLE'?['NATIVE_HUMAN_VALIDATION_NOT_ELIGIBLE']:[]),
   ...(!originalBytesVerified?['SELECTED_ORIGINAL_BYTES_NOT_VERIFIED']:[]),
   ...(!selectedLineageMatched?['SELECTED_LINEAGE_NOT_RESOLVED']:[]),
   ...(itemType==='FINDING'&&(support.length!==1||support[0].status!=='MATCHED_SELECTED_ORIGINALS')?['NATIVE_FINDING_SUPPORT_NOT_MATCHED']:[]),
   ...(item.reference.source==='DOCUMENT_PHOTO'
    ?nativeDocumentReviewContract!=='EXISTING_CERTIFIED_R4_FINAL_REVIEW'?['NATIVE_DOCUMENT_REVIEW_CONTRACT_NOT_SATISFIED']:[]
    :nativeSourceContract.status!=='CONTRACT_ELIGIBLE'?['NATIVE_SOURCE_CONTRACT_'+nativeSourceContract.status]:[]),
   'SOURCE_AUTHORITY_NOT_VERIFIED','FINAL_INSTITUTIONAL_BINDING_NOT_PERFORMED'];
  const nativeFieldNames=Object.keys(item.record).sort();if(nativeFieldNames.length>128||nativeFieldNames.some(k=>k.length>200))throw Error('REPORT_SELECTED_INSTITUTIONAL_CONTRACT_INVALID');
  return {reference:{...item.reference},nativeFieldNames,nativeMetadataHash:reviewedMetadataHash(item.record),nativeSourceContract,nativeDocumentReviewContract,itemType,nativeEligibility:native.eligibility,nativeRole:native.role,
   nativeValidationStatus:human.status,nativeValidationSource:human.source,
   nativeExclusionCodes:native.exclusions.map(e=>e.reasonCode),nativeDisclosureCodes:native.disclosures.map(d=>d.code),
   originalBytesVerified,verifiedOriginal,selectedFindingSupportLinks,selectedLineageMatched,blockers:[...new Set(blockers)],admitted:false as const};
 });
 const renderedText=['CONTRATOS INSTITUCIONALES DE INSUMOS SELECCIONADOS · SIN ADMISIÓN',
  'Se evalúa el registro nativo sin completar su identidad, linaje, origen o aprobación. La elegibilidad local del contrato no comprueba autoridad de fuente ni incorpora el insumo al informe final.',
  ...assessments.map(a=>`${a.reference.source} · ${a.reference.id} · ${a.itemType}\nElegibilidad del registro nativo: ${a.nativeEligibility}; rol ${a.nativeRole}.\nContrato nativo de fuente: ${a.nativeSourceContract.status}; clasificación de autoridad ${a.nativeSourceContract.authorityClassification}; integridad ${a.nativeSourceContract.integrityClassification}. Clasificación de metadatos, no autenticación independiente.\nValidación nativa: ${a.nativeValidationStatus} (${a.nativeValidationSource}).\nOriginales/soportes seleccionados comprobados: ${a.originalBytesVerified?'sí':'no'}; linaje seleccionado coincidente: ${a.selectedLineageMatched?'sí':'no'}.\nExclusiones del contrato: ${a.nativeExclusionCodes.join(', ')||'ninguna registrada; no equivale a admisión'}.\nDivulgaciones requeridas: ${a.nativeDisclosureCodes.join(', ')||'ninguna registrada'}.\nPendientes: ${a.blockers.join(', ')}.`),
  ...assessments.filter(a=>a.reference.source==='DOCUMENT_PHOTO').map(a=>`Contrato documental R4 ${a.reference.id}: ${a.nativeDocumentReviewContract==='EXISTING_CERTIFIED_R4_FINAL_REVIEW'?'revisión final existente y contrato estructural comprobados; no autentica el origen independientemente ni constituye una nueva admisión':'pendiente; no se sustituyó por el contrato de fotografía de campo'}.`),
  'Las revisiones de soporte o relaciones de IA no sustituyen una aprobación institucional ni resuelven autoridad geográfica. No se crearon evidencias, hallazgos o análisis finales.'].join('\n\n');
 return {schemaVersion:'PANDILLAS_SELECTED_INSTITUTIONAL_CONTRACTS_V1' as const,scope:'SELECTED_NATIVE_RECORDS_ONLY' as const,assessments,
  sourceAuthorityVerification:'NOT_PERFORMED' as const,finalBindingPerformed:false as const,publicationAllowed:false as const,renderedText};
}
