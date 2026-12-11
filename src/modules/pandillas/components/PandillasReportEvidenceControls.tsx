'use client';
import {useEffect,useRef,useState} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestReportEvidence,requestReportDocumentDraft} from '../pandillasReportEvidenceClient';
import type {ReportEvidenceView} from '../pandillasReportEvidenceContract';
import {REPORT_SOURCE_CATALOG} from '../pandillasReportPlan';
import {PandillasReportStreetViewControls} from './PandillasReportStreetViewControls';
import {PandillasReportMinedCitationControls} from './PandillasReportMinedCitationControls';
import {PandillasScinceEvidenceSummary} from './PandillasScinceEvidenceSummary';
export function PandillasReportEvidenceControls({projectId,version,runId,taskCount,hasStreetView=false,historical=false}:{projectId:string;version:number;runId:string;taskCount:number;hasStreetView?:boolean;historical?:boolean}){
 const [task,setTask]=useState(1),controller=useRef<AbortController|null>(null);
 const scope=JSON.stringify([projectId,version,runId,task,historical]);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;message?:string;view?:ReportEvidenceView;draftText?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const valid=Number.isSafeInteger(task)&&task>=1&&task<=taskCount;
 const query=async()=>{
  if(!valid||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),30000);
  try{const view=await requestReportEvidence(projectId,version,runId,task-1,abort.signal,historical);if(isCurrent()&&!abort.signal.aborted)setState({view});}
  catch(error){if(isCurrent())setState({message:abort.signal.aborted?'La consulta no terminó a tiempo.':error instanceof Error?error.message:'No fue posible consultar la evidencia.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 const draft=async()=>{
  if(!state?.view||controller.current)return;const view=state.view,abort=new AbortController();controller.current=abort;setState({view,pending:true});const timer=setTimeout(()=>abort.abort(),30000);
  try{const draftText=await requestReportDocumentDraft(projectId,version,runId,task-1,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({view,draftText});}
  catch(error){if(isCurrent())setState({view,message:abort.signal.aborted?'La preparación no terminó a tiempo.':error instanceof Error?error.message:'No fue posible preparar el anexo.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 const text=state?.view?JSON.stringify(state.view.payload,null,2):'',limit=30000;
 return <section aria-label="Consulta de evidencia por tarea" className="mt-3 space-y-2">
  <label>Tarea (1 a {taskCount}) <input aria-label="Número de tarea de evidencia" type="number" min={1} max={taskCount} value={Number.isFinite(task)?task:''}
   onChange={event=>setTask(event.target.value===''?NaN:Number(event.target.value))} className="w-20 bg-slate-900 border border-slate-600 rounded px-2"/></label>
  <button aria-busy={!!(state?.pending)} type="button" disabled={!valid||state?.pending} onClick={()=>void query()} className="ml-2 rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Consultar evidencia de la tarea</button>
  <p className="text-xs">Solo lectura. Un inicio registrado no garantiza que exista evidencia vinculada.</p>
  <div role="status">{state?.pending&&<p>Verificando acceso e integridad…</p>}{state?.message&&<p>{state.message}</p>}
   {state?.view&&<>
    <p>{REPORT_SOURCE_CATALOG.find(source=>source.id===state.view!.source)!.label} · Pendiente de revisión humana. Registro: {state.view.recordedAt}.</p>
    <p>Contenido adquirido; no es un hecho corroborado ni un informe certificado.</p>
    {text.length>limit&&<p>Vista limitada a {limit} caracteres. La evidencia almacenada conserva el contenido completo admitido.</p>}
    {state.view.source==='scince'?<><PandillasScinceEvidenceSummary payload={state.view.payload}/><details><summary className="cursor-pointer">Detalle técnico de la evidencia</summary><pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{text.slice(0,limit)}</pre></details></>:
     <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{text.slice(0,limit)}</pre>}
    {!historical&&state.view.source==='documents'&&<PandillasReportMinedCitationControls view={state.view}/>}
    {!historical&&<button aria-busy={!!(state.pending)} type="button" disabled={state.pending} onClick={()=>void draft()} className="rounded border border-slate-600 px-3 py-2">Preparar anexo de borrador con esta tarea</button>}
    {state.draftText&&<><p>Anexo compuesto mediante Document Engine. Solo incluye esta tarea; pendiente de revisión y sin autorización de publicación.</p>
      {state.draftText.length>limit&&<p>Vista del anexo limitada a {limit} caracteres.</p>}<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.draftText.slice(0,limit)}</pre></>}
   </>}
  </div>
  {!historical&&valid&&(hasStreetView||state?.view?.source==='streetview')&&<PandillasReportStreetViewControls projectId={projectId} version={version} runId={runId} taskIndex={task-1}/>}
 </section>;
}
