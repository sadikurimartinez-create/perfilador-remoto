import {reportContextId} from './pandillasReportDraftContract';
export const REPORT_UPLOAD_MAX_BYTES=4*1024*1024;
const types={'txt':'text/plain','pdf':'application/pdf','docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'} as const;
export interface ReportDocumentUploadReceipt{status:'DOCUMENT_STORED_PENDING_REVIEW';outcome:'CREATED'|'RECONCILED';projectId:string;draftVersion:number;documentId:string;revision:'v1';sha256:string;bytes:number;format:'TXT'|'PDF'|'DOCX';extractionStatus:'TEXT_EXTRACTED'|'NO_TEXT'|'PARTIAL_TEXT_REVIEW_REQUIRED';analysisPerformed:false;canIncludeInFinalReport:false}
export function reportUploadMime(file:Pick<File,'name'|'size'>){const ext=file.name.split('.').at(-1)?.toLowerCase();if(!ext||!Object.hasOwn(types,ext)||!file.name.trim()||file.name.length>180||/[\\/\u0000-\u001f\u007f]/.test(file.name)||!Number.isSafeInteger(file.size)||file.size<1||file.size>REPORT_UPLOAD_MAX_BYTES)throw Error('Seleccione TXT, DOCX o PDF de hasta 4 MiB.');return types[ext as keyof typeof types];}
export async function uploadReportDocument(projectId:string,version:number,operationId:string,file:File,signal:AbortSignal):Promise<ReportDocumentUploadReceipt>{
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(operationId))throw Error('Borrador no válido.');
 const mimeType=reportUploadMime(file),data=await file.arrayBuffer();
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).map(b=>b.toString(16).padStart(2,'0')).join('');
 if(signal.aborted)throw Error('Carga cancelada.');
 const r=await fetch('/api/pandillas/report-document-upload',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/octet-stream','x-report-upload':encodeURIComponent(JSON.stringify({projectId,expectedVersion:version,operationId,name:file.name,mimeType}))},body:data});
 const body=await r.json();if(!r.ok)throw Error(r.status===413?'El archivo excede el límite de carga.':'No se confirmó la carga. Conserve el archivo y el identificador de operación; no suponga que falló el guardado.');
 const v=body?.receipt as ReportDocumentUploadReceipt;
 if(!body||Object.keys(body).join(',')!=='receipt'||!v||Object.keys(v).sort().join(',')!=='analysisPerformed,bytes,canIncludeInFinalReport,documentId,draftVersion,extractionStatus,format,outcome,projectId,revision,sha256,status'
  ||v.status!=='DOCUMENT_STORED_PENDING_REVIEW'||!['CREATED','RECONCILED'].includes(v.outcome)||v.projectId!==projectId||v.draftVersion!==version||v.revision!=='v1'||!/^[a-f0-9]{64}$/.test(v.documentId)
  ||v.sha256!==hash||v.bytes!==data.byteLength||v.format!==file.name.split('.').at(-1)!.toUpperCase()||!['TEXT_EXTRACTED','NO_TEXT','PARTIAL_TEXT_REVIEW_REQUIRED'].includes(v.extractionStatus)||v.analysisPerformed!==false||v.canIncludeInFinalReport!==false)throw Error('No se pudo verificar el recibo de carga. Conserve el identificador de operación.');
 return v;
}
