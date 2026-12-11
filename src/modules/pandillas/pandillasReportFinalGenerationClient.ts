import {reportContextId} from './pandillasReportDraftContract';
import {decodeReportBoundaryValue} from '@/utils/institutionalReportBoundaryTransport';
import {parseSelectedGenerationRequest,type SelectedGenerationRequest} from './pandillasReportSelectedGenerationContract';
export type FinalReportFormat='DOCX'|'PDF'|'ALL';
export const FINAL_GENERATION_UNCERTAIN='No se pudo confirmar la generación. Revise los paquetes del expediente antes de volver a solicitarla.';
export type GeneratedReportFile={key:string;filename:string;blob:Blob};
const kinds={executiveReport:'EXECUTIVE_REPORT',technicalAnnex:'TECHNICAL_ANNEX',executivePdf:'EXECUTIVE_PDF',technicalAnnexPdf:'TECHNICAL_ANNEX_PDF'} as const;
const mimeDocx='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export async function readBoundedReportJson(response:Response,limit=120*1024*1024){
 if(Number(response.headers.get('content-length'))>limit)throw Error();
 const reader=response.body?.getReader();if(!reader)throw Error();const decoder=new TextDecoder();let size=0,text='';
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>limit){await reader.cancel();throw Error();}text+=decoder.decode(part.value,{stream:true});}return JSON.parse(text+decoder.decode());}
 finally{reader.releaseLock();}
}
export async function requestPandillasSelectedAnalyses(projectId:string,expectedVersion:number,signal:AbortSignal){
 if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error('REPORT_SELECTED_ANALYSES_UNAVAILABLE');
 const response=await fetch(`/api/pandillas/report-selected-generation?${new URLSearchParams({projectId,expectedVersion:String(expectedVersion)})}`,{credentials:'same-origin',cache:'no-store',signal});
 const body=await readBoundedReportJson(response,256*1024);
 if(!response.ok||!body||Object.keys(body).sort().join()!=='analyses,draftVersion,omittedCount,projectId,status'||body.projectId!==projectId||body.draftVersion!==expectedVersion
  ||!['AVAILABLE','BLOCKED'].includes(body.status)||!Number.isSafeInteger(body.omittedCount)||body.omittedCount<0||!Array.isArray(body.analyses)||body.analyses.length>100
  ||body.analyses.some((r:any)=>!r||Object.keys(r).sort().join()!=='id,title'||typeof r.id!=='string'||!r.id.trim()||r.id.trim()!==r.id||r.id.length>1500||typeof r.title!=='string'||!r.title.trim()||r.title.length>160)
  ||new Set(body.analyses.map((r:any)=>r.id)).size!==body.analyses.length||body.status==='BLOCKED'&&(body.analyses.length||body.omittedCount)||signal.aborted)throw Error('REPORT_SELECTED_ANALYSES_UNAVAILABLE');
 return body as {projectId:string;draftVersion:number;status:'AVAILABLE'|'BLOCKED';analyses:Array<{id:string;title:string}>;omittedCount:number};
}
/** Explicit whole-project generation. No draft prose, source selection or approval flags. */
export async function requestPandillasFinalGeneration(projectId:string,expectedVersion:number,format:FinalReportFormat,signal:AbortSignal,selection?:Pick<SelectedGenerationRequest,'reviewedRefs'|'analysisIds'>){
 if(!reportContextId(projectId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1||!['DOCX','PDF','ALL'].includes(format))throw Error('Revise el proyecto y la versión guardada.');
 try{
  const {prepareGovernedDocument}=await import('@/utils/documentGovernanceClient');
  const governance=await prepareGovernedDocument(projectId,'Pan');
  const selected=selection?parseSelectedGenerationRequest({projectId,expectedVersion,format,...selection}):null;
  const scope=selected?'SELECTED_EXISTING_FINAL_INPUTS_ONLY':'AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS';
  const response=await fetch(selected?'/api/pandillas/report-selected-generation':'/api/institutional/reports',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},
   body:JSON.stringify(selected?{...selected,documentRequestId:governance.requestId}:{operation:'GENERATE',input:{projectId,expectedVersion,format,contract:'PANDILLAS_PROJECT_DOCUMENT_GENERATION_V1',documentRequestId:governance.requestId}})});
  const body=await readBoundedReportJson(response);
  if(response.status===409&&body?.error==='REPORT_INSTITUTIONAL_INPUT_NOT_READY'&&body.scope===scope&&body.artifactsGenerated===false)
   return {status:'BLOCKED' as const};
  if(!response.ok||!body||Object.keys(body).sort().join()!=='artifacts,draftVersion,manifest,scope'||body.scope!==scope||body.draftVersion!==expectedVersion)throw Error();
  const manifest=body.manifest;
  if(!manifest||manifest.projectId!==projectId||!reportContextId(manifest.packageId)||manifest.state!=='GENERATED'||!Number.isSafeInteger(manifest.version)||manifest.version<1||!manifest.artifacts)throw Error();
  if(selected?(manifest.generationScope?.kind!==scope||manifest.generationScope.draftVersion!==expectedVersion||! /^[a-f0-9]{64}$/.test(manifest.generationScope.contentFingerprint)||!/^sha256:[a-f0-9]{64}$/.test(manifest.generationScope.originalSourceFingerprint)):manifest.generationScope!==undefined)throw Error();
  if(format!=='DOCX'&&(manifest.formatContract!=='DOCX_PDF'||manifest.pdfParity?.status!=='PASS'
   ||JSON.stringify(manifest.pdfParity.sourceDocxHashes)!==JSON.stringify([manifest.artifacts.executiveReport?.sha256,manifest.artifacts.technicalAnnex?.sha256])
   ||![manifest.artifacts.executiveReport?.sha256,manifest.artifacts.technicalAnnex?.sha256].every(hash=>typeof hash==='string'&&/^sha256:[a-f0-9]{64}$/.test(hash))))throw Error();
  const expected=format==='DOCX'?['executiveReport','technicalAnnex']:format==='PDF'?['executivePdf','technicalAnnexPdf']:Object.keys(kinds);
  if(!body.artifacts||Object.keys(body.artifacts).sort().join()!==[...expected].sort().join())throw Error();
  const files:GeneratedReportFile[]=[];
  for(const key of expected){
   const artifact=manifest.artifacts[key],encoded=body.artifacts[key],pdf=key.endsWith('Pdf'),mime=pdf?'application/pdf':mimeDocx;
   if(!artifact||artifact.kind!==kinds[key as keyof typeof kinds]||artifact.state!=='STORED'||typeof artifact.filename!=='string'||! /^[^\\/\x00-\x1f\x7f<>:"|?*]{1,180}$/.test(artifact.filename)
    ||!artifact.filename.toLowerCase().endsWith(pdf?'.pdf':'.docx')||!/^sha256:[a-f0-9]{64}$/.test(artifact.sha256)||!Number.isSafeInteger(artifact.sizeBytes)||artifact.sizeBytes<1||artifact.sizeBytes>20*1024*1024
    ||!encoded||Object.keys(encoded).sort().join()!=='$blobBase64,type'||encoded.type!==mime)throw Error();
   const blob=decodeReportBoundaryValue(encoded);if(!(blob instanceof Blob)||blob.type!==mime||blob.size!==artifact.sizeBytes)throw Error();
   const bytes=await blob.arrayBuffer(),hash='sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
   const signature=new Uint8Array(bytes),signatureValid=pdf?String.fromCharCode(...signature.slice(0,5))==='%PDF-':signature[0]===80&&signature[1]===75;
   if(hash!==artifact.sha256||!signatureValid)throw Error();
   files.push({key,filename:artifact.filename,blob});
  }
  if(new Set(files.map(file=>file.filename)).size!==files.length)throw Error();
  if(signal.aborted)throw Error();
  return {status:'GENERATED' as const,packageId:manifest.packageId as string,files};
 }catch{throw Error(FINAL_GENERATION_UNCERTAIN);}
}
