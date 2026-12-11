import {reportContextId} from './pandillasReportDraftContract';
import {REPORT_SOURCE_CATALOG,type ReportSourceId} from './pandillasReportPlan';
export const RECEIPT_TASK_STATES=['STARTED','ACQUIRED','PARTIAL','EMPTY','UNVERIFIED','FAILED','NOT_BOUND'] as const;
export type ReceiptTaskState=typeof RECEIPT_TASK_STATES[number];
export interface ReportReceiptSummary {
  runId:string;status:'RUNNING'|'ACQUIRED'|'PARTIAL'|'UNAVAILABLE'|'STOPPED';createdAt:string;updatedAt:string;finishedAt:string|null;
  taskCount:number;completedTasks:number;unrecordedTasks:number;
  sourceStates:Array<{source:ReportSourceId;status:ReceiptTaskState;count:number}>;
  automaticReplayBlocked:true;evidencePersistence:'NOT_STORED_IN_JOURNAL';
}
export interface ReportReceiptsView {schemaVersion:'PANDILLAS_REPORT_RECEIPTS_V1';projectId:string;draftVersion:number;
  receipts:ReportReceiptSummary[];hasMore:boolean;selectionOrder:'BOUNDED_SAMPLE_NOT_LATEST';}
const exact=(v:any,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function parseReportReceiptsView(value:unknown,projectId:string,version:number):ReportReceiptsView {
  const v=value as ReportReceiptsView,fail=():never=>{throw Error('REPORT_RECEIPTS_UNAVAILABLE');};
  if(!exact(v,['schemaVersion','projectId','draftVersion','receipts','hasMore','selectionOrder'])||v.schemaVersion!=='PANDILLAS_REPORT_RECEIPTS_V1'
    ||!reportContextId(projectId)||v.projectId!==projectId||v.draftVersion!==version||!Number.isSafeInteger(version)||version<1
    ||typeof v.hasMore!=='boolean'||v.selectionOrder!=='BOUNDED_SAMPLE_NOT_LATEST'||!Array.isArray(v.receipts)||v.receipts.length>5)return fail();
  const seen=new Set<string>();
  for(const r of v.receipts){
    if(!exact(r,['runId','status','createdAt','updatedAt','finishedAt','taskCount','completedTasks','unrecordedTasks','sourceStates','automaticReplayBlocked','evidencePersistence'])
      ||typeof r.runId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(r.runId)||seen.has(r.runId)
      ||!['RUNNING','ACQUIRED','PARTIAL','UNAVAILABLE','STOPPED'].includes(r.status)||!date(r.createdAt)||!date(r.updatedAt)
      ||(r.status==='RUNNING'?r.finishedAt!==null:!date(r.finishedAt))||r.automaticReplayBlocked!==true||r.evidencePersistence!=='NOT_STORED_IN_JOURNAL'
      ||!Number.isSafeInteger(r.taskCount)||r.taskCount<1||r.taskCount>100||!Number.isSafeInteger(r.completedTasks)||r.completedTasks<0||r.completedTasks>r.taskCount
      ||!Number.isSafeInteger(r.unrecordedTasks)||r.unrecordedTasks<0||!Array.isArray(r.sourceStates)||r.sourceStates.length>84)return fail();
    seen.add(r.runId);const states=new Set<string>();let recorded=0,finished=0;
    for(const state of r.sourceStates){const key=state?.source+':'+state?.status;
      if(!exact(state,['source','status','count'])||!REPORT_SOURCE_CATALOG.some(s=>s.id===state.source)||!RECEIPT_TASK_STATES.includes(state.status)
        ||states.has(key)||!Number.isSafeInteger(state.count)||state.count<1||state.count>100)return fail();
      states.add(key);recorded+=state.count;if(state.status!=='STARTED')finished+=state.count;
    }
    if(recorded+r.unrecordedTasks!==r.taskCount||finished!==r.completedTasks
      ||!['RUNNING','STOPPED'].includes(r.status)&&r.completedTasks!==r.taskCount)return fail();
    const usable=r.sourceStates.filter(s=>['ACQUIRED','PARTIAL','EMPTY'].includes(s.status)).reduce((sum,s)=>sum+s.count,0);
    const fullyAcquired=r.sourceStates.filter(s=>s.status==='ACQUIRED'||s.status==='EMPTY').reduce((sum,s)=>sum+s.count,0);
    if(r.status==='ACQUIRED'&&fullyAcquired!==r.taskCount||r.status==='PARTIAL'&&(!usable||fullyAcquired===r.taskCount)
      ||r.status==='UNAVAILABLE'&&usable>0)return fail();
  }
  return structuredClone(v);
}
