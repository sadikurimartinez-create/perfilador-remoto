import {reportContextId} from './pandillasReportDraftContract';
import {REPORT_SOURCE_CATALOG,type ReportSourceId} from './pandillasReportPlan';
export const evidenceRunId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
export interface ReportEvidenceView {schemaVersion:'PANDILLAS_REPORT_EVIDENCE_VIEW_V1';projectId:string;draftVersion:number;runId:string;taskIndex:number;
  source:ReportSourceId;status:'ACQUIRED'|'PARTIAL'|'EMPTY'|'UNVERIFIED'|'FAILED';recordedAt:string;reviewStatus:'PENDING_REVIEW';payload:unknown;}
export function parseReportEvidenceView(value:unknown,projectId:string,version:number,runId:string,index:number):ReportEvidenceView {
  const v=value as ReportEvidenceView,keys=['schemaVersion','projectId','draftVersion','runId','taskIndex','source','status','recordedAt','reviewStatus','payload'];
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(key=>Object.hasOwn(v,key))
    ||v.schemaVersion!=='PANDILLAS_REPORT_EVIDENCE_VIEW_V1'||!reportContextId(projectId)||v.projectId!==projectId
    ||!Number.isSafeInteger(version)||version<1||v.draftVersion!==version||!evidenceRunId(runId)||v.runId!==runId
    ||!Number.isSafeInteger(index)||index<0||index>99||v.taskIndex!==index||!REPORT_SOURCE_CATALOG.some(s=>s.id===v.source)
    ||!['ACQUIRED','PARTIAL','EMPTY','UNVERIFIED','FAILED'].includes(v.status)||v.reviewStatus!=='PENDING_REVIEW'
    ||typeof v.recordedAt!=='string'||!Number.isFinite(Date.parse(v.recordedAt))||v.payload===undefined)throw Error('REPORT_EVIDENCE_UNAVAILABLE');
  return structuredClone(v);
}
