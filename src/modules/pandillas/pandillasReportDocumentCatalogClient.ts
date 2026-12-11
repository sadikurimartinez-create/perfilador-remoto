import {parseReportDocumentCatalog} from './pandillasReportDocumentCatalogContract';
export async function requestReportDocumentCatalog(projectId:string,version:number,signal:AbortSignal){
 const r=await fetch('/api/pandillas/report-document-catalog',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version})});
 const body=await r.json();if(!r.ok)throw Error('No se pudo comprobar el catálogo de documentos.');if(!body||Object.keys(body).join(',')!=='catalog')throw Error('Catálogo no válido.');return parseReportDocumentCatalog(body.catalog,projectId,version);
}
