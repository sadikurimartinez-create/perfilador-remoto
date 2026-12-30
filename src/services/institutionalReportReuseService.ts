import {sameClassificationReviewContent,type DocumentClassificationReview} from '@/utils/documentClassificationReview';
import {isAnalysisObjective,ANALYSIS_OBJECTIVE_NARRATIVE_EDITION} from '@/types/analysisObjective';
import 'server-only';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {AdminInstitutionalReportPackageRepository} from './institutionalReportAdminRepository';
import {isCompleteInstitutionalReportPackage} from './institutionalReportPackageService';
import {accessClassification} from '@/utils/documentGovernance';
import {COMPACT_ANNEX_PROFILE} from '@/utils/institutionalTechnicalBacking';
export async function findCurrentClassifiedReport(sessionToken:string,projectId:string,classification:unknown,deps:Partial<{source:typeof resolveAuthorizedInstitutionalReportSource;repository:()=>AdminInstitutionalReportPackageRepository}>={},review?:DocumentClassificationReview){
 const d={source:resolveAuthorizedInstitutionalReportSource,repository:()=>new AdminInstitutionalReportPackageRepository(),...deps};
 const selected=accessClassification(classification),source=await d.source({sessionToken,projectId,prepareAutomaticProduct:false});
 const packages=await d.repository().list(source.projectId);
 const objectiveMode=isAnalysisObjective(source.project.analysisObjective,source.projectId),dual=source.project.documentGovernance?.module==='Per';
 return packages.filter(item=>item.projectId===source.projectId&&(!objectiveMode||item.objectiveNarrativeEdition===ANALYSIS_OBJECTIVE_NARRATIVE_EDITION)&&!item.generationScope&&item.deliveryContract===(dual?'DUAL_DOCUMENT_V1':'SINGLE_DOCUMENT_V1')&&(!dual||item.annexPrintProfile===COMPACT_ANNEX_PROFILE)&&item.editorialContract==='INSTITUTIONAL_CHAPTERS_V5'&&item.renderingContract===(dual?'DOCTRINAL_EXECUTIVE_8_12_V1':'DECISION_SUMMARY_V2')&&item.documentGovernance?.classification===selected&&(!review||sameClassificationReviewContent(item.documentGovernance?.classificationReview,review))&&item.lineage?.contract?.authorizedSourceFingerprint===source.sourceFingerprint&&isCompleteInstitutionalReportPackage(item)).sort((a,b)=>b.version-a.version)[0]??null;
}
