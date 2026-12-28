jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('../src/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn()}));
import {gdeltBillingMonth,gdeltCostReservation,reserveGdeltJob,settleGdeltJob,rejectGdeltJob,withGdeltMonthlyBudget,GDELT_MONTHLY_LIMIT_MICROUSD,GDELT_RESERVE_PRICE_MICROUSD_PER_TIB} from '../src/lib/gdeltMonthlyBudget';
const now=()=>new Date('2026-12-28T02:00:00Z'),gib=1024**3,max=45*gib;
const policy='provider_spend_policies/gdelt-bigquery-perfil-remoto';
const period=(month:string)=>'provider_spend_months/gdelt-bigquery-perfil-remoto-'+month;
const clone=(v:any)=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function database(){
  const rows=new Map<string,any>([[policy,{enabled:true,projectId:'perfil-remoto',monthlyLimitMicrousd:GDELT_MONTHLY_LIMIT_MICROUSD,reservePriceMicrousdPerTiB:GDELT_RESERVE_PRICE_MICROUSD_PER_TIB}]]);
  let tail=Promise.resolve();
  const db={doc:(path:string)=>({path}),runTransaction:async(fn:any)=>{
    const before=tail;let release!:()=>void;tail=new Promise(r=>{release=r;});await before;
    try{const writes:any[]=[];const result=await fn({get:async(ref:any)=>({data:()=>clone(rows.get(ref.path))}),set:(ref:any,value:any)=>writes.push([ref.path,clone(value)])});writes.forEach(([p,v])=>rows.set(p,v));return result;}
    finally{release();}
  }};
  return {db,rows,deps:{db,now}};
}
const job=(n:number)=>'perfilador_gdelt_fixture_'+n;
test('cost reservation rounds up integer microdollars and includes a margin above the verified USD list price',()=>{
  expect(gdeltCostReservation(0)).toBe(0);expect(gdeltCostReservation(1)).toBe(1);
  expect(gdeltCostReservation(1024**4)).toBe(7_500_000);
  expect(()=>gdeltCostReservation(-1)).toThrow();
});
test('the billing month follows Pacific time at the month boundary',()=>{
  expect(gdeltBillingMonth(new Date('2027-01-01T07:59:59Z'))).toBe('2026-12');
  expect(gdeltBillingMonth(new Date('2027-01-01T08:00:00Z'))).toBe('2027-01');
});
test('all simultaneous analysts and case runs share a single USD10 allowance',async()=>{
  const {deps,rows}=database();
  const results=await Promise.allSettled(Array.from({length:40},(_,i)=>reserveGdeltJob(job(i),max,'hash-'+i,deps)));
  const accepted=results.filter(r=>r.status==='fulfilled').length;
  expect(accepted).toBe(30);expect(rows.get(period('2026-12')).committedMicrousd).toBe(accepted*gdeltCostReservation(max));
  expect(rows.get(period('2026-12')).committedMicrousd).toBeLessThanOrEqual(10_000_000);
  expect(rows.get(period('2027-01')).committedMicrousd).toBeLessThanOrEqual(10_000_000);
  for(const r of results.filter(r=>r.status==='rejected') as PromiseRejectedResult[])expect(r.reason.code).toBe('MONTHLY_BUDGET_EXHAUSTED');
});
test('an interrupted/repeated submission reserves once for its immutable job',async()=>{
  const {deps,rows}=database();await Promise.all(Array.from({length:5},()=>reserveGdeltJob(job(1),max,'same-hash',deps)));
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(max));
  await expect(reserveGdeltJob(job(1),max,'changed-hash',deps)).rejects.toThrow('JOB_BINDING_CHANGED');
});
test('a same-month completion charges actual bytes conservatively and releases the next-month reserve',async()=>{
  const {deps,rows}=database();await reserveGdeltJob(job(1),max,'hash',deps);
  await settleGdeltJob(job(1),gib,{...deps,finishedAt:now()});
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(gib));
  expect(rows.get(period('2027-01')).committedMicrousd).toBe(0);
  await settleGdeltJob(job(1),gib,{...deps,finishedAt:now()});
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(gib));
});
test('a query crossing the month boundary is covered in both periods',async()=>{
  const {deps,rows}=database();await reserveGdeltJob(job(1),max,'hash',deps);
  await settleGdeltJob(job(1),gib,{...deps,finishedAt:new Date('2027-01-01T09:00:00Z')});
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(gib));
  expect(rows.get(period('2027-01')).committedMicrousd).toBe(gdeltCostReservation(gib));
});
test('a reservation without a created BQ job moves safely to the new billing month',async()=>{
  const {deps,rows}=database();await reserveGdeltJob(job(1),max,'hash',deps);
  await reserveGdeltJob(job(1),max,'hash',{...deps,now:()=>new Date('2027-01-01T10:00:00Z')});
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(0);
  expect(rows.get(period('2027-01')).committedMicrousd).toBe(gdeltCostReservation(max));
  expect(rows.get(period('2027-02')).committedMicrousd).toBe(gdeltCostReservation(max));
});
test('a definite rejection releases the reserve and allows the same uncreated job to retry',async()=>{
  const {deps,rows}=database();await reserveGdeltJob(job(1),max,'hash',deps);await rejectGdeltJob(job(1),deps);
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(0);
  expect(rows.get('provider_spend_jobs/'+job(1)).status).toBe('REJECTED');
  await reserveGdeltJob(job(1),max,'hash',deps);expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(max));
});
test('an invalid billing receipt cannot increase spend or free an existing reserve',async()=>{
  const {deps,rows}=database();await reserveGdeltJob(job(1),gib,'hash',deps);
  await expect(settleGdeltJob(job(1),gib+1,deps)).rejects.toThrow('BILLING_RECEIPT_INVALID');
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(gib));
});
const paidBody=()=>({jobReference:{projectId:'perfil-remoto',location:'US',jobId:job(1)},configuration:{query:{query:'SELECT url FROM `gdelt-bq.gdeltv2.webngrams` WHERE date>=@from',queryParameters:[{name:'from',parameterType:{type:'TIMESTAMP'},parameterValue:{value:'2025-01-01'}}],useLegacySql:false,maximumBytesBilled:String(gib)}}});
test('a retry recognizes the same existing job when BigQuery normalizes its timestamp parameter',async()=>{
  const body=paidBody(),remote=clone(body);remote.configuration.query.queryParameters[0].parameterValue.value='2025-01-01 00:00:00+00';
  const {deps,rows}=database(),request=jest.fn(async()=>remote),client=withGdeltMonthlyBudget({project:'perfil-remoto',request},deps);
  await expect(client.request('POST','/jobs',body)).resolves.toEqual(remote);
  expect(request).toHaveBeenCalledTimes(1);expect(request).toHaveBeenCalledWith('GET','/jobs/'+job(1)+'?location=US');expect(rows.size).toBe(1);
});
test('the monthly limit stops paid POST before submission, while free estimates remain available',async()=>{
  const {deps,rows}=database();rows.set(period('2026-12'),{committedMicrousd:10_000_000});
  const request=jest.fn(async(method:string,path:string,body?:any)=>{if(method==='GET')throw {response:{status:404}};return {dryRun:body?.configuration?.dryRun};});
  const c=withGdeltMonthlyBudget({project:'perfil-remoto',request},deps);
  await expect(c.request('POST','/jobs',paidBody())).rejects.toThrow('MONTHLY_BUDGET_EXHAUSTED');
  expect(request.mock.calls.some(call=>call[0]==='POST')).toBe(false);
  await c.request('POST','/jobs',{configuration:{dryRun:true,query:{}}});expect(request.mock.calls.filter(call=>call[0]==='POST')).toHaveLength(1);
});
test('network uncertainty retains the worst-case reserve; a second lookup confirming absence can retry idempotently',async()=>{
  const {deps,rows}=database();const request=jest.fn(async(method:string)=>{if(method==='GET')throw {response:{status:404}};throw {response:{status:503}};});
  const c=withGdeltMonthlyBudget({project:'perfil-remoto',request},deps);
  await expect(c.request('POST','/jobs',paidBody())).rejects.toBeDefined();
  await expect(c.request('POST','/jobs',paidBody())).rejects.toBeDefined();
  expect(rows.get(period('2026-12')).committedMicrousd).toBe(gdeltCostReservation(gib));
});
test('wrong billing project and unbounded paid queries cannot bypass the monthly guard',async()=>{
  const {deps}=database(),request=jest.fn();
  expect(()=>withGdeltMonthlyBudget({project:'another-project',request},deps)).toThrow('PROJECT_NOT_APPROVED');
  const c=withGdeltMonthlyBudget({project:'perfil-remoto',request},deps),body=paidBody();delete(body.configuration.query as any).maximumBytesBilled;
  await expect(c.request('POST','/jobs',body)).rejects.toThrow('QUERY_CAP_REQUIRED');expect(request).not.toHaveBeenCalled();
});
test('missing operator policy cannot enable a paid query',async()=>{
  const {deps,rows}=database();rows.delete(policy);
  await expect(reserveGdeltJob(job(1),gib,'hash',deps)).rejects.toThrow('MONTHLY_BUDGET_POLICY_REQUIRED');
  expect(rows.has(period('2026-12'))).toBe(false);
});
test('an operator may lower the query cap without increasing or bypassing the monthly allowance',async()=>{
  const {deps,rows}=database();rows.get(policy).queryCapBytes=gib;
  await expect(reserveGdeltJob(job(1),gib*2,'hash',deps)).rejects.toThrow('QUERY_CAP_REQUIRED');
  expect(rows.has(period('2026-12'))).toBe(false);
});
