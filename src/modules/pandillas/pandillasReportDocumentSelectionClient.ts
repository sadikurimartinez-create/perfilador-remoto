import {parseReportDocumentSelection,parseReportSelectedDocuments,type ReportSelectedDocument} from './pandillasReportDocumentSelectionContract';
export async function requestReportDocumentSelection(projectId:string,version:number,signal:AbortSignal,save?:{expectedRevision:number;documents:ReportSelectedDocument[]}){
 const body=save?{action:'SAVE',projectId,expectedVersion:version,expectedSelectionRevision:save.expectedRevision,documents:parseReportSelectedDocuments(save.documents)}:{action:'READ',projectId,expectedVersion:version};
 const r=await fetch('/api/pandillas/report-document-selection',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const value=await r.json();if(!r.ok)throw Error('No se confirmó la selección. Consulte de nuevo antes de guardar; la operación pudo haberse completado.');
 if(!value||Object.keys(value).join(',')!=='selection')throw Error('Respuesta de selección no válida.');return parseReportDocumentSelection(value.selection,projectId,version);
}
