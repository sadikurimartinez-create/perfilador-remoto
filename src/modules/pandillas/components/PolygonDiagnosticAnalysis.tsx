'use client';
import {useEffect,useRef,useState} from 'react';
import type {PolygonDiagnostic} from '../polygonDiagnostic';
import type {DiagnosticAnalysis} from '../polygonDiagnosticAnalysis';
export function PolygonDiagnosticAnalysis({report,onChange,onBusy,paused=false}:{report:PolygonDiagnostic;paused?:boolean;onChange:(analysis:DiagnosticAnalysis|null)=>void;onBusy:(busy:boolean)=>void}){
 const [value,setValue]=useState<DiagnosticAnalysis|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const callbacks=useRef({onChange,onBusy});callbacks.current={onChange,onBusy};const lease=useRef(0),locked=useRef(false),abort=useRef<AbortController|null>(null);
 const binding=useRef('');
 async function query(write:boolean){
  if(locked.current||paused||!report.supplements||report.supplements.items.some(i=>i.status==='RUNNING'))return;
  locked.current=true;setBusy(true);callbacks.current.onBusy(true);const ticket=++lease.current;const controller=new AbortController();abort.current=controller;
  const url='/api/pandillas/polygon-diagnostics/analysis?'+new URLSearchParams({projectId:report.projectId,diagnosticId:report.id});
  const call=async(method:string)=>{if(ticket!==lease.current)throw Error('POLYGON_ANALYSIS_INTERRUPTED');const request=new AbortController(),stop=()=>request.abort();controller.signal.addEventListener('abort',stop,{once:true});const timer=setTimeout(stop,method==='GET'?20000:290000);try{const r=await fetch(url,{method,credentials:'same-origin',cache:'no-store',signal:request.signal});return {r,body:await r.json()};}finally{clearTimeout(timer);controller.signal.removeEventListener('abort',stop);}};
  const accept=(analysis:any)=>{if(analysis?.version!=='POLYGON_DIAGNOSTIC_ANALYSIS_V1'||analysis.mode==='DESCRIPTIVE'||analysis.result?.model==='descriptive-rules-v1'||!analysis.result?.diagnosticNarrative?.insights?.length)return false;if(ticket===lease.current){setValue(analysis);callbacks.current.onChange(analysis);setMessage('Análisis de IA terminado. Conclusiones y sugerencias incorporadas al informe.');}return true;};
  const check=(response:any)=>{if([401,403].includes(response.r.status))throw Error('POLYGON_DIAGNOSTIC_DENIED');if(!response.r.ok)throw Error(response.body.error??'POLYGON_ANALYSIS_UNAVAILABLE');};
  setMessage('Consultando el análisis guardado…');
  try{
   const saved=await call('GET');check(saved);if(accept(saved.body.analysis))return;
   let state=saved.body.status?.state;
   if(state!=='RUNNING'&&write){
    setMessage('Generando análisis, conclusiones y sugerencias…');
    let response;
    try{response=await call('POST');}catch(error){
     if(controller.signal.aborted||ticket!==lease.current)throw error;
     // A lost response is reconciled by reading the receipt; never send another POST.
     const receipt=await call('GET');check(receipt);if(accept(receipt.body.analysis))return;
     if(receipt.body.status?.state!=='RUNNING')throw Error(receipt.body.status?.failureCode??'POLYGON_ANALYSIS_CONNECTION');
     state='RUNNING';
    }
    if(response){if(accept(response.body.analysis)&&response.r.ok)return;
     if(response.r.status===409&&response.body.error==='POLYGON_ANALYSIS_RUNNING')state='RUNNING';
     else{check(response);throw Error(response.body.error??'POLYGON_NARRATIVE_EMPTY');}
    }
   }
   const deadline=Date.now()+310000;
   while(state==='RUNNING'&&ticket===lease.current&&Date.now()<deadline){
    setMessage('El servidor está generando el análisis. Consultando el resultado sin iniciar otro intento…');
    await new Promise<void>((resolve,reject)=>{const stop=()=>{clearTimeout(timer);reject(Error('POLYGON_ANALYSIS_INTERRUPTED'));};const timer=setTimeout(()=>{controller.signal.removeEventListener('abort',stop);resolve();},4000);controller.signal.addEventListener('abort',stop,{once:true});});
    const receipt=await call('GET');check(receipt);if(accept(receipt.body.analysis))return;
    state=receipt.body.status?.state;if(state!=='RUNNING')throw Error(receipt.body.status?.failureCode??'POLYGON_ANALYSIS_UNAVAILABLE');
   }
   throw Error(state==='RUNNING'?'POLYGON_ANALYSIS_RUNNING':'POLYGON_ANALYSIS_UNAVAILABLE');
  }catch(error){if(ticket===lease.current){const code=error instanceof Error&&/^[A-Z][A-Z0-9_]+$/.test(error.message)?error.message:controller.signal.aborted||error instanceof Error&&['AbortError','TimeoutError'].includes(error.name)?'POLYGON_ANALYSIS_TIMEOUT':'POLYGON_ANALYSIS_CONNECTION';
   const reason=/HTTP_403|AUTH|DENIED/.test(code)?'El proveedor o la sesión rechazó el acceso.':/HTTP_429/.test(code)?'El proveedor alcanzó su cuota de consultas.':/TIMEOUT|RUNNING/.test(code)?'El análisis no terminó dentro del tiempo de espera.':'No se pudo completar el análisis.';
   setMessage(reason+' Código: '+code+'. Las fuentes guardadas se conservan. Puede reintentar el análisis; no se iniciará otro intento automáticamente.');}}
  finally{if(ticket===lease.current){locked.current=false;setBusy(false);callbacks.current.onBusy(false);}}
 }
 useEffect(()=>{
  const key=JSON.stringify([report.projectId,report.id,report.supplements?.fingerprint,report.programSelection?.revision]);
  if(binding.current!==key){binding.current=key;setValue(null);callbacks.current.onChange(null);}
  if(!paused)void query(true);
  return()=>{lease.current++;locked.current=false;abort.current?.abort();setBusy(false);callbacks.current.onBusy(false);};
 },[report.id,report.projectId,report.supplements?.fingerprint,report.programSelection?.revision,paused]);
 return <section className="space-y-3 rounded border border-cyan-800 p-4" aria-label="Análisis integrado de fuentes"><h3 className="text-lg font-bold">Conclusiones del diagnóstico</h3><p className="text-sm text-slate-400">La síntesis descriptiva ya está en el informe. La IA analiza las estadísticas, los perfiles agregados del catálogo y las referencias guardadas. La generación de conclusiones y sugerencias con IA es obligatoria. Los fallos transitorios se reintentan con otro modelo autorizado; no se sustituyen por reglas descriptivas. No se envían fichas personales, relatos privados ni filas clínicas. El análisis se incorpora automáticamente al borrador descargable para su revisión y edición por el analista.</p>
 <p role="status">{message}</p>
 {!value&&<button aria-busy={busy} type="button" disabled={busy||paused} onClick={()=>void query(true)} className="rounded border border-cyan-700 px-3 py-2 disabled:opacity-40">{busy?'Análisis en proceso…':'Reintentar análisis'}</button>}
 {value&&<><p>{value.mode==='DESCRIPTIVE'?'Conclusiones descriptivas sin IA · pendientes de revisión':'Propuestas de IA pendientes de revisión'} · {new Date(value.createdAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}</p>
 {value.result.diagnosticNarrative?.insights.map((insight,index)=><article key={'insight'+index} className="space-y-2 rounded border border-cyan-800 p-3"><h4 className="font-bold">Interpretación y sugerencia por revisar</h4><p>{insight.finding}</p><p>{insight.interpretation}</p><p><strong>Sugerencia: </strong>{insight.suggestion}</p><p><strong>Verificaciones y límites: </strong>{insight.limitations}</p><p>Mapa de contraste: {insight.map} · Referencias: {insight.referenceIds.join(', ')||'sin referencia metodológica seleccionada'}</p>{insight.programIds.length>0&&<p>Opciones seleccionadas: {insight.programIds.map(id=>report.programSelection?.programs.find(p=>p.id===id)).filter(Boolean).map(p=>p!.institution+' · '+p!.name).join('; ')}</p>}{insight.support.map((s,i)=><blockquote key={i} className="border-l border-cyan-700 pl-3">{s.quote}<cite className="block text-xs">Fuente {s.source} · SHA256 {s.inputSha256}</cite></blockquote>)}</article>)}
 {value.result.relations.length?value.result.relations.map((relation,index)=><article key={index} className="rounded border border-slate-700 p-3"><h4>{relation.kind==='POSSIBLE_CONTRADICTION'?'Posible contradicción por revisar':relation.kind==='HYPOTHESIS_TO_TEST'?'Línea de contraste propuesta':'Coincidencia temática propuesta'}</h4>{relation.support.map((support,i)=><blockquote key={i} className="m-2 border-l border-cyan-700 pl-3"><p>{support.quote}</p><cite>Fuente: {support.source} · insumo {support.taskIndex+1}</cite></blockquote>)}</article>):<p>No se propusieron relaciones; esto no acredita ausencia de patrones o contradicciones.</p>}</>}
 </section>;
}
