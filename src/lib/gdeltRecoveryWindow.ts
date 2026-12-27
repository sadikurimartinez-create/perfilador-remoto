import {ExternalProviderError} from '@/utils/externalProviderError';
import {publicRetryDelay} from './gdeltRequestTiming';
/** Negative availability cache. Never rotate hosts, protocols, credentials or
 * egress to evade a rate limit. Cold runtimes still observe the upstream limit. */
export function createGdeltRecoveryWindow(now=Date.now){
 const states=new Map<string,{until:number;failures:number;status:number}>();
 return {
  assertAllowed(provider:string){const s=states.get(provider);if(s&&s.until>now())throw new ExternalProviderError({reason:s.status===429?'RATE_LIMITED':'PROVIDER_UNAVAILABLE',httpStatus:s.status,technicalCode:s.status===429?'GDELT_RATE_LIMIT_COOLDOWN':'GDELT_GEO_ENDPOINT_UNAVAILABLE',retryAt:new Date(s.until).toISOString()});},
  record(provider:string,status:number,retryAfter:unknown){if(status!==429&&!(provider==='GDELT_GEO'&&status===404))return;const old=states.get(provider),failures=(old?.failures??0)+1,base=status===404?3600000:Math.min(1800000,300000*2**Math.min(failures-1,3)),delay=publicRetryDelay(retryAfter,base,now());states.set(provider,{until:now()+delay,failures,status});},
  success(provider:string){states.delete(provider);},
  clear(){states.clear();}
 };
}
export const gdeltRecoveryWindow=createGdeltRecoveryWindow();
