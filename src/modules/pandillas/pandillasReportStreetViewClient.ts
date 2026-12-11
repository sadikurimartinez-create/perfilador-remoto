import {reportContextId} from './pandillasReportDraftContract';
import {evidenceRunId,parseReportEvidenceView} from './pandillasReportEvidenceContract';
export interface ReportStreetViewProgress {
 schemaVersion:'PANDILLAS_STREET_VIEW_PROGRESS_V1';status:'READY'|'COMPLETED'|'RECONCILIATION_REQUIRED';parentStatus:string;
 processed:number;totalSamples:number;remainingSamples:number;counts:{analyzed:number;noImagery:number;outsideArea:number;duplicates:number;failed:number};
 batchCount:number;batches:Array<{from:number;end:number}>;omittedBatches:number;batchListLimit:25;canContinue:false;
 executionGate:'ADMITTED_TERRITORY_AND_FRESH_WRITE_REQUIRED';reviewStatus:'PENDING_REVIEW';coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE';
}
const invalid=():never=>{throw Error('No fue posible verificar el avance de Street View.');};
export function parseStreetViewProgress(value:unknown):ReportStreetViewProgress{
 const v=value as ReportStreetViewProgress,count=(n:unknown)=>Number.isSafeInteger(n)&&(n as number)>=0&&(n as number)<=6000;
 if(!v||v.schemaVersion!=='PANDILLAS_STREET_VIEW_PROGRESS_V1'||!['READY','COMPLETED','RECONCILIATION_REQUIRED'].includes(v.status)
  ||!['RUNNING','PARTIAL','ACQUIRED','UNAVAILABLE','STOPPED'].includes(v.parentStatus)||!count(v.processed)||!count(v.totalSamples)||!count(v.remainingSamples)
  ||v.processed+v.remainingSamples!==v.totalSamples||!v.counts||Object.keys(v.counts).length!==5||['analyzed','noImagery','outsideArea','duplicates','failed'].some(k=>!count((v.counts as any)[k]))
  ||Object.values(v.counts).reduce((n,x)=>n+x,0)!==v.processed||!count(v.batchCount)||v.batchCount>v.processed
  ||!Array.isArray(v.batches)||v.batches.length>25||!count(v.omittedBatches)||v.batchCount!==v.batches.length+v.omittedBatches||v.batchListLimit!==25
  ||v.batches.some((b,i)=>!count(b?.from)||!count(b?.end)||b.end<=b.from||b.end-b.from>4||b.end>v.processed||i>0&&v.batches[i-1].end>b.from)
  ||v.canContinue!==false||v.executionGate!=='ADMITTED_TERRITORY_AND_FRESH_WRITE_REQUIRED'||v.reviewStatus!=='PENDING_REVIEW'
  ||v.coverageClaim!=='SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE'||(v.status==='COMPLETED')!==(v.remainingSamples===0))return invalid();
 return v;
}
export async function requestStreetViewReportData(projectId:string,version:number,runId:string,index:number,from:number|null,signal:AbortSignal){
 if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Number.isSafeInteger(index)||index<0||index>99
  ||from!==null&&(!Number.isSafeInteger(from)||from<0||from>=6000))return invalid();
 const response=await fetch('/api/pandillas/report-streetview',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({projectId,expectedVersion:version,runId,taskIndex:index,from})});
 const body=await response.json();if(!response.ok)throw Error(body?.error==='REPORT_EVIDENCE_DENIED'?'No tiene acceso al barrido o a sus custodias.':'No fue posible consultar el barrido guardado.');
 if(!body||Object.keys(body).length!==1)return invalid();
 const view=parseReportEvidenceView(body.evidence,projectId,version,runId,index);if(view.source!=='streetview')return invalid();
 if(from===null)parseStreetViewProgress(view.payload);
 else{const b=view.payload as any;if(b?.schemaVersion!=='PANDILLAS_STREET_VIEW_BATCH_V1'||b.from!==from||!Number.isSafeInteger(b.end)||b.end<=from||b.end-from>4||b.reviewStatus!=='PENDING_REVIEW')return invalid();}
 return view;
}
