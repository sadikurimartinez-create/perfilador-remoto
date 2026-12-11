import 'server-only';
export type PlanStage='ORIGIN'|'SESSION'|'READ_ANALYSIS'|'PREPARE_SOURCES'|'GENERATE_PLAN'|'STORE_PLAN'|'VALIDATE_PLAN';
export function safeFailureDetails(error:unknown){
  const value=error as {name?:unknown;code?:unknown;status?:unknown;statusCode?:unknown;message?:unknown;cause?:{name?:unknown;code?:unknown;status?:unknown;statusCode?:unknown;message?:unknown}}|null;
  const code=typeof value?.code==='string'&&/^(?:[0-9A-Z]{5}|AI_[A-Z0-9_]{1,70}|CORPUS_[A-Z0-9_]{1,65}|FILE_[A-Z0-9_]{1,65}|ANALYSIS_[A-Z0-9_]{1,65}|SNAPSHOT_[A-Z0-9_]{1,65}|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND|ENOTFOUND|ECONNRESET|ETIMEDOUT)$/.test(value.code)?value.code:null;
  const networkCode=typeof value?.cause?.code==='string'&&/^(ENOTFOUND|ECONNRESET|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT)$/.test(value.cause.code)?value.cause.code:null;
  const wrappedAi=typeof value?.code==='string'&&value.code.startsWith('AI_');
  const values=(wrappedAi?[value?.cause?.status,value?.cause?.statusCode,value?.cause?.code]:[value?.status,value?.statusCode,value?.code,value?.cause?.status]).map(Number);
  const message=(typeof value?.message==='string'?value.message:'')+' '+(typeof value?.cause?.message==='string'?value.cause.message:'');
  const match=/(?:status(?:\s+code)?\s*[:=]?\s*|\[)([45]\d\d)\b/i.exec(message)||/\b([45]\d\d)\s+(?:Not Found|Forbidden|Unauthorized|Too Many Requests|Service Unavailable|Internal Server Error|Bad Request)\b/i.exec(message);
  const upstreamStatus=values.find(value=>Number.isInteger(value)&&value>=400&&value<=599)||(match?Number(match[1]):null);
  const timeout=[value?.name,value?.cause?.name].some(name=>['AbortError','TimeoutError'].includes(String(name)))||networkCode==='ETIMEDOUT'||networkCode==='UND_ERR_CONNECT_TIMEOUT';
  const kind=timeout?'TIMEOUT':networkCode?'NETWORK':upstreamStatus?'UPSTREAM_HTTP':value?.name==='TypeError'?'TYPE_ERROR':value?.name==='RangeError'?'RANGE_ERROR':'ERROR';
  return {kind,code,networkCode,upstreamStatus};
}
export function logPlanFailure(error:unknown,stage:PlanStage,reference:string,elapsedMs:number){
  // Never log messages, stacks, SQL, filenames, identities, prompts, responses or credentials.
  console.error(JSON.stringify({event:'INCIDENCE_PLAN_FAILURE',stage,reference,elapsedMs,...safeFailureDetails(error)}));
}
