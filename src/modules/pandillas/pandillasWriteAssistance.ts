/** Local UI coordinator only. Authentication, mandate and grants remain server decisions. */
export const CAT148_MANDATE='2a97af76-b951-4eca-831d-bb592d27109d';
export const CAT148_BASIS='CAT148:sha256:bfb28f5d0a36af3f90c0db60fddcb890e17942268f3d72177684cf0d42cb279f';
export const CAT148_FOLIO='15/10/26-01';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export type AssistanceSelection={contextId:string;tabId:string;selectionRevision:number};
export type AssistanceSeed={selection:AssistanceSelection}|{approvalReference:string;startedAt:number};
export type AssistanceState={phase:'READY'|'BUSY'|'PROPOSED'|'APPROVED'|'PREPARED'|'ENROLLED'|'APPLIED'|'STOPPED'|'UNCERTAIN'|'CLOSED';
 approvalReference?:string;eventReference?:string;operationReference?:string;startedAt?:number;code?:string};
export function assistanceFragment(seed:AssistanceSeed):string {
 return new URLSearchParams('selection' in seed?{contextId:seed.selection.contextId,tabId:seed.selection.tabId,selectionRevision:String(seed.selection.selectionRevision)}:
  {approvalReference:seed.approvalReference,startedAt:String(seed.startedAt)}).toString();
}
export function parseAssistanceFragment(fragment:string):AssistanceSeed|null {
 const p=new URLSearchParams(fragment.replace(/^#/,'')),keys=[...p.keys()];
 if(keys.length===3&&keys.every(k=>['contextId','tabId','selectionRevision'].includes(k))&&new Set(keys).size===3
  &&uuid(p.get('contextId'))&&uuid(p.get('tabId'))&&/^[1-9][0-9]*$/.test(p.get('selectionRevision')??'')&&Number.isSafeInteger(Number(p.get('selectionRevision'))))
  return {selection:{contextId:p.get('contextId')!,tabId:p.get('tabId')!,selectionRevision:Number(p.get('selectionRevision'))}};
 if(keys.length===2&&keys.every(k=>['approvalReference','startedAt'].includes(k))&&new Set(keys).size===2&&uuid(p.get('approvalReference'))
  &&/^[0-9]+$/.test(p.get('startedAt')??'')&&Number.isSafeInteger(Number(p.get('startedAt'))))return {approvalReference:p.get('approvalReference')!,startedAt:Number(p.get('startedAt'))};
 return null;
}
const errors=['WRITE_ADMIN_BLOCKED','WRITE_SESSION_REJECTED','WRITE_READ_DENIED','WRITE_SCOPE_STALE','WRITE_OPERATION_REJECTED','DEPENDENCY_UNAVAILABLE','ORIGIN_REJECTED','INVALID_REQUEST'];
export function createWriteAssistance(seed:AssistanceSeed,deps:{request:(body:Record<string,unknown>,signal:AbortSignal)=>Promise<{status:number;body:unknown}>;
 now:()=>number;notify:(state:AssistanceState)=>void}) {
 let state:AssistanceState='selection' in seed?{phase:'READY'}:{phase:'APPROVED',approvalReference:seed.approvalReference,startedAt:seed.startedAt};
 let busy=false,closed=false;const controller=new AbortController();
 const publish=(next:AssistanceState)=>{if(!closed){state=next;deps.notify({...state});}};
 const current=()=>({...state});
 const timely=()=>state.startedAt===undefined||Number.isSafeInteger(state.startedAt)&&state.startedAt<=deps.now()&&deps.now()-state.startedAt<300000;
 const run=async(operation:'CAPTURE'|'APPROVE'|'PREPARE_EXECUTION'|'EXECUTE',allowed:AssistanceState['phase'],body:Record<string,unknown>)=>{
  if(closed||busy||state.phase!==allowed)return;
  if(!timely()){publish({...state,phase:'STOPPED',code:'LOCAL_WINDOW_EXPIRED'});return;}
  busy=true;const previous=state;
  const startedAt=operation==='CAPTURE'?deps.now():state.startedAt;
  publish({...state,startedAt,phase:'BUSY'});
  try{
   const response=await deps.request({operation,...body},controller.signal);if(closed)return;
   const b=response.body as Record<string,unknown>|null;
   if(!b||typeof b!=='object'||Array.isArray(b))throw Error('unrecognized');
   if(response.status!==200){publish({...previous,startedAt,phase:'STOPPED',code:typeof b.status==='string'&&errors.includes(b.status)?b.status:'REQUEST_REJECTED'});return;}
   if(operation==='CAPTURE'&&b.status==='PROPOSED'&&uuid(b.approvalReference))publish({phase:'PROPOSED',approvalReference:b.approvalReference,startedAt});
   else if(operation==='APPROVE'&&b.status==='APPROVED'&&b.approvalReference===previous.approvalReference)publish({...previous,phase:'APPROVED'});
   else if(operation==='PREPARE_EXECUTION'&&b.status==='PREPARED'&&uuid(b.eventReference))publish({...previous,phase:'PREPARED',eventReference:b.eventReference});
   else if(operation==='EXECUTE'&&['APPLIED','ALREADY_APPLIED','UNCHANGED'].includes(String(b.status)))publish({...previous,phase:'APPLIED',code:String(b.status)});
   else throw Error('unrecognized');
  }catch{publish({...previous,startedAt,phase:'UNCERTAIN',code:'RECONCILIATION_REQUIRED'});}finally{busy=false;}
 };
 return {current,
  capture:()=>run('CAPTURE','READY','selection' in seed?{contextId:seed.selection.contextId,tabId:seed.selection.tabId,expectedRevision:seed.selection.selectionRevision}:{}),
  approve:(confirmed:boolean)=>confirmed?run('APPROVE','PROPOSED',{approvalReference:state.approvalReference,mandateReference:CAT148_MANDATE,folio:CAT148_FOLIO+':'+state.approvalReference,basisReference:CAT148_BASIS}):Promise.resolve(),
  prepare:()=>run('PREPARE_EXECUTION','APPROVED',{approvalReference:state.approvalReference,mandateReference:CAT148_MANDATE}),
  preparation:()=>state.phase==='PREPARED'?{format:'CAT148_PREPARATION_V1',approvalReference:state.approvalReference,eventReference:state.eventReference,mandateReference:CAT148_MANDATE}:null,
  /** Local file consistency check only: this unsigned receipt is not a server authorization. */
  acceptEnrollment:(receipt:unknown)=>{
   if(closed||busy||state.phase!=='PREPARED'||!timely())return false;
   const r=receipt as Record<string,unknown>|null;
   const fields=['event','observedAtUtc','procedure','status','WRITE_GRANTED','COMPENSATIONS','MASTER_REVALIDATED_BY_SQL','operationReference','DATABASE_WRITES','approvalReference','eventReference'];
   if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).some(k=>!fields.includes(k))||r.procedure!=='CAT148_COMPENSATION_ENROLLMENT_V1'||r.status!=='ENROLLED_VERIFIED'
    ||r.approvalReference!==state.approvalReference||r.eventReference!==state.eventReference||!uuid(r.operationReference)||r.WRITE_GRANTED!==false||r.COMPENSATIONS!==0||r.DATABASE_WRITES!==1)return false;
   publish({...state,phase:'ENROLLED',operationReference:r.operationReference});return true;
  },
  execute:(confirmed:boolean)=>confirmed?run('EXECUTE','ENROLLED',{approvalReference:state.approvalReference,mandateReference:CAT148_MANDATE}):Promise.resolve(),
  close:()=>{closed=true;controller.abort();state={...state,phase:'CLOSED'};},
 };
}
