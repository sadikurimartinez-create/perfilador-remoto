import {evaluateHumanValidation} from './humanValidationPolicy';
import {orderedBatches,type OrderedInput} from './perfiladorOrderedInputs';
import {PERFILADOR_BOUNDED_INPUT_PROTOCOL} from './perfiladorBudgetPolicy';

/** Reuse the existing human-review vocabulary. Context may contain pending
 * proposals, but a rejected claim is an exclusion, never new analytical input. */
export function cumulativeSourceReview(item:any){
 const nested=item?.multimodalEvidence??{},review=item?.evidenceReview??{},merged={...nested,...item,humanValidationStatus:item?.humanValidationStatus??nested.humanValidationStatus??review.status};
 const decision=evaluateHumanValidation({...merged,status:merged.status??review.status??item?.analystValidation?.status});
 return {status:decision.status,source:decision.source,legacyCompatibility:decision.isLegacyCompatibleApproval,validatedBy:merged.validatedBy??null,validatedAt:merged.validatedAt??merged.validationDate??null,validationComment:merged.validationComment??null,excludedFromAnalyticalUse:['REJECTED','RETURNED_FOR_REANALYSIS'].includes(decision.status)};
}
export function hasCumulativeHumanReview(row:any){return (row?.reviewed===true||row?.reviewStatus==='HUMAN_REVIEWED')&&typeof row.reviewedBy==='string'&&Boolean(row.reviewedBy.trim())&&typeof row.reviewedAt==='string'&&Number.isFinite(Date.parse(row.reviewedAt));}
/** A final report synthesis is never its own multimodal predecessor, even if
 * an otherwise empty later flow happens to have the same input fingerprint. */
export function isPrecedingMultimodalAnalysis(row:any,projectId:string,inputFingerprint:string){return Boolean(row&&row.origin==='PERFILADOR_MULTIMODAL_SWEEP'&&row.projectId===projectId&&!row.supersededBy&&row.orderedFlowBinding?.schema==='ORDERED_FLOW_CONTEXT_V1'&&(row.orderedFlowBinding.stage??'multimodal')==='multimodal'&&row.orderedFlowBinding.inputFingerprint===inputFingerprint);}
export function completeCumulativePredecessor(row:any,projectId:string,stage:string,fingerprint:string,records:OrderedInput[],boundedCoverageFingerprint?:string){
 const completeCoverage=row?.preparationProtocol===PERFILADOR_BOUNDED_INPUT_PROTOCOL
  ?row.totalBatches===1&&typeof boundedCoverageFingerprint==='string'&&row.sourceCoverageFingerprint===boundedCoverageFingerprint
  :row?.totalBatches===orderedBatches(records).length;
 return Boolean(row&&row.schema==='ORDERED_FLOW_ANALYSIS_V1'&&row.projectId===projectId&&row.stage===stage&&row.status==='COMPLETED'&&row.inputFingerprint===fingerprint&&row.totalRecords===records.length&&row.processedRecords===records.length&&completeCoverage&&row.totalBatches>0&&row.cursor===row.totalBatches&&typeof row.summary==='string'&&row.summary.trim());
}
