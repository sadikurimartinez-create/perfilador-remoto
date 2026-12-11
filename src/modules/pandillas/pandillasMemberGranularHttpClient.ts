import type {MemberHttpIntent} from '../../services/pandillasMemberGranularHttpBoundary';
import type {MemberAdapterResult} from '../../services/pandillasMemberGranularAdapter';
export type MemberDraftInput=Omit<MemberHttpIntent,'operation'|'operationId'|'changes'> & {draft:Record<string,unknown>;prior?:Record<string,unknown>};
export type MemberMutationState={state:'LOCAL'|'PENDING'|'REJECTED'|'CONFLICT'|'UNCERTAIN'|'CANCELLED'|'CONFIRMED_SYNTHETIC';code?:string};
const path='/api/pandillas/dossier/member-mutations';
const safe=(x:unknown)=>typeof x==='string'&&/^[A-Z0-9_]{1,100}$/.test(x)?x:'DEPENDENCY_UNAVAILABLE';
/** Presentation/transport only: canonical identities, authorization and persistence remain server-owned. */
export function createMemberGranularHttpClient(options:{fetcher?:typeof fetch;isCurrent():boolean;status(value:MemberMutationState):void;operationId?:()=>string}){
  let pending=false,closed=false,controller:AbortController|undefined;
  let attempt:{key:string;input:MemberHttpIntent}|undefined,uncertain=false,confirmed='';
  const current=()=>!closed&&options.isCurrent();
  const emit=(value:MemberMutationState)=>{if(current())options.status(value);};
  async function send(input:MemberHttpIntent,csrf:string){
    const response=await(options.fetcher??fetch)(path,{method:'POST',credentials:'same-origin',signal:controller!.signal,
      headers:{'Content-Type':'application/json','x-organization-csrf':csrf},body:JSON.stringify(input)});
    if(!current()||controller!.signal.aborted)return;
    const result=await response.json() as MemberAdapterResult & {error?:string};
    if(!current()||controller!.signal.aborted)return;
    if(!response.ok){emit({state:'REJECTED',code:safe(result.error)});return;}
    if(result.status==='UNCERTAIN'&&result.code==='RECONCILIATION_REQUIRED'){uncertain=true;emit({state:'UNCERTAIN',code:result.code});return;}
    if(result.status==='REJECTED'){emit({state:['VERSION_STALE','CAS_REJECTED','RECONCILIATION_CONFLICT'].includes(result.code)?'CONFLICT':'REJECTED',code:safe(result.code)});return;}
    const r=result.status==='CONFIRMED_SYNTHETIC'?result.receipt:undefined;
    if(!r||r.schema!=='PANDILLAS_MEMBER_RECEIPT_V1'||r.environment!=='SYNTHETIC_ONLY'||r.policy!=='PANDILLAS_MEMBER_GRANULAR_V1'
      ||r.operationId!==input.operationId||r.permission!==(input.intent==='CREATE'?'PANDILLAS.MEMBER.CREATE':'PANDILLAS.MEMBER.UPDATE')
      ||!/^[-A-Za-z0-9_]{1,1500}$/.test(r.scope?.memberIdentityId)||!['key','payloadDigest','beforeDigest','afterDigest'].every(k=>/^[a-f0-9]{64}$/.test(String(r[k as keyof typeof r])))
      ||r.scope.gangId!==input.gangId||r.scope.custodyProjectId!==input.custodyProjectId||r.scope.contextId!==input.contextId||r.scope.tabId!==input.tabId
      ||r.scope.selectionRevision!==input.selectionRevision||r.scope.generation!==input.generation||r.beforeVersion.strategy!=='LEGACY_UPDATED_AT'
      ||r.beforeVersion.updatedAt!==input.expectedUpdatedAt||r.afterVersion.strategy!=='LEGACY_UPDATED_AT'||r.afterVersion.updatedAt===null
      ||!Number.isFinite(r.afterVersion.updatedAt)||r.afterVersion.updatedAt<=(input.expectedUpdatedAt??-1)){emit({state:'REJECTED',code:'INVALID_RESPONSE'});return;}
    uncertain=false;confirmed=attempt!.key;emit({state:'CONFIRMED_SYNTHETIC'});
  }
  async function csrf(){const response=await(options.fetcher??fetch)(path+'/csrf',{credentials:'same-origin',signal:controller!.signal});
    const value=await response.json();if(!response.ok||value.environment!=='SYNTHETIC_TEST_ONLY'||typeof value.csrf!=='string'||!Array.isArray(value.fields)
      ||!value.fields.length||value.fields.length>30||new Set(value.fields).size!==value.fields.length||!value.fields.every((k:unknown)=>typeof k==='string'&&/^[A-Za-zñÑ]{1,60}$/.test(k)))throw Error('GRANULAR_DISABLED');
    return value as {csrf:string;fields:string[]};}
  return {
    cancel(){if(current()&&pending)emit({state:'CANCELLED'});closed=true;controller?.abort();},
    async submit(draft:MemberDraftInput){
      if(!current()||pending)return;
      if(uncertain){emit({state:'UNCERTAIN',code:'RECONCILIATION_REQUIRED'});return;}
      pending=true;controller=new AbortController();emit({state:'PENDING'});
      try{draft=JSON.parse(JSON.stringify(draft)) as MemberDraftInput;const configuration=await csrf();if(!current()||controller.signal.aborted)return;
        const prior=draft.prior??{},changes:Record<string,string|number>={};
        for(const k of Object.keys(draft.draft).sort()){
          const v=draft.draft[k];if(v===undefined||JSON.stringify(v)===JSON.stringify(prior[k]))continue;
          if(!configuration.fields.includes(k)){if(draft.intent==='CREATE'&&(v===''||v===null))continue;emit({state:'REJECTED',code:'PROTECTED_FIELDS_REQUIRE_SEPARATE_FLOW'});return;}
          if(!(typeof v==='string'||typeof v==='number'&&Number.isFinite(v))){emit({state:'REJECTED',code:'INVALID_REQUEST'});return;}changes[k]=v;
        }
        if(!Object.keys(changes).length){emit({state:'LOCAL',code:'NO_CHANGES'});return;}
        const {draft:ignored,prior:ignoredPrior,...hints}=draft;const key=JSON.stringify({...hints,changes});
        if(key===confirmed){emit({state:'CONFIRMED_SYNTHETIC'});return;}
        if(!attempt||attempt.key!==key)attempt={key,input:{...hints,changes,operation:hints.intent,operationId:(options.operationId??(()=>crypto.randomUUID()))()}};
        await send(attempt.input,configuration.csrf);
      }catch{if(current()&&!controller.signal.aborted)emit({state:'REJECTED',code:'DEPENDENCY_UNAVAILABLE'});}finally{pending=false;}
    },
    async reconcile(){if(!current()||pending||!uncertain||!attempt)return;pending=true;controller=new AbortController();emit({state:'PENDING'});
      try{const configuration=await csrf();if(current()&&!controller.signal.aborted)await send({...attempt.input,operation:'RECONCILE'},configuration.csrf);
      }catch{if(current()&&!controller.signal.aborted)emit({state:'UNCERTAIN',code:'RECONCILIATION_REQUIRED'});}finally{pending=false;}}
  };
}
