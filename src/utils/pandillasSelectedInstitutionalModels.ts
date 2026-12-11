import {buildInstitutionalReportInput} from './institutionalReportPublicationContract';
import {buildInstitutionalFinalDocumentModels} from './institutionalFinalDocumentModels';
/** Shared deterministic rebuild; authority/filtering belong to the server caller. */
export function rebuildSelectedInstitutionalModels(payload:any,projectName:string,generatedAt:string,numeroExpediente?:string){
 const input=buildInstitutionalReportInput(payload,{generatedAt});
 if(input.evidence.length!==payload.evidence.length||input.findings.length!==payload.findings.length||input.analyses.length!==payload.analyses.length)throw Error('REPORT_SELECTED_ITEMS_EXCLUDED_BY_PUBLICATION_CONTRACT');
 return {...buildInstitutionalFinalDocumentModels(input,{projectName,numeroExpediente,...(payload.documentGovernance?{clasificacion:payload.documentGovernance.classification}:{})}),projectId:input.projectId,generatedAt,numeroExpediente,...(payload.documentGovernance?{documentGovernance:payload.documentGovernance}:{})};
}
