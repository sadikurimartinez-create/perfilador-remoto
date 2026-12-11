"use client";
import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {countPendingProjectEvidence} from '@/services/projectEvidenceQueue';
export function usePendingProjectEvidenceState(actorId:string|null,projectId:string|null){
 const [attempt,setAttempt]=useState(0),scope=JSON.stringify([actorId,projectId]);
 const state=useLiveQuery(async()=>{let timer:ReturnType<typeof setTimeout>|undefined;try{const count=actorId&&projectId?await Promise.race([countPendingProjectEvidence(actorId,projectId),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('QUEUE_CHECK_TIMEOUT')),12000);})]):0;return {scope,status:'READY' as const,count};}catch{return {scope,status:'ERROR' as const,count:undefined};}finally{if(timer)clearTimeout(timer);}},[actorId,projectId,attempt],undefined);
 return {...(state?.scope===scope?state:{scope,status:'CHECKING' as const,count:undefined}),retry:()=>setAttempt(n=>n+1)};
}
export function usePendingProjectEvidence(actorId:string|null,projectId:string|null){return usePendingProjectEvidenceState(actorId,projectId).count;}
