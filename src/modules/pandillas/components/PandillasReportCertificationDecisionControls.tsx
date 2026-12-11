'use client';
import {useEffect,useRef,useState} from 'react';
import type {CertificationReviewIdentity} from '../pandillasReportCertificationRequestClient';
import {decidePackageCertification} from '../pandillasReportCertificationDecisionClient';
export function PandillasReportCertificationDecisionControls({identity,certificationId}:{identity:CertificationReviewIdentity;certificationId:string}){
 const [action,setAction]=useState<'CERTIFY'|'REJECT_CERTIFICATION'>('CERTIFY'),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[attempted,setAttempted]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false),mounted=useRef(true),controller=useRef<AbortController|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();};},[]);
 async function send(){if(lock.current||!confirmed||action==='REJECT_CERTIFICATION'&&!reason.trim())return;lock.current=true;setAttempted(true);setMessage('Registrando decisión humana…');const abort=new AbortController();controller.current=abort;const timeout=setTimeout(()=>abort.abort(),90000);
  try{const result=await decidePackageCertification(identity,certificationId,action,action==='CERTIFY'?'':reason.trim(),abort.signal);if(mounted.current&&!abort.signal.aborted)setMessage(result.certified?'Certificación registrada. El informe no está publicado.':'Rechazo registrado. El informe no está publicado.');}
  catch{if(mounted.current)setMessage('No se pudo confirmar la decisión. Consulte el estado antes de repetirla; no se reintentó automáticamente.');}
  finally{clearTimeout(timeout);}
 }
 return <fieldset disabled={attempted} className="border border-slate-600 p-3 space-y-2"><legend>Decisión humana de certificación</legend>
  <label>Decisión <select value={action} onChange={event=>{setAction(event.target.value as typeof action);setConfirmed(false);}}><option value="CERTIFY">Certificar</option><option value="REJECT_CERTIFICATION">Rechazar</option></select></label>
  {action==='REJECT_CERTIFICATION'&&<label>Motivo del rechazo<textarea maxLength={4000} value={reason} onChange={event=>setReason(event.target.value)}/></label>}
  <label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Revisé este paquete y confirmo la decisión seleccionada.</label>
  <button type="button" disabled={!confirmed||action==='REJECT_CERTIFICATION'&&!reason.trim()} onClick={()=>void send()}>Registrar decisión</button>
  {message&&<p role="status">{message}</p>}
 </fieldset>;
}
