'use client';
import React,{useEffect,useId,useRef,useState} from 'react';
import {waTime,type WaFinding} from '../whatsappReview';
import {usePandillasWhatsappNavigation,type WaReviewDestination,type WaReviewNavigation} from '../whatsappReviewNavigation';
import {PandillasWhatsappReviewPanel} from './PandillasWhatsappReviewPanel';
export function PandillasWhatsappEvidencePanel({gangId}:{gangId:string}){
 const [items,setItems]=useState<WaFinding[]>([]),[open,setOpen]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const hostOpen=usePandillasWhatsappNavigation(),localId=useId(),region=useRef<HTMLDivElement>(null),returnFocus=useRef<HTMLElement|null>(null),requestId=useRef(0);
 const [navigation,setNavigation]=useState<WaReviewNavigation>(),[reviewOpen,setReviewOpen]=useState(false);
 function consult(destination:WaReviewDestination,trigger:HTMLElement){
  if(hostOpen){hostOpen(destination,trigger);return;}
  returnFocus.current=trigger;setNavigation({...destination,requestId:++requestId.current});setReviewOpen(true);
 }
 function close(){setReviewOpen(false);requestAnimationFrame(()=>returnFocus.current?.isConnected&&returnFocus.current.focus());}
 useEffect(()=>{if(reviewOpen){region.current?.scrollIntoView({block:'start'});region.current?.focus({preventScroll:true});}},[reviewOpen,navigation?.requestId]);
 async function show(){setOpen(!open);if(open)return;setLoading(true);setError('');try{
  const response=await fetch('/api/pandillas/whatsapp-review?'+new URLSearchParams({status:'INCORPORATED',gangId}),{credentials:'same-origin',cache:'no-store'});
  if(!response.ok)throw Error();const result=await response.json();setItems(result.items);
 }catch{setError('No se pudo consultar la evidencia de WhatsApp. La información guardada en la ficha se conserva.');}finally{setLoading(false);}}
 return <section className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-slate-900 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-100">
  <button type="button" aria-expanded={open} onClick={()=>void show()} className="text-sm font-bold underline">Evidencia incorporada desde WhatsApp</button>
  {open&&<div className="mt-3 space-y-3">
   {loading&&<p className="text-sm">Consultando evidencia…</p>}{error&&<p role="alert" className="text-sm">{error}</p>}
   {!loading&&!error&&!items.length&&<p className="text-sm">Esta pandilla aún no tiene propuestas de WhatsApp incorporadas por un analista.</p>}
   {items.map(finding=><article key={finding.id} className="rounded-lg border p-3 text-sm">
    <strong>{finding.subject}</strong><p>Incorporado: {waTime(finding.incorporation?.at)}. Reporte de fuente; no equivale a corroboración del hecho.</p>
    <div className="mt-2 flex flex-wrap gap-2">{finding.sources.flatMap(source=>source.media).filter((media,index,all)=>all.findIndex(item=>item.assetId===media.assetId)===index).filter(media=>finding.incorporation?.mediaAssetIds.includes(media.assetId)).map(media=><figure key={media.assetId}><img className="max-h-40 rounded object-contain" loading="lazy" alt="Evidencia documental incorporada por el analista" src={'/api/pandillas/whatsapp-review/media?'+new URLSearchParams({findingId:finding.id,assetId:media.assetId})}/><figcaption className="text-xs">{waTime(media.receivedAt)}</figcaption></figure>)}</div>
    <button type="button" aria-controls={hostOpen?'pandillas-whatsapp-review':localId} className="mt-2 inline-block text-sky-700 underline dark:text-sky-300" onClick={event=>consult({findingId:finding.id,status:'INCORPORATED',gangId},event.currentTarget)}>Consultar fuente y decisión del analista</button>
   </article>)}
  </div>}
  <button type="button" aria-controls={hostOpen?'pandillas-whatsapp-review':localId} className="mt-3 block text-sm text-sky-700 underline dark:text-sky-300" onClick={event=>consult({status:'INCORPORATED',gangId},event.currentTarget)}>Ver el historial completo de esta pandilla</button>
  <div id={localId} ref={region} tabIndex={-1} hidden={!reviewOpen}>{navigation&&<PandillasWhatsappReviewPanel active={reviewOpen} navigation={navigation} onClose={close}/>}</div>
 </section>;
}
