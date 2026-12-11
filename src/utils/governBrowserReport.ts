'use client';
import {prepareGovernedDocument} from './documentGovernanceClient';
import {governDocx,governPdf,loadBrowserDocumentEmblems} from './unifiedReportPresentation';
import {documentVersionId,type DocumentGovernance,type DocumentModule} from './documentGovernance';
export function currentDocumentModule():DocumentModule{
 const path=window.location.pathname;
 return path.includes('mineria')?'Min':path.includes('pandillas')?'Pan':path.includes('inundaciones')?'Inu':/geoint|command/.test(path)?'Geo':'Per';
}
export async function governBrowserReport(blob:Blob,scopeId:string,title:string,module:DocumentModule=currentDocumentModule(),existing?:DocumentGovernance,replaceCover=false){
 if(!scopeId)throw Error('Abre un expediente guardado antes de generar el informe.');
 const governance=existing??await prepareGovernedDocument(scopeId,module),logos=await loadBrowserDocumentEmblems(module,governance.classification),bytes=new Uint8Array(await blob.arrayBuffer());
 const pdf=blob.type==='application/pdf';
 if(!pdf&&blob.type!=='application/vnd.openxmlformats-officedocument.wordprocessingml.document')throw Error('DOCUMENT_FORMAT_INVALID');
 const result=pdf?await governPdf(bytes,governance,title,logos,replaceCover):await governDocx(bytes,governance,title,logos,replaceCover);
 return {blob:new Blob([new Uint8Array(result)],{type:blob.type}),governance,filename:`${documentVersionId(governance)}-${title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').slice(0,70)}.${pdf?'pdf':'docx'}`};
}
export function downloadGovernedReport(result:{blob:Blob;filename:string}){
 const url=URL.createObjectURL(result.blob),a=document.createElement('a');a.href=url;a.download=result.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
