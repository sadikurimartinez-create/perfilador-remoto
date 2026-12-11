'use client';
import {useEffect,useRef,useState} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestReportReceipts} from '../pandillasReportReceiptsClient';
import type {ReportReceiptsView} from '../pandillasReportReceiptsContract';
import {REPORT_SOURCE_CATALOG} from '../pandillasReportPlan';
import {PandillasReportEvidenceControls} from './PandillasReportEvidenceControls';
import {PandillasReportDocumentSelectionControls} from './PandillasReportDocumentSelectionControls';
const labels:Record<string,string>={RUNNING:'Sin cierre registrado',ACQUIRED:'Adquirido, pendiente de revisión',PARTIAL:'Parcial',UNAVAILABLE:'Sin adquisición utilizable',STOPPED:'Detenido',
  STARTED:'Inicio registrado, sin resultado',EMPTY:'Sin resultados entregados',UNVERIFIED:'Sin verificación suficiente',FAILED:'Falló',NOT_BOUND:'Ejecutor pendiente'};
type Props={projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean};
export function PandillasReportReceiptControls(props:Props){
 const [selectedVersion,setSelectedVersion]=useState(props.version??1);
 useEffect(()=>setSelectedVersion(props.version??1),[props.projectId,props.version]);
 const current=props.version??0,valid=Number.isSafeInteger(selectedVersion)&&selectedVersion>=1&&selectedVersion<=current;
 return <div className="space-y-3">
  <label className="flex flex-wrap items-center gap-2 text-sm">Versión de resultados
   <input aria-label="Versión de resultados" type="number" min={1} max={current||1} value={Number.isFinite(selectedVersion)?selectedVersion:''}
    onChange={e=>setSelectedVersion(e.target.value===''?NaN:Number(e.target.value))} className="w-24 rounded border border-slate-600 bg-slate-900 p-2"/>
   <span className="text-xs text-slate-400">Borrador actual: {current||'sin guardar'}</span>
  </label>
  {valid&&selectedVersion<current&&<p className="text-sm text-cyan-200">Versión anterior · Solo consulta. No modifica el borrador actual ni habilita ejecución o generación.</p>}
  {valid?<ReceiptAtVersion key={`${selectedVersion}:${selectedVersion<current}`} {...props} version={selectedVersion} historical={selectedVersion<current}/>:<p>Elige una versión entre 1 y {current}.</p>}
 </div>;
}
function ReceiptAtVersion({projectId,version,inputKey,savedMatches,disabled,historical=false}:Props&{historical?:boolean}){
  const scope=JSON.stringify([projectId,version,inputKey,savedMatches]);
  const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;message?:string;view?:ReportReceiptsView}>(scope);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
  const query=async()=>{
    if(!projectId||!version||!savedMatches||disabled||controller.current)return;
    const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),30000);
    try{const view=await requestReportReceipts(projectId,version,abort.signal,historical);if(isCurrent()&&!abort.signal.aborted)setState({view});}
    catch(error){if(isCurrent())setState({message:abort.signal.aborted?'La consulta no terminó a tiempo.':error instanceof Error?error.message:'No fue posible consultar los recibos.'});}
    finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
  };
  return <section aria-label="Recibos de adquisición del informe" className="border-t border-slate-700 pt-3 space-y-2">
    <button aria-busy={!!(state?.pending)} type="button" onClick={()=>void query()} disabled={disabled||!projectId||!version||!savedMatches||state?.pending}
      className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Consultar recibos de esta versión</button>
    <p className="text-xs text-slate-400">Consulta de metadatos de su usuario. No inicia ni reintenta barridos. Las evidencias no se almacenan en estos recibos.</p>
    <div role="status" aria-live="polite">
      {state?.pending&&<p>Consultando recibos…</p>}{state?.message&&<p>{state.message}</p>}
      {state?.view&&<>
        {!state.view.receipts.length&&<p>No hay recibos registrados para esta versión. Esto no acredita conexiones ni barridos exitosos.</p>}
        {state.view.hasMore&&<p>Se muestra una selección limitada de cinco recibos; no representa necesariamente los más recientes ni el historial completo.</p>}
        {state.view.receipts.map(r=><article key={r.runId} className="my-2 rounded border border-slate-700 p-2 break-words">
          <p><strong>{labels[r.status]}</strong> · {r.completedTasks}/{r.taskCount} tareas con estado final registrado.</p>
          <p className="text-xs">Recibo {r.runId} · Último registro {r.updatedAt}</p>
          {r.unrecordedTasks>0&&<p>{r.unrecordedTasks} {r.unrecordedTasks===1?'tarea':'tareas'} sin registro de inicio o resultado.</p>}
          <ul className="list-disc pl-5">{r.sourceStates.map(s=><li key={s.source+':'+s.status}>{REPORT_SOURCE_CATALOG.find(source=>source.id===s.source)!.label}: {labels[s.status]} ({s.count}).</li>)}</ul>
          {['RUNNING','STOPPED'].includes(r.status)&&<p>El recibo no permite determinar por sí solo si una consulta externa terminó. Requiere revisión antes de otro intento.</p>}
          <p className="text-xs">Repetición automática bloqueada. No es un informe certificado ni una copia de las evidencias.</p>
          <PandillasReportEvidenceControls projectId={state.view!.projectId} version={state.view!.draftVersion} runId={r.runId} taskCount={r.taskCount} hasStreetView={r.sourceStates.some(s=>s.source==='streetview')} historical={historical}/>
          {!historical&&<PandillasReportDocumentSelectionControls projectId={state.view!.projectId} version={state.view!.draftVersion} runId={r.runId} taskCount={r.taskCount}/>}
        </article>)}
      </>}
    </div>
  </section>;
}
