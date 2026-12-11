'use client';
import {useEffect,useRef} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestStreetViewReportData,type ReportStreetViewProgress} from '../pandillasReportStreetViewClient';
export function PandillasReportStreetViewControls({projectId,version,runId,taskIndex}:{projectId:string;version:number;runId:string;taskIndex:number}){
 const scope=JSON.stringify([projectId,version,runId,taskIndex]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;message?:string;progress?:ReportStreetViewProgress;batchText?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const query=async(from:number|null)=>{
  if(controller.current)return;const abort=new AbortController();controller.current=abort;
  const progress=from===null?undefined:state?.progress;setState({pending:true,progress});const timer=setTimeout(()=>abort.abort(),30000);
  try{const view=await requestStreetViewReportData(projectId,version,runId,taskIndex,from,abort.signal);
   if(isCurrent()&&!abort.signal.aborted)setState(from===null?{progress:view.payload as ReportStreetViewProgress}:{progress,batchText:JSON.stringify(view.payload,null,2)});
  }catch(error){if(isCurrent())setState({message:abort.signal.aborted?'La consulta no terminó a tiempo.':error instanceof Error?error.message:'No fue posible consultar el barrido.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 const p=state?.progress;
 return <section aria-label="Avance de Street View" className="mt-3 border border-slate-700 rounded p-3 space-y-2">
  <button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending} onClick={()=>void query(null)} className="rounded border border-slate-600 px-3 py-2">Consultar avance de Street View</button>
  <p className="text-xs">Consulta del barrido guardado de la tarea seleccionada. No inicia ni repite consultas a Google.</p>
  <div role="status" aria-live="polite">{state?.pending&&<p>Verificando avance y acceso…</p>}{state?.message&&<p>{state.message}</p>}
   {p&&<>
    <p>{p.processed} de {p.totalSamples} puntos procesados · {p.remainingSamples} pendientes.</p>
    <p>{p.counts.analyzed} observados · {p.counts.noImagery} sin imágenes · {p.counts.outsideArea} fuera del radio · {p.counts.duplicates} panoramas repetidos · {p.counts.failed} fallidos.</p>
    {p.status==='RECONCILIATION_REQUIRED'?<p>Un lote quedó con ejecución incierta. Requiere revisión antes de continuar; no se repetirá automáticamente.</p>:
     p.status==='COMPLETED'?<p>Plan de puntos terminado. Los huecos y fallos siguen pendientes de revisión; no acredita cobertura visual continua.</p>:<p>Quedan puntos por adquirir.</p>}
    <p>{p.batchCount} {p.batchCount===1?'lote guardado':'lotes guardados'}. {p.omittedBatches>0&&`${p.omittedBatches} fuera de esta lista limitada.`}</p>
    <ul>{p.batches.map(b=><li key={b.from}><button aria-busy={!!(state.pending)} type="button" disabled={state.pending} onClick={()=>void query(b.from)} className="underline">Consultar lote: puntos {b.from+1} a {b.end}</button></li>)}</ul>
    <button type="button" disabled className="rounded border border-slate-600 px-3 py-2 opacity-50">Continuar barrido</button>
    <p className="text-xs">La continuación aún no está habilitada: requiere validar el territorio y los permisos de ejecución. Consultar los lotes no modifica el recibo inicial ni completa el informe.</p>
   </>}
  </div>
  {state?.batchText&&<><p>Lote guardado, pendiente de revisión humana. Fechas de captura y adquisición no equivalen a fecha del hecho.</p>
   {state.batchText.length>30000&&<p>Vista limitada a 30000 caracteres; se conserva el lote original completo.</p>}
   <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.batchText.slice(0,30000)}</pre></>}
 </section>;
}
