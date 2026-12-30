import {institutionalReportFailure} from './institutionalReportFailure';
function binaryBase64(bytes:Uint8Array):string {
 if(bytes.byteLength>20*1024*1024)throw new Error('REPORT_BOUNDARY_BINARY_LIMIT');
 const chunks:string[]=[];for(let offset=0;offset<bytes.length;offset+=32768)chunks.push(String.fromCharCode(...bytes.subarray(offset,offset+32768)));return btoa(chunks.join(''));
}
export async function encodeReportBoundaryValue(value: any): Promise<any> {
  if (value instanceof Blob) return { $blobBase64: binaryBase64(new Uint8Array(await value.arrayBuffer())), type: value.type };
  if (value instanceof ArrayBuffer) return { $binaryBase64: binaryBase64(new Uint8Array(value)) };
  if (ArrayBuffer.isView(value)) return { $binaryBase64: binaryBase64(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)) };
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return Promise.all(value.map(encodeReportBoundaryValue));
  if (value && typeof value === "object") {
    const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await encodeReportBoundaryValue(item)]));
    return Object.fromEntries(entries);
  }
  return value;
}
export function decodeReportBoundaryValue(value: any): any {
  if(value && typeof value==='object' && ('$binaryBase64' in value || '$blobBase64' in value)) {
    const data=value.$binaryBase64??value.$blobBase64;
    if(typeof data!=='string' || data.length>4*Math.ceil(20*1024*1024/3) || data.length%4!==0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw new Error('REPORT_BOUNDARY_BINARY_INVALID');
    let raw:string;try{raw=atob(data);}catch{throw new Error('REPORT_BOUNDARY_BINARY_INVALID');}
    if(btoa(raw)!==data)throw new Error('REPORT_BOUNDARY_BINARY_INVALID');if(raw.length>20*1024*1024)throw new Error('REPORT_BOUNDARY_BINARY_LIMIT');
    const bytes=Uint8Array.from(raw,character=>character.charCodeAt(0));return '$blobBase64' in value ? new Blob([bytes],{type:typeof value.type==='string'?value.type:''}) : bytes;
  }
  if (value && typeof value === "object" && ("$binary" in value || "$blob" in value)) {
    const data = value.$binary ?? value.$blob;
    if (!Array.isArray(data) || data.length > 20 * 1024 * 1024 || data.some(byte => !Number.isInteger(byte) || byte < 0 || byte > 255)) throw new Error("REPORT_BOUNDARY_BINARY_INVALID");
    const bytes = Uint8Array.from(data);
    return "$blob" in value ? new Blob([bytes], { type: typeof value.type === "string" ? value.type : "" }) : bytes;
  }
  if (Array.isArray(value)) return value.map(decodeReportBoundaryValue);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeReportBoundaryValue(item)]));
  return value;
}
export async function invokeInstitutionalReportBoundary(operation: string, input: unknown) {
  let assertGenerationScope=()=>{};
  if(operation==='GENERATE'&&typeof window!=='undefined'){
    const {clientReportScope,chooseAiDocumentClassification}=await import('./documentClassificationClient');
    const {requiresAiDocumentClassification,sameClassificationReviewContent}=await import('./documentClassificationReview');
    const expectedScope=clientReportScope();assertGenerationScope=()=>{if(clientReportScope()!==expectedScope)throw Error('Cambió la sesión o el expediente. Se canceló la descarga del informe.');};
    const value=input as {projectId:string;contract?:string;documentRequestId?:string};
    if(!value.documentRequestId){
      const {prepareGovernedDocument,chooseDocumentClassification}=await import('./documentGovernanceClient');
      const reportModule=value.contract==='PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1'?'Pan':/geoint|command/.test(window.location.pathname)?'Geo':window.location.pathname.includes('inundaciones')?'Inu':'Per';
      const choice=requiresAiDocumentClassification(reportModule)?await chooseAiDocumentClassification(value.projectId,reportModule):null;
      const classification=choice?.classification??await chooseDocumentClassification();assertGenerationScope();
      if(value.contract==='SERVER_DOCUMENT_GENERATION_V1'&&choice){
        let response:Response;
        try{response=await fetch('/api/institutional/reports/reuse',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:value.projectId,classification,module:reportModule,classificationDecisionId:choice.decisionId}),signal:AbortSignal.timeout(190000)});}catch(error){if((error as any)?.name==='TimeoutError')throw institutionalReportFailure('REPORT_REUSE_TIMEOUT',503);throw error;}
        if(!response.ok)throw Error(response.status===401?'Tu sesión terminó. Inicia sesión para descargar el informe.':'No fue posible comprobar el informe guardado. Vuelve a intentar.');
        const result=await response.json();assertGenerationScope();
        if(result.manifest){const {isCompleteInstitutionalReportPackage}=await import('@/services/institutionalReportPackageService');if(result.manifest.projectId!==value.projectId||result.manifest.documentGovernance?.classification!==classification||!sameClassificationReviewContent(result.manifest.documentGovernance?.classificationReview,choice.review)||!isCompleteInstitutionalReportPackage(result.manifest))throw Error('REPORT_REUSE_IDENTITY_CONFLICT');return {manifest:result.manifest,downloadStrategy:'STORED_PACKAGE',reused:true};}
      }
      const governance=await prepareGovernedDocument(value.projectId,reportModule,classification,choice?.decisionId);assertGenerationScope();input={...value,documentRequestId:governance.requestId};
    }
  }
  const body = JSON.stringify({ operation, input: await encodeReportBoundaryValue(input) });
  if (new TextEncoder().encode(body).byteLength > 64 * 1024 * 1024) throw new Error("REPORT_BOUNDARY_PAYLOAD_LIMIT");
  const response = await fetch("/api/institutional/reports", { method: "POST", credentials: "same-origin",
    cache: "no-store", headers: { "Content-Type": "application/json" }, body });
  assertGenerationScope();
  if (!response.ok){const failure=await response.json().catch(()=>({}));const code=failure.error&&failure.error!=='REPORT_BOUNDARY_DENIED'?failure.error:response.headers.get('X-Report-Error-Code')||'REPORT_BOUNDARY_DENIED';throw institutionalReportFailure(typeof code==='string'?code:'REPORT_BOUNDARY_DENIED',response.status,response.headers.get('X-Report-Correlation-Id')??undefined,failure.fields);}
  const result=decodeReportBoundaryValue(await response.json());assertGenerationScope();
  if(operation==='GENERATE'&&result?.downloadStrategy==='STORED_PACKAGE'){
    const request=input as {projectId:string;format?:string},manifest=result.manifest;
    if(!manifest||manifest.projectId!==request.projectId||typeof manifest.packageId!=='string'||!manifest.packageId)throw Error('REPORT_PACKAGE_IDENTITY_CONFLICT');
    const {isCompleteInstitutionalReportPackage}=await import('@/services/institutionalReportPackageService');
    if(!isCompleteInstitutionalReportPackage(manifest))throw Error('REPORT_PACKAGE_COMPLETE_PRODUCT_REQUIRED');
    return result;
  }
  return result;
}
