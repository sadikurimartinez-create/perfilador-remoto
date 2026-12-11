'use client';
import {useEffect,useRef,useState} from 'react';import type {ReportMapId} from '../pandillasReportPlan';import type {ReportDraftView} from '../pandillasReportDraftContract';
export function PandillasReportMapRequest({mapId,label,value,onChange,save}:{mapId:ReportMapId;label:string;value:string;onChange:(v:string)=>void;save?:()=>Promise<ReportDraftView>}){
 const dialog=useRef<HTMLDialogElement|null>(null),controller=useRef<AbortController|null>(null),lease=useRef(0),lock=useRef(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{lease.current++;controller.current?.abort();lock.current=false;setBusy(false);setMessage('');return()=>{lease.current++;controller.current?.abort();};},[value,mapId]);
 const validate=async()=>{if(!save||lock.current||value.trim().length<3)return;lock.current=true;setBusy(true);setMessage('');const ticket=++lease.current,abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),85000);
  try{const draft=await save(),r=await fetch('/api/pandillas/report-map-request',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:draft.projectId,expectedVersion:draft.version,mapId})}),body=await r.json();
   if(!r.ok||body?.validation?.mapId!==mapId||!['WITHIN_PROGRAMMED_SCOPE','OUTSIDE_PROGRAMMED_SCOPE'].includes(body.validation.status)||body.validation.executionAuthorized!==false)throw Error('No se confirmó la validación. La solicitud se conserva; no se repite automáticamente.');
   if(ticket===lease.current)setMessage((body.validation.status==='WITHIN_PROGRAMMED_SCOPE'?'Dentro del alcance programado. Su aplicación depende de las capas y datos disponibles. ':'Fuera del alcance programado. ')+body.validation.summary);
  }catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'Validación sin confirmar.');}
  finally{clearTimeout(timer);if(ticket===lease.current){lock.current=false;setBusy(false);}}
 };
 return <><button type="button" className="ml-2 text-xs text-cyan-200 underline" onClick={()=>dialog.current?.showModal()}>Solicitar un detalle</button>
  <dialog ref={dialog} aria-label={`Solicitud para ${label}`} className="w-[min(36rem,95vw)] rounded-xl border border-slate-600 bg-slate-950 p-5 text-slate-200 backdrop:bg-black/70">
   <form method="dialog" className="flex justify-between"><h3 className="font-semibold">{label}</h3><button type="submit">Cerrar</button></form>
   <label className="mt-3 block text-sm">¿Qué punto o detalle quiere resaltar?<textarea value={value} maxLength={1500} rows={4} onChange={e=>onChange(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2"/></label>
   <button aria-busy={busy} type="button" disabled={!save||busy||value.trim().length<3} onClick={()=>void validate()} className="mt-3 rounded bg-cyan-800 px-3 py-2 disabled:opacity-40">{busy?'Validando…':'Validar solicitud con IA'}</button>
   <p role="status" className="mt-3 whitespace-pre-wrap text-sm">{message}</p>
  </dialog></>;
}
