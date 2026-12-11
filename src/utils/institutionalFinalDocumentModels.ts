import type {InstitutionalReportInput} from './institutionalReportPublicationContract';
import {buildExecutiveGeointReportModel} from './executiveGeointReportModel';
import {buildExecutiveVisualComposition} from './executiveVisualComposition';
import {buildExecutiveGeointReportDocumentModel} from './executiveGeointReportDocumentModel';
import {collectDocumentCitedVisualIds} from './institutionalDocumentSemanticIntegrity';
import {buildExecutiveCanonicalTerritorialMapSpec} from './executiveCanonicalTerritorialMap';

/** Shared final model construction. Pure: no acquisition, image downloads,
 * storage, certification or publication. The caller owns source admission. */
export function buildInstitutionalFinalDocumentModels(input:InstitutionalReportInput,options:{
 projectName:string;numeroExpediente?:string;ceipolId?:string;personaPerfiladora?:string;clasificacion?:string;
 denue?:NonNullable<Parameters<typeof buildExecutiveCanonicalTerritorialMapSpec>[1]>['denue'];
 stage?:(code:string)=>void;
}){
 if(!input.projectId||!input.reportReadyAssessment.readyForInstitutionalReport||input.certified!==false||input.published!==false)throw Error('REPORT_FINAL_MODEL_INPUT_REJECTED');
 const stage=(code:string)=>options.stage?.(code);
 stage('REPORT_MODELS_EXECUTIVE_MODEL_FAILED');
 const executiveModel=buildExecutiveGeointReportModel(input,{documentIdentity:{numeroExpediente:options.numeroExpediente,ceipolId:options.ceipolId,projectId:input.projectId,name:options.projectName},
  nombreExpediente:options.projectName,fecha:input.generatedAt,personaPerfiladora:options.personaPerfiladora,clasificacion:options.clasificacion});
 stage('REPORT_MODELS_MULTISOURCE_ATTACHMENT_FAILED');
 const institutionalReportInput={...input,multisourceAnalysis:executiveModel.multisourceAnalysis.technicalMetadata.governedAnalysis};
 stage('REPORT_MODELS_DOCUMENT_CITATIONS_FAILED');
 const citedVisualIds=collectDocumentCitedVisualIds(executiveModel,institutionalReportInput);
 stage('REPORT_MODELS_PROVISIONAL_VISUAL_COMPOSITION_FAILED');
 const provisional=buildExecutiveVisualComposition(executiveModel,institutionalReportInput,{canonicalPrincipalOnly:true,citedVisualIds});
 stage('REPORT_MODELS_CANONICAL_TERRITORIAL_MAP_FAILED');
 const principalTerritorialMapSpec=provisional.principalTerritorialMap.status==='MAP_RENDER_REQUIRED'&&institutionalReportInput.geography
  ?buildExecutiveCanonicalTerritorialMapSpec(institutionalReportInput.geography,{denue:options.denue}):null;
 stage('REPORT_MODELS_FINAL_VISUAL_COMPOSITION_FAILED');
 const visualComposition=principalTerritorialMapSpec?buildExecutiveVisualComposition(executiveModel,institutionalReportInput,{principalMapSpec:principalTerritorialMapSpec,canonicalPrincipalOnly:true,citedVisualIds}):provisional;
 stage('REPORT_MODELS_DOCUMENT_MODEL_FAILED');
 const documentModel=buildExecutiveGeointReportDocumentModel(executiveModel,visualComposition,institutionalReportInput,{numeroExpediente:options.numeroExpediente,ceipolId:options.ceipolId,enforceSemanticIntegrity:true});
 return {institutionalReportInput,executiveModel,visualComposition,principalTerritorialMapSpec,documentModel};
}
