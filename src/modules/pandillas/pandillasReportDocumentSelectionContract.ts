import {reportContextId} from './pandillasReportDraftContract';
export interface ReportSelectedDocument{documentId:string;revision:string;sha256:string}
export interface ReportDocumentSelectionView{schemaVersion:'PANDILLAS_DOCUMENT_SELECTION_VIEW_V1';projectId:string;draftVersion:number;selectionRevision:number;matchesDraft:boolean;documents:ReportSelectedDocument[];analysisPerformed:false}
export function parseReportSelectedDocuments(value:unknown):ReportSelectedDocument[]{
 if(!Array.isArray(value)||value.length>5||value.some(v=>!v||Object.keys(v).sort().join(',')!=='documentId,revision,sha256'||!reportContextId(v.documentId)||!reportContextId(v.revision)||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256))||new Set(value.map(v=>v.documentId)).size!==value.length)throw Error('REPORT_FILE_SELECTION_INVALID');
 return value.map(v=>({...v})).sort((a,b)=>a.documentId.localeCompare(b.documentId));
}
export function parseReportDocumentSelection(value:unknown,projectId:string,version:number):ReportDocumentSelectionView{
 const v=value as ReportDocumentSelectionView;
 if(!v||Object.keys(v).sort().join(',')!=='analysisPerformed,documents,draftVersion,matchesDraft,projectId,schemaVersion,selectionRevision'||v.schemaVersion!=='PANDILLAS_DOCUMENT_SELECTION_VIEW_V1'||v.projectId!==projectId||!reportContextId(projectId)||v.draftVersion!==version||!Number.isSafeInteger(version)||version<1||!Number.isSafeInteger(v.selectionRevision)||v.selectionRevision<0||typeof v.matchesDraft!=='boolean'||v.analysisPerformed!==false||!v.matchesDraft&&v.documents?.length)throw Error('REPORT_FILE_SELECTION_INVALID');
 return {...v,documents:parseReportSelectedDocuments(v.documents)};
}
