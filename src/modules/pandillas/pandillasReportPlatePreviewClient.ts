import {reportContextId} from './pandillasReportDraftContract';
export async function requestReportPlatePreview(projectId:string,version:number,receiptId:string,svgHash:string,manifestHash:string,signal:AbortSignal){
 const fail=():never=>{throw Error('No fue posible verificar la lámina privada.');};
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||![receiptId,svgHash,manifestHash].every(s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)))return fail();
 const response=await fetch('/api/pandillas/report-plate-artifact',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version,receiptId})});
 if(!response.ok)return fail();
 if(response.headers.get('content-type')?.split(';')[0].trim()!=='image/svg+xml'||response.headers.get('x-artifact-sha256')!==svgHash||response.headers.get('x-manifest-sha256')!==manifestHash
  ||response.headers.get('x-artifact-review-status')!=='DRAFT_REQUIRES_REVIEW'||Number(response.headers.get('content-length'))>2*1024*1024)return fail();
 const bytes=await response.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>2*1024*1024||signal.aborted)return fail();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==svgHash||signal.aborted)return fail();return new Blob([bytes],{type:'image/svg+xml'});
}
