'use client';
import {useEffect,useRef,useState} from 'react';
import {requestReportPackageReview} from '../pandillasReportPackageReviewClient';
import {requestPackageCertification,readPackageCertificationStatus} from '../pandillasReportCertificationRequestClient';
import {PandillasReportCertificationDecisionControls} from './PandillasReportCertificationDecisionControls';
type Props={projectId:string;packageId:string};
export function PandillasReportPackageReviewControls(props:Props){return <ReviewAttempt key={JSON.stringify([props.projectId,props.packageId])} {...props}/>;}
function ReviewAttempt({projectId,packageId}:Props){
 const [view,setView]=useState<Awaited<ReturnType<typeof requestReportPackageReview>>|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const controller=useRef<AbortController|null>(null),mounted=useRef(true),lock=useRef(false);
 const [confirmed,setConfirmed]=useState(false),[attempted,setAttempted]=useState(false);
 const requestAttempted=useRef(false);
 const [requests,setRequests]=useState<Awaited<ReturnType<typeof readPackageCertificationStatus>>|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();};},[]);
 async function load(){if(lock.current||requestAttempted.current)return;lock.current=true;setBusy(true);setView(null);setRequests(null);setConfirmed(false);setMessage('Consultando el contenido conservado…');
  const abort=new AbortController();controller.current=abort;const timeout=setTimeout(()=>abort.abort(),30000);
  try{const result=await requestReportPackageReview(projectId,packageId,abort.signal);if(!mounted.current||abort.signal.aborted)return;setView(result);setMessage('Contenido verificado contra los sellos del paquete. Esta consulta no certifica ni publica.');}
  catch{if(mounted.current)setMessage('No se pudo abrir el contexto conservado. No se reconstruyó el informe.');}
  finally{clearTimeout(timeout);lock.current=false;if(mounted.current)setBusy(false);}
 }
 async function requestCertification(){
  if(lock.current||requestAttempted.current||!confirmed||!view?.currentSourceMatchesSnapshot)return;
  lock.current=true;requestAttempted.current=true;setAttempted(true);setBusy(true);setMessage('Enviando solicitud de certificación…');
  const abort=new AbortController();controller.current=abort;const timeout=setTimeout(()=>abort.abort(),90000);
  try{const existing=await readPackageCertificationStatus(view,abort.signal);if(existing.length){if(mounted.current&&!abort.signal.aborted){setRequests(existing);setMessage('Este paquete ya tiene solicitudes registradas. No se envió otra solicitud.');}return;}await requestPackageCertification(view,abort.signal);if(mounted.current&&!abort.signal.aborted)setMessage('Solicitud registrada: pendiente de certificación humana. El informe no está certificado ni publicado.');}
  catch{if(mounted.current)setMessage('No se pudo confirmar la solicitud. Consulte su estado antes de volver a enviarla; no se reintentó automáticamente.');}
  finally{clearTimeout(timeout);lock.current=false;if(mounted.current)setBusy(false);}
 }
 async function loadStatus(){if(lock.current||!view)return;lock.current=true;setBusy(true);const abort=new AbortController();controller.current=abort;const timeout=setTimeout(()=>abort.abort(),30000);
  try{const rows=await readPackageCertificationStatus(view,abort.signal);if(mounted.current&&!abort.signal.aborted){setRequests(rows);setMessage(rows.length?'Estado consultado. No se modificó ninguna solicitud.':'No hay solicitudes registradas para este paquete.');}}
  catch{if(mounted.current)setMessage('No se pudo consultar el estado. No se modificaron solicitudes.');}
  finally{clearTimeout(timeout);lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <section aria-label="Contenido conservado del paquete" className="border-t border-slate-700 pt-2 space-y-2">
  <button aria-busy={!!(busy)} type="button" disabled={busy||attempted} onClick={()=>void load()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Abrir revisión del paquete</button>
  {message&&<p role="status">{message}</p>}
  {view&&<><p>Versión del paquete: {view.packageVersion}. Esta vista conserva el texto generado; revise los archivos Word/PDF para inspeccionar mapas y fotografías.</p>
   {!view.currentSourceMatchesSnapshot&&<p>El expediente cambió después de generarse este paquete. Se muestra el contenido anterior conservado.</p>}
   {view.institutionalDocumentModel.sections.map((section,index)=><details key={index}><summary>{section.title}</summary>{section.content.map((paragraph,i)=><p key={i} className="whitespace-pre-wrap">{paragraph}</p>)}</details>)}
   <button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void loadStatus()}>Consultar solicitudes guardadas</button>
   {requests&&<ul>{requests.map(row=><li key={row.certificationId}>{row.certificationId}: {row.status} · {row.requestedAt}</li>)}</ul>}
   {view.currentSourceMatchesSnapshot&&requests?.filter(row=>row.canDecide===true&&row.status==='PENDING_CERTIFICATION').map(row=><PandillasReportCertificationDecisionControls key={JSON.stringify([view.projectId,view.packageId,view.packageVersion,view.inputHash,view.modelHash,row.certificationId])} identity={view} certificationId={row.certificationId}/>)}
   {view.currentSourceMatchesSnapshot&&!requests?.length&&<div className="space-y-2"><label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={busy||attempted} onChange={event=>setConfirmed(event.target.checked)}/>Revisé el contenido y los archivos Word/PDF de este paquete y solicito su certificación humana.</label>
    <button aria-busy={!!(busy)} type="button" disabled={!confirmed||busy||attempted} onClick={()=>void requestCertification()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Solicitar certificación</button>
    <p>Esta solicitud no certifica ni publica el informe.</p></div>}
  </>}
 </section>;
}
