'use client';
import {useEffect,useRef,useState} from 'react';
/** Per-mounted-view lease. Old asynchronous results cannot reappear after A→B→A. */
export function useScopedPandillasAnalysis<T>(scope:string):[T|null,(value:T|null)=>void,()=>boolean]{
  const lease=useRef({scope,generation:0});
  if(lease.current.scope!==scope)lease.current={scope,generation:lease.current.generation+1};
  const generation=lease.current.generation;
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [stored,setStored]=useState<{scope:string;generation:number;value:T}|null>(null);
  useEffect(()=>{setStored(previous=>previous?.scope===scope&&previous.generation===generation?previous:null);},[scope,generation]);
  const isCurrent=()=>mounted.current&&lease.current.scope===scope&&lease.current.generation===generation;
  return [stored?.scope===scope&&stored.generation===generation?stored.value:null,value=>{
    if(isCurrent())
      setStored(value===null?null:{scope,generation,value});
  },isCurrent];
}
