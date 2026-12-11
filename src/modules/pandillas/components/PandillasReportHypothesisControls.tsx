'use client';
import {useEffect,useRef,useState} from 'react';
import {requestReportHypothesis} from '../pandillasReportHypothesisClient';
import type {ReportHypothesisRecord} from '@/services/pandillasReportHypothesisRecord';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
export function PandillasReportHypothesisControls({projectId,version,text}:{projectId:string;version:number;text:string}){
 const [ack,setAck]=useState(false),controller=useRef<AbortController|null>(null),scope=JSON.stringify([projectId,version,text]);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;record?:ReportHypothesisRecord|null;message?:string}>(scope);
 useEffect(()=>{setAck(false);return()=>{controller.current?.abort();controller.current=null;};},[scope]);
 async function request(action:'READ'|'FORMULATE'){
  if(controller.current||action==='FORMULATE'&&(!ack||!text.trim()))return;
  const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),60000);
  try{const record=await requestReportHypothesis(projectId,version,action,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({record,message:record?'Formulación guardada; no valida su contenido.':'Esta versión todavía no tiene una formulación guardada.'});}
  catch{if(isCurrent())setState({message:'No se pudo confirmar la operación. Consulte la formulación guardada antes de repetir.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 }
 return <section aria-label="Formulación humana de la hipótesis" className="space-y-2 border-t border-slate-700 pt-3">
  <p>Hipótesis inicial de la versión {version}. Formularla registra su autoría; no confirma hechos ni autoriza publicación.</p>
  <blockquote className="whitespace-pre-wrap">{text||'Escriba y guarde una hipótesis inicial.'}</blockquote>
  <label><input type="checkbox" checked={ack} disabled={state?.pending} onChange={e=>setAck(e.target.checked)}/> Confirmo que formulo este texto como hipótesis pendiente de contraste.</label>
  <div><button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending} onClick={()=>void request('READ')}>Consultar formulación</button>{' '}
   <button aria-busy={!!(state?.pending)} type="button" disabled={!ack||!text.trim()||state?.pending} onClick={()=>void request('FORMULATE')}>Formular esta hipótesis</button></div>
  <p role="status">{state?.pending?'Procesando formulación…':state?.message}</p>
  {state?.record&&<p>Autor: {state.record.actorId}. Fecha: {state.record.canonicalHypothesis.createdAt}. Estado: formulada, sin revisar y sin evidencia vinculada.</p>}
 </section>;
}
