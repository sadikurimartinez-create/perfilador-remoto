import {reportContextId} from './pandillasReportDraftContract';
export interface ReportPlateReceiptsView{schemaVersion:'PANDILLAS_PLATE_RECEIPTS_V1';projectId:string;draftVersion:number;moreAvailable:boolean;artifactReadEnabled:boolean;publicationAllowed:false;
 items:Array<{receiptId:string;mapId:'territory';status:'DRAFT_REQUIRES_REVIEW';generatedAt:string;svgSha256:string;manifestSha256:string;bytes:number;artifactReadEnabled:boolean;publicationAllowed:false;canInclude:false}>}
const exact=(v:any,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseReportPlateReceipts(value:unknown,projectId:string,version:number):ReportPlateReceiptsView{
 const v=value as ReportPlateReceiptsView,fail=():never=>{throw Error('No fue posible verificar los recibos de láminas.');};
 if(!exact(v,['schemaVersion','projectId','draftVersion','moreAvailable','artifactReadEnabled','publicationAllowed','items'])||v.schemaVersion!=='PANDILLAS_PLATE_RECEIPTS_V1'||v.projectId!==projectId||!reportContextId(projectId)
  ||v.draftVersion!==version||!Number.isSafeInteger(version)||version<1||typeof v.moreAvailable!=='boolean'||typeof v.artifactReadEnabled!=='boolean'||v.publicationAllowed!==false||!Array.isArray(v.items)||v.items.length>25)return fail();
 if(v.items.some(i=>!exact(i,['receiptId','mapId','status','generatedAt','svgSha256','manifestSha256','bytes','artifactReadEnabled','publicationAllowed','canInclude'])
  ||![i.receiptId,i.svgSha256,i.manifestSha256].every(s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s))||i.mapId!=='territory'||i.status!=='DRAFT_REQUIRES_REVIEW'
  ||typeof i.generatedAt!=='string'||!Number.isFinite(Date.parse(i.generatedAt))||!Number.isSafeInteger(i.bytes)||i.bytes<1||i.bytes>2*1024*1024||typeof i.artifactReadEnabled!=='boolean'||i.publicationAllowed!==false||i.canInclude!==false)
  ||new Set(v.items.map(i=>i.receiptId)).size!==v.items.length||v.artifactReadEnabled!==v.items.some(i=>i.artifactReadEnabled))return fail();return v;
}
export async function requestReportPlateReceipts(projectId:string,version:number,signal:AbortSignal){
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)throw Error('Borrador no válido.');
 const r=await fetch('/api/pandillas/report-plate-receipts',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version})});
 const body=await r.json();if(!r.ok)throw Error(body?.error==='REPORT_PLATES_CONFLICT'?'Cambió el borrador, sus referencias o los recibos. Actualice antes de consultar.':body?.error==='REPORT_PLATES_DENIED'?'No hay acceso vigente al proyecto o a alguna custodia.':'No fue posible consultar los recibos de láminas.');
 if(!exact(body,['receipts']))throw Error('Respuesta de recibos no válida.');return parseReportPlateReceipts(body.receipts,projectId,version);
}
