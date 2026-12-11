import 'server-only';
import {createHash, randomBytes} from 'crypto';

// P27 TEMPORARY: observations are never authorization and never leave the server.
export type DiagnosticObservation = {projectId:string; actorId:string; masterRevision?:string};
export function createDiagnosticTrace(now:()=>number=Date.now) {
  const entries=new Map<string,{at:number;write?:DiagnosticObservation;selection?:DiagnosticObservation}>();
  const key=(token:string,gang:string)=>createHash('sha256').update(token).update('\0').update(gang).digest('hex');
  const prune=()=>{for(const [k,v] of entries)if(now()-v.at>=120000)entries.delete(k);};
  return {
    observe(token:string,gang:string,kind:'write'|'selection',value:DiagnosticObservation){
      prune();if(!token||!gang||!value.projectId||!value.actorId)return;
      const k=key(token,gang),previous=entries.get(k);
      if(entries.size>=128&&!previous)entries.delete(entries.keys().next().value!);
      // Each observation expires independently; refreshing one cannot extend the other.
      entries.set(k,{...previous,at:now(),[kind]:{...value,observedAt:now()}});
    },
    read(token:string,gang:string){
      prune();const value=entries.get(key(token,gang));
      const fresh=(v:any)=>v&&now()-v.observedAt<120000?{...v}:undefined;
      return {write:fresh(value?.write),selection:fresh(value?.selection)};
    },
    invalidate(token:string){const unused=token;void unused;entries.clear();},
  };
}
const symbol=Symbol.for('ceipol.P27.temporaryDiagnostic');
type State={trace:ReturnType<typeof createDiagnosticTrace>;csrfKey:Buffer};
export function diagnosticState():State {
  const globals=globalThis as typeof globalThis & {[symbol]?:State};
  return globals[symbol]??(globals[symbol]={trace:createDiagnosticTrace(),csrfKey:randomBytes(32)});
}
export function observeDiagnostic(token:unknown,gang:unknown,kind:'write'|'selection',value:DiagnosticObservation){
  try{if(process.env.NODE_ENV==='development'&&!process.env.VERCEL_ENV&&typeof token==='string'&&typeof gang==='string')
    diagnosticState().trace.observe(token,gang,kind,value);}catch{/* Never change ordinary authorization outcomes. */}
}
export function invalidateDiagnostic(){
  try{if(process.env.NODE_ENV==='development')diagnosticState().trace.invalidate('');}catch{/* Observation only. */}
}
