import 'server-only';
import {createHash} from 'node:crypto';
import {getInstitutionalAdminDb} from './firebaseAdmin';

export const GDELT_BILLING_PROJECT='perfil-remoto';
export const GDELT_MONTHLY_LIMIT_MICROUSD=10_000_000;
// US on-demand list price verified 2026-12-28: USD 6.25/TiB. Reserve at
// USD 7.50/TiB instead; never assume that the shared free tier is available.
export const GDELT_RESERVE_PRICE_MICROUSD_PER_TIB=7_500_000;
export const GDELT_MAX_QUERY_BYTES=1024**4;
const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const queryBinding=(query:any,location:string)=>hash({query:query.query,parameters:[...(query.queryParameters??[])].map(p=>{
  const value=p.parameterValue?.value;
  return p.parameterType?.type==='TIMESTAMP'&&typeof value==='string'&&Number.isFinite(Date.parse(value))
    ?{...p,parameterValue:{...p.parameterValue,value:new Date(value).toISOString()}}:p;
}).sort((a,b)=>a.name.localeCompare(b.name)),location});
export function gdeltCostReservation(bytes:number){
  if(!Number.isSafeInteger(bytes)||bytes<0)throw Error('GDELT_COST_BYTES_INVALID');
  const tib=BigInt(1099511627776);
  return Number((BigInt(bytes)*BigInt(GDELT_RESERVE_PRICE_MICROUSD_PER_TIB)+tib-BigInt(1))/tib);
}
export function gdeltBillingMonth(now=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit'}).formatToParts(now).map(v=>[v.type,v.value]));
  return p.year+'-'+p.month;
}
export class GdeltBudgetError extends Error {
  readonly code:string;
  constructor(code:string){super(code);this.code=code;}
}
type BudgetDeps={db?:any;now?:()=>Date;finishedAt?:Date};
const policyId='gdelt-bigquery-'+GDELT_BILLING_PROJECT;
const checkedJob=(id:string)=>{if(!/^perfilador_gdelt_[a-z0-9_]{1,160}$/.test(id))throw Error('GDELT_BUDGET_JOB_INVALID');};

/** Global across projects and analysts, not a per-run spending allowance.
 * Reservations are kept when the outcome of a POST is uncertain. */
export async function reserveGdeltJob(jobId:string,maximumBytes:number,queryHash:string,deps:BudgetDeps={}){
  checkedJob(jobId);
  const db=deps.db??getInstitutionalAdminDb(),now=(deps.now??(()=>new Date()))(),month=gdeltBillingMonth(now);
  const policy=db.doc('provider_spend_policies/'+policyId),job=db.doc('provider_spend_jobs/'+jobId);
  const [year,m]=month.split('-').map(Number),nextMonth=new Date(Date.UTC(year,m,15)).toISOString().slice(0,7);
  const cost=gdeltCostReservation(maximumBytes);
  return db.runTransaction(async(tx:any)=>{
    const p=(await tx.get(policy)).data(),existing=(await tx.get(job)).data();
    if(!p||p.enabled!==true||p.projectId!==GDELT_BILLING_PROJECT||p.monthlyLimitMicrousd!==GDELT_MONTHLY_LIMIT_MICROUSD||p.reservePriceMicrousdPerTiB!==GDELT_RESERVE_PRICE_MICROUSD_PER_TIB)throw new GdeltBudgetError('MONTHLY_BUDGET_POLICY_REQUIRED');
    if(maximumBytes>Math.min(p.queryCapBytes??GDELT_MAX_QUERY_BYTES,GDELT_MAX_QUERY_BYTES))throw new GdeltBudgetError('MONTHLY_BUDGET_QUERY_CAP_REQUIRED');
    if(existing&&existing.queryHash!==queryHash)throw new GdeltBudgetError('MONTHLY_BUDGET_JOB_BINDING_CHANGED');
    if(existing?.status==='SETTLED')return existing;
    if(existing?.status==='RESERVED'&&existing.month===month){
      if(existing.maximumBytes!==maximumBytes)throw new GdeltBudgetError('MONTHLY_BUDGET_JOB_BINDING_CHANGED');
      return existing;
    }
    // Reserve in the next period too. A job spanning the month boundary must
    // never consume an unreserved new-month allowance. It is released on a
    // same-period completion; cross-period completions are counted in both.
    const periods=[month,nextMonth],paths=periods.map(period=>'provider_spend_months/'+policyId+'-'+period);
    const oldPaths=existing?.status==='RESERVED'?(existing.reservations??[]).map((r:any)=>r.path):[];
    const budgets=new Map<string,any>();
    for(const path of [...new Set<string>([...paths,...oldPaths])])budgets.set(path,(await tx.get(db.doc(path))).data()??{committedMicrousd:0});
    for(const b of budgets.values())if(!Number.isSafeInteger(b.committedMicrousd)||b.committedMicrousd<0)throw new GdeltBudgetError('MONTHLY_BUDGET_STATE_INVALID');
    // Caller has confirmed that this old-period reservation has no BQ job.
    for(const path of oldPaths){const b=budgets.get(path);if(b.committedMicrousd<existing.reservedMicrousd)throw new GdeltBudgetError('MONTHLY_BUDGET_STATE_INVALID');b.committedMicrousd-=existing.reservedMicrousd;}
    for(const path of paths)if(budgets.get(path).committedMicrousd+cost>GDELT_MONTHLY_LIMIT_MICROUSD)throw new GdeltBudgetError('MONTHLY_BUDGET_EXHAUSTED');
    const reservations=periods.map((period,i)=>({month:period,path:paths[i]}));
    const reservation={schema:'GDELT_MONTHLY_RESERVATION_V1',jobId,projectId:GDELT_BILLING_PROJECT,month,reservations,
      queryHash,maximumBytes,reservedMicrousd:cost,chargedMicrousd:null,status:'RESERVED',createdAt:now.toISOString()};
    for(const path of paths)budgets.get(path).committedMicrousd+=cost;
    for(const[path,b]of budgets)tx.set(db.doc(path),{...b,schema:'GDELT_MONTHLY_BUDGET_V1',projectId:GDELT_BILLING_PROJECT,month:path.slice(-7),
      limitMicrousd:GDELT_MONTHLY_LIMIT_MICROUSD,updatedAt:now.toISOString()});
    tx.set(job,reservation);return reservation;
  });
}
async function closeGdeltJob(jobId:string,bytesBilled:number,status:'SETTLED'|'REJECTED',deps:BudgetDeps={}){
  checkedJob(jobId);
  const db=deps.db??getInstitutionalAdminDb(),job=db.doc('provider_spend_jobs/'+jobId),cost=gdeltCostReservation(bytesBilled);
  await db.runTransaction(async(tx:any)=>{
    const current=(await tx.get(job)).data();
    if(!current||current.status==='SETTLED'||current.status==='REJECTED')return;
    if(current.status!=='RESERVED'||bytesBilled>current.maximumBytes||cost>current.reservedMicrousd)throw new GdeltBudgetError('MONTHLY_BUDGET_BILLING_RECEIPT_INVALID');
    const budgets=[];
    for(const r of current.reservations){const ref=db.doc(r.path),budget=(await tx.get(ref)).data();if(!budget||budget.committedMicrousd<current.reservedMicrousd)throw new GdeltBudgetError('MONTHLY_BUDGET_STATE_INVALID');budgets.push({ref,budget,month:r.month});}
    const at=(deps.now??(()=>new Date()))().toISOString();
    const completedMonth=deps.finishedAt?gdeltBillingMonth(deps.finishedAt):null;
    for(const{ref,budget,month}of budgets){
      const charged=status==='REJECTED'?0:month===current.month||completedMonth===null||month===completedMonth?cost:0;
      tx.set(ref,{...budget,committedMicrousd:budget.committedMicrousd-current.reservedMicrousd+charged,updatedAt:at});
    }
    tx.set(job,{...current,status,bytesBilled,chargedMicrousd:cost,settledAt:at,completedMonth});
  });
}
export async function settleGdeltJob(jobId:string,bytesBilled:number,deps:BudgetDeps={}){await closeGdeltJob(jobId,bytesBilled,'SETTLED',deps);}
export async function rejectGdeltJob(jobId:string,deps:BudgetDeps={}){
  // A definite 4xx rejection before job creation bills zero. An uncertain
  // network/5xx response is deliberately NOT released by this function's caller.
  await closeGdeltJob(jobId,0,'REJECTED',deps);
}
type Client={project:string;request:(method:'GET'|'POST',path:string,body?:any)=>Promise<any>};
export function withGdeltMonthlyBudget(client:Client,deps:BudgetDeps={}):Client {
  if(client.project!==GDELT_BILLING_PROJECT)throw new GdeltBudgetError('MONTHLY_BUDGET_PROJECT_NOT_APPROVED');
  return {project:client.project,request:async(method,path,body)=>{
    if(method==='POST'&&!/^\/jobs(?:\?|$)/.test(path))throw new GdeltBudgetError('MONTHLY_BUDGET_ENDPOINT_NOT_APPROVED');
    const paid=method==='POST'&&body?.configuration?.dryRun!==true;
    let jobId:string|null=null;
    if(paid){
      jobId=body?.jobReference?.jobId;checkedJob(String(jobId));
      const maximumBytes=Number(body?.configuration?.query?.maximumBytesBilled);
      if(body?.configuration?.query?.useLegacySql!==false||!Number.isSafeInteger(maximumBytes)||maximumBytes<=0||maximumBytes>GDELT_MAX_QUERY_BYTES)throw new GdeltBudgetError('MONTHLY_BUDGET_QUERY_CAP_REQUIRED');
      const text=String(body?.configuration?.query?.query??''),tables=[...text.matchAll(/`([^`]+)`/g)].map(m=>m[1]);
      if(body.jobReference.projectId!==GDELT_BILLING_PROJECT||tables.length!==1||!['gdelt-bq.gdeltv2.webngrams','gdelt-bq.gdeltv2.gkg_partitioned'].includes(tables[0])||
        !/^\s*(SELECT|WITH)\b/i.test(text)||/;|\b(CREATE|EXPORT|INSERT|UPDATE|DELETE|CALL|EXECUTE)\b|\b(ML|AI)\s*\./i.test(text))throw new GdeltBudgetError('MONTHLY_BUDGET_QUERY_NOT_APPROVED');
      if(body.jobReference.location!=='US')throw new GdeltBudgetError('MONTHLY_BUDGET_REGION_NOT_APPROVED');
      const queryHash=queryBinding(body.configuration.query,body.jobReference.location);
      // A retry that finds an existing immutable job creates no new charge.
      let existing:any=null;try{existing=await client.request('GET','/jobs/'+jobId+'?location=US');}catch(e:any){if(e?.response?.status!==404)throw e;}
      if(existing){
        const q=existing.configuration?.query;
        if(!q||queryBinding(q,existing.jobReference?.location)!==queryHash)throw new GdeltBudgetError('MONTHLY_BUDGET_JOB_BINDING_CHANGED');
        return existing;
      }
      const reservation=await reserveGdeltJob(jobId!,maximumBytes,queryHash,deps);
      if(reservation.status==='SETTLED')throw new GdeltBudgetError('MONTHLY_BUDGET_SETTLED_JOB_NOT_FOUND');
    }
    let response:any;
    try{response=await client.request(method,path,body);}
    catch(e:any){
      if(paid&&jobId&&Number(e?.response?.status)>=400&&Number(e?.response?.status)<500&&e?.response?.status!==409){
        let absent=false;try{await client.request('GET','/jobs/'+jobId+'?location=US');}catch(lookup:any){absent=lookup?.response?.status===404;}
        if(absent)await rejectGdeltJob(jobId,deps);
      }
      throw e;
    }
    if(method==='GET'&&path.startsWith('/jobs/')&&response.status?.state==='DONE'){
      const bytes=response.statistics?.query?.totalBytesBilled,id=response.jobReference?.jobId??path.split('/')[2]?.split('?')[0];
      const end=Number(response.statistics?.endTime);
      if(id&&/^\d+$/.test(String(bytes)))await settleGdeltJob(id,Number(bytes),{...deps,...(Number.isFinite(end)&&end>0?{finishedAt:new Date(end)}:{})});
    }
    return response;
  }};
}
