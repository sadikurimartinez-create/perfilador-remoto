'use client';
import {isAnalysisObjective,type AnalysisObjective} from '@/types/analysisObjective';
async function request(projectId:string,method:'GET'|'PUT',body?:unknown,signal?:AbortSignal){
 const response=await fetch(`/api/expedientes/${encodeURIComponent(projectId)}/analysis-objective`,{method,cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000),
  ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Object.assign(Error(response.status===409?'ANALYSIS_OBJECTIVE_VERSION_CONFLICT':'ANALYSIS_OBJECTIVE_NOT_CONFIRMED'),{status:response.status});
 const data=await response.json();if(!Object.prototype.hasOwnProperty.call(data,'objective')||(data.objective!==null&&!isAnalysisObjective(data.objective,projectId)))throw Error('ANALYSIS_OBJECTIVE_RESPONSE_INVALID');
 return data.objective as AnalysisObjective|null;
}
export const readAnalysisObjective=(projectId:string,signal?:AbortSignal)=>request(projectId,'GET',undefined,signal);
export async function saveAnalysisObjective(projectId:string,text:string,expectedVersion:number,signal?:AbortSignal){
 const record=await request(projectId,'PUT',{text,expectedVersion},signal);
 if(!record||record.text!==text.trim()||![expectedVersion,expectedVersion+1].includes(record.version))throw Error('ANALYSIS_OBJECTIVE_RESPONSE_INVALID');
 return record;
}
