import axios from 'axios';
import {ExternalProviderError,classifyExternalFailure,invalidProviderResponse} from '@/utils/externalProviderError';
export const X_RECENT_ENDPOINT='https://api.x.com/2/tweets/search/recent';
export const getXBearer=()=>process.env.PGP_X_BEARER_TOKEN?.trim()||process.env.X_BEARER_TOKEN?.trim()||process.env.TWITTER_BEARER_TOKEN?.trim()||'';
export interface XPost {id:string;text:string;author_id:string;authorUsername:string|null;created_at:string;acquiredAt:string;sourceUrl:string;sourceReference:string;coordinates:{lat:number;lng:number}|null;spatialStatus:'POINT_PROVIDED'|'PLACE_ONLY_NOT_POINT'|'NOT_PROVIDED';reviewStatus:'PENDING_REVIEW'}
export interface XSearchMetadata {status:'SUCCESS'|'EMPTY'|'PARTIAL'|'NOT_CONFIGURED'|'DISABLED';query:string;acquiredAt:string;pagesFetched:number;received:number;accepted:number;invalid:number;duplicates:number;providerErrors:number;paginationRemaining:boolean;inventoryComplete:false;recentWindowDays:7;rateLimit:{limit:number|null;remaining:number|null;resetAt:string|null};failure?:{reason:string;httpStatus?:number;technicalCode?:string};}
export type XPosts=XPost[]&{acquisition:XSearchMetadata};
const numeric=(v:unknown)=>typeof v==='string'&&/^\d+$/.test(v)?Number(v):typeof v==='number'&&Number.isFinite(v)?v:null;
function rateLimit(headers:any):XSearchMetadata['rateLimit']{const reset=numeric(headers?.['x-rate-limit-reset']);return {limit:numeric(headers?.['x-rate-limit-limit']),remaining:numeric(headers?.['x-rate-limit-remaining']),resetAt:reset&&Number.isFinite(new Date(reset*1000).getTime())?new Date(reset*1000).toISOString():null};}
export function normalizeXPost(raw:any,users:any[],acquiredAt:string):XPost|null {
 if(typeof raw?.id!=='string'||!/^\d{1,25}$/.test(raw.id)||typeof raw.text!=='string'||!raw.text.trim()||typeof raw.author_id!=='string'||!/^\d{1,25}$/.test(raw.author_id)||typeof raw.created_at!=='string')return null;
 const timestamp=Date.parse(raw.created_at),now=Date.parse(acquiredAt);if(!Number.isFinite(timestamp)||timestamp>now+300000||timestamp<now-7*86400000)return null;
 const user=users.find(u=>u?.id===raw.author_id),username=typeof user?.username==='string'&&/^[A-Za-z0-9_]{1,15}$/.test(user.username)?user.username:null;
 const pair=raw.geo?.coordinates?.type==='Point'?raw.geo.coordinates.coordinates:null;
 const coordinates=Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='number'&&typeof pair[1]==='number'&&Number.isFinite(pair[0])&&Number.isFinite(pair[1])&&Math.abs(pair[0])<=180&&Math.abs(pair[1])<=90?{lat:pair[1],lng:pair[0]}:null;
 const sourceUrl=`https://x.com/i/web/status/${raw.id}`;
 return {id:raw.id,text:raw.text,author_id:raw.author_id,authorUsername:username,created_at:new Date(timestamp).toISOString(),acquiredAt,sourceUrl,sourceReference:sourceUrl,coordinates,spatialStatus:coordinates?'POINT_PROVIDED':raw.geo?.place_id?'PLACE_ONLY_NOT_POINT':'NOT_PROVIDED',reviewStatus:'PENDING_REVIEW'};
}
function safeFailure(error:unknown):ExternalProviderError {
 const failure=classifyExternalFailure(error).failure,status=(error as any)?.response?.status;
 const body=(error as any)?.response?.data,raw=body?.detail??body?.errors?.[0]?.message??body?.title;
 const token=getXBearer();let description=typeof raw==='string'?raw.replace(/(?:authorization\s*[:=]\s*)?bearer\s+[A-Za-z0-9._~+/=-]+/gi,'[REDACTED_CREDENTIAL]'):undefined;if(description&&token.length>=4)description=description.split(token).join('[REDACTED]');
 const native=String(body?.errors?.[0]?.code??body?.code??'');
 return new ExternalProviderError({...failure,...(typeof status==='number'?{reason:status===402?'ACCESS_RESTRICTED':failure.reason,technicalCode:`X_RECENT_SEARCH_${status}`} :{}),...(/^[A-Za-z0-9_.:-]{1,96}$/.test(native)?{nativeErrorCode:native}:{}),providerDescription:description?.replace(/\s+/g,' ').trim().slice(0,300)});
}
export async function acquireXRecent(query:string,options:{maxPages?:number;now?:Date;requester?:typeof axios.get}={}):Promise<XPosts>{
 if(typeof query!=='string'||!query.trim()||query.length>512||/[\r\n\x00-\x1f]/.test(query))throw new ExternalProviderError({reason:'INVALID_REQUEST',technicalCode:'X_QUERY_INVALID'});
 const acquiredAt=(options.now??new Date()).toISOString(),metadata:XSearchMetadata={status:'EMPTY',query:query.trim(),acquiredAt,pagesFetched:0,received:0,accepted:0,invalid:0,duplicates:0,providerErrors:0,paginationRemaining:false,inventoryComplete:false,recentWindowDays:7,rateLimit:{limit:null,remaining:null,resetAt:null}};
 const result=[] as unknown as XPosts;Object.defineProperty(result,'acquisition',{value:metadata,enumerable:false});
 if(process.env.ENABLE_X==='false'){metadata.status='DISABLED';return result;}
 const token=getXBearer();if(!token){metadata.status='NOT_CONFIGURED';return result;}
 const maxPages=options.maxPages??1;if(!Number.isInteger(maxPages)||maxPages<1||maxPages>3)throw new ExternalProviderError({reason:'INVALID_REQUEST',technicalCode:'X_PAGE_LIMIT_INVALID'});
 const ids=new Set<string>(),tokens=new Set<string>();let next:string|undefined;
 for(let page=0;page<maxPages;page++){
  try{
   const response=await (options.requester??axios.get)(X_RECENT_ENDPOINT,{timeout:12000,maxRedirects:0,headers:{Authorization:`Bearer ${token}`},params:{query:metadata.query,max_results:10,'tweet.fields':'created_at,author_id,geo','expansions':'author_id','user.fields':'username',...(next?{next_token:next}:{})}});
   metadata.rateLimit=rateLimit(response.headers);
   const body=response.data;if(!body||typeof body!=='object'||Array.isArray(body)||body.data!==undefined&&!Array.isArray(body.data)||body.data===undefined&&body.meta?.result_count!==0||body.errors!==undefined&&!Array.isArray(body.errors))throw invalidProviderResponse();
   const posts=body.data??[],users=Array.isArray(body.includes?.users)?body.includes.users:[];
   metadata.pagesFetched++;metadata.received+=posts.length;metadata.providerErrors+=body.errors?.length??0;
   for(const raw of posts){const post=normalizeXPost(raw,users,acquiredAt);if(!post){metadata.invalid++;continue;}if(ids.has(post.id)){metadata.duplicates++;continue;}ids.add(post.id);result.push(post);}
   const value=body.meta?.next_token;if(value!==undefined&&(typeof value!=='string'||!value||value.length>4096))throw invalidProviderResponse();
   next=value;metadata.paginationRemaining=Boolean(next);if(!next)break;if(tokens.has(next))throw invalidProviderResponse();tokens.add(next);
  }catch(error){metadata.rateLimit=(error as any)?.response?.headers?rateLimit((error as any).response.headers):metadata.rateLimit;const failure=safeFailure(error);if(!metadata.pagesFetched)throw failure;metadata.failure={reason:failure.failure.reason,httpStatus:failure.failure.httpStatus,technicalCode:failure.failure.technicalCode};metadata.status='PARTIAL';metadata.paginationRemaining=true;break;}
 }
 metadata.accepted=result.length;
 if(metadata.status!=='PARTIAL')metadata.status=metadata.invalid||metadata.providerErrors?'PARTIAL':result.length?'SUCCESS':'EMPTY';return result;
}
