'use client';import {useEffect,useRef,useState} from 'react';
import type {ReportDraftView} from '../pandillasReportDraftContract';
import {requestReportAcquisition,ACQUISITION_UNCERTAIN,CONTEXT_ACQUISITION_MESSAGES} from '../pandillasReportAcquisitionClient';
export function PandillasReportSourceRun({enabled,save,scope}:{enabled:boolean;save:()=>Promise<ReportDraftView>;scope:string}){
 const [busy,setBusy]=useState(false),[attempted,setAttempted]=useState(false),[message,setMessage]=useState('');const controller=useRef<AbortController|null>(null),lease=useRef(0),lock=useRef(false);
 useEffect(()=>{lease.current++;controller.current?.abort();lock.current=false;setBusy(false);setAttempted(false);setMessage('');return()=>{lease.current++;controller.current?.abort();};},[scope]);
 const run=async()=>{if(!enabled||lock.current||attempted)return;lock.current=true;setBusy(true);const ticket=lease.current,abort=new AbortController();controller.current=abort;
  try{const draft=await save();if(ticket!==lease.current)return;setAttempted(true);const result=await requestReportAcquisition(draft.projectId,draft.version,abort.signal);
   if(ticket===lease.current)setMessage(result.status==='BLOCKED'?'Las fuentes o el área solicitadas todavía tienen requisitos pendientes. No se ejecutaron barridos.':`Barrido registrado. Sus resultados se conservan para revisión e integración al informe.`);
  }catch(error){if(ticket===lease.current)setMessage(error instanceof Error&&Object.values(CONTEXT_ACQUISITION_MESSAGES).includes(error.message)?error.message:ACQUISITION_UNCERTAIN);}
  finally{if(ticket===lease.current)setBusy(false);lock.current=false;}
 };
 return <div className="mt-3 space-y-2"><button aria-busy={busy} type="button" disabled={!enabled||busy||attempted} title="Guarda los criterios y solicita las fuentes autorizadas. Puede consumir servicios del proveedor." onClick={()=>void run()} className="rounded bg-cyan-800 px-3 py-2 disabled:opacity-40">{busy?'Procesando solicitudes…':'Ejecutar barridos específicos'}</button><p role="status" className="text-sm">{message}</p></div>;
}
