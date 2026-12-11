import {reportContextId} from './pandillasReportDraftContract';
export async function requestReportMapDocument(projectId:string,version:number,receiptIds:string[],signal:AbortSignal){
 const invalid=():never=>{throw Error('No fue posible verificar el borrador de láminas.');};
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!Array.isArray(receiptIds)||!receiptIds.length||receiptIds.length>3||new Set(receiptIds).size!==receiptIds.length||receiptIds.some(id=>!/^[a-f0-9]{64}$/.test(id)))return invalid();
 const selected=[...receiptIds].sort(),response=await fetch('/api/pandillas/report-map-document-draft',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version,receiptIds:selected})});
 const body=await response.json();if(!response.ok)throw Error(body?.error==='REPORT_DOCUMENT_DENIED'?'Se requiere GENERATE_REPORT y acceso vigente a las láminas.':body?.error==='REPORT_DOCUMENT_INVALID'?'Revise la selección: hasta tres láminas y 1 MiB de SVG en conjunto.':'No fue posible componer el borrador; revise versión, permisos y admisión de las láminas.');
 const d=body?.draft,c=d?.context;
 if(d?.schemaVersion!=='PANDILLAS_MAP_DOCUMENT_DRAFT_V1'||d.status!=='DRAFT_FOR_REVIEW'||d.projectId!==projectId||d.draftVersion!==version||JSON.stringify(d.receiptIds)!==JSON.stringify(selected)
  ||d.certified!==false||d.published!==false||d.publicationAllowed!==false||c?.schemaVersion!=='PANDILLAS_MAP_DOCUMENT_CONTEXT_V1'||c.projectId!==projectId||c.draftVersion!==version
  ||c.reviewStatus!=='PENDING_REVIEW'||c.publicationAllowed!==false||c.canIncludeInFinalReport!==false||typeof c.renderedText!=='string'||!Array.isArray(c.maps)||c.maps.length!==selected.length
  ||JSON.stringify(c.maps.map((m:any)=>m?.receiptId))!==JSON.stringify(selected)||c.maps.some((m:any)=>m.reviewStatus!=='PENDING_REVIEW'||![m.svgSha256,m.manifestSha256].every(h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)))
  ||d.documentPackage?.certification!==null||d.documentPackage?.canonicalChapters?.CAP_09_ANEXOS_TECNICOS?.contentText!==c.renderedText
  ||!Array.isArray(d.documentPackage?.visuals)||d.documentPackage.visuals.length!==selected.length||d.documentPackage.visuals.some((v:any)=>v?.type!=='MAP'||typeof v.dataUrl!=='string'||!v.dataUrl.startsWith('data:image/svg+xml;base64,')))return invalid();
 return c.renderedText as string;
}
