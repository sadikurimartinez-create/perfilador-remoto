import {reportContextId} from './pandillasReportDraftContract';
import {parseReviewedInputRefs} from './pandillasReportReviewedInputContract';
export function parseSelectedGenerationRequest(value:any){
 if(!value||Object.keys(value).sort().join()!=='analysisIds,expectedVersion,format,projectId,reviewedRefs'
  ||!reportContextId(value.projectId)||!Number.isSafeInteger(value.expectedVersion)||value.expectedVersion<1
  ||!['DOCX','PDF','ALL'].includes(value.format)||!Array.isArray(value.analysisIds)||!value.analysisIds.length||value.analysisIds.length>10
  ||new Set(value.analysisIds).size!==value.analysisIds.length||value.analysisIds.some((id:unknown)=>typeof id!=='string'||!id.trim()||id!==id.trim()||id.length>1500))throw Error('REPORT_SELECTED_GENERATION_INVALID');
 const reviewedRefs=parseReviewedInputRefs(value.reviewedRefs);if(!reviewedRefs.length)throw Error('REPORT_SELECTED_GENERATION_INVALID');
 return {projectId:value.projectId as string,expectedVersion:value.expectedVersion as number,format:value.format as 'DOCX'|'PDF'|'ALL',reviewedRefs,analysisIds:[...value.analysisIds] as string[]};
}
export type SelectedGenerationRequest=ReturnType<typeof parseSelectedGenerationRequest>;
