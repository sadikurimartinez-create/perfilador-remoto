import type {SweepCircle} from './streetViewSweepPlan';
export type StreetViewSweepCheckpoint = {
 plan: any; continuation: string | null; receipt?: string; processed: number;
 counts: {analyzed:number;noImagery:number;outsideArea:number;duplicates:number;failed:number};
 observations:any[]; unobservedSamples:any[]; initialStatus?:string;
};
export const STREET_VIEW_REQUEST_TIMEOUT_MS = 110000;
/** Signed continuations preserve completed samples when a request is paused or interrupted. */
export async function runStreetViewCircleSweep(projectId:string,circle:SweepCircle|null,options:{signal?:AbortSignal;onProgress?:(processed:number,total:number)=>void;perfiladorSector?:number;
 resume?:StreetViewSweepCheckpoint;onCheckpoint?:(state:StreetViewSweepCheckpoint)=>void}={}){
 const call=async(body:unknown)=>{
  const timeout=AbortSignal.timeout(STREET_VIEW_REQUEST_TIMEOUT_MS);
  const signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
  const response=await fetch('/api/streetview/sweep',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  if(!response.ok)throw new Error('STREET_VIEW_SWEEP_REQUEST_FAILED');return response.json();
 };
 let state:StreetViewSweepCheckpoint;
 if(options.resume)state={...options.resume,counts:{...options.resume.counts},observations:[...options.resume.observations],unobservedSamples:[...options.resume.unobservedSamples]};
 else {
  const initial=await call({projectId,circle,perfiladorSector:options.perfiladorSector});
  state={plan:initial.plan,continuation:initial.continuation,receipt:initial.receipt,processed:0,counts:{analyzed:0,noImagery:0,outsideArea:0,duplicates:0,failed:0},observations:[],unobservedSamples:[],initialStatus:initial.status};
 }
 const checkpoint=()=>{options.onCheckpoint?.({...state,counts:{...state.counts},observations:[...state.observations],unobservedSamples:[...state.unobservedSamples]});};
 checkpoint();options.onProgress?.(state.processed,state.plan.totalSamples);
 while(state.continuation){
  let batch;
  try {
   if(options.signal?.aborted)throw new Error('STREET_VIEW_SWEEP_PAUSED');
   batch=await call({projectId,continuation:state.continuation});
   if(!Number.isInteger(batch.processed)||batch.processed<=state.processed||!Array.isArray(batch.results))throw new Error('STREET_VIEW_SWEEP_NO_PROGRESS');
  }
  catch {return {...state,status:'INTERRUPTED',reviewStatus:'PENDING_REVIEW',coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE',isAiGenerated:false};}
  state.counts=batch.counts;state.processed=batch.processed;
  state.receipt=batch.receipt??state.receipt;
  for(const result of batch.results){if(result.status==='ANALYZED')state.observations.push(result);else if(result.status!=='DUPLICATE')state.unobservedSamples.push(result);}
  state.continuation=batch.continuation;checkpoint();
  options.onProgress?.(state.processed,batch.totalSamples);
 }
 return {...state,status:state.initialStatus==='NO_ROADS'?'NO_ROADS':state.counts.failed||state.counts.noImagery||state.counts.outsideArea?'PARTIAL':'COMPLETED',reviewStatus:'PENDING_REVIEW',coverageClaim:'SAMPLED_ROADS_ONLY_NOT_CONTINUOUS_VISUAL_COVERAGE',isAiGenerated:false};
}
