"use client";
import {useCallback,useEffect,useRef,useState,type MouseEvent} from 'react';
export function useMiningInteractions(busy:boolean){
 const ref=useRef<HTMLElement>(null),active=useRef<HTMLButtonElement|null>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),minimum=useRef(false),[pulse,setPulse]=useState(false);
 const busyRef=useRef(busy);
 const finish=useCallback(()=>{active.current?.removeAttribute('data-working');active.current=null;setPulse(false);},[]);
 useEffect(()=>{busyRef.current=busy;if(!busy&&!minimum.current)finish();},[busy,finish]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);active.current?.removeAttribute('data-working');},[]);
 const onClickCapture=useCallback((event:MouseEvent<HTMLElement>)=>{
  const button=(event.target as Element).closest<HTMLButtonElement>('button');if(!button||button.matches(':disabled'))return;
  active.current?.removeAttribute('data-working');active.current=button;button.setAttribute('data-working','true');minimum.current=true;setPulse(true);
  if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>{minimum.current=false;if(!busyRef.current)finish();},650);
 },[finish]);
 return {ref,onClickCapture,waiting:busy||pulse};
}
