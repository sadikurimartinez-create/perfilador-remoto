'use client';
import {useEffect,useRef} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestReportPlatePreview} from '../pandillasReportPlatePreviewClient';
export function PandillasReportPlatePreview({projectId,version,receiptId,svgHash,manifestHash,enabled}:{projectId:string;version:number;receiptId:string;svgHash:string;manifestHash:string;enabled:boolean}){
 const scope=JSON.stringify([projectId,version,receiptId,svgHash,manifestHash,enabled]),controller=useRef<AbortController|null>(null),url=useRef<string|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;imageUrl?:string;message?:string}>(scope);
 const clear=()=>{if(url.current){URL.revokeObjectURL(url.current);url.current=null;}};
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;clear();},[scope]);
 const query=async()=>{if(!enabled||controller.current)return;clear();const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),30000);
  try{const blob=await requestReportPlatePreview(projectId,version,receiptId,svgHash,manifestHash,abort.signal);if(isCurrent()&&!abort.signal.aborted){url.current=URL.createObjectURL(blob);setState({imageUrl:url.current});}}
  catch{if(isCurrent())setState({message:'La lámina no está disponible o cambió su autorización, versión o integridad.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 return <div className="space-y-2">
  <button aria-busy={!!(state?.pending)} type="button" disabled={!enabled||state?.pending} onClick={()=>void query()}>Previsualizar lámina privada</button>
  {!enabled&&<p className="text-xs">Previsualización pendiente de admisión vigente. El recibo no concede acceso a la imagen.</p>}
  <div role="status" aria-live="polite">{state?.pending&&'Verificando y recuperando lámina…'}{state?.message}</div>
  {state?.imageUrl&&<figure><img src={state.imageUrl} alt="Lámina territorial en borrador, pendiente de revisión documental" className="w-full rounded border border-slate-700"/><figcaption className="text-xs">Previsualización privada de borrador. No certificada ni incorporada al informe.</figcaption></figure>}
 </div>;
}
