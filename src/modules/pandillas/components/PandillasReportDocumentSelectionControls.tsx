'use client';
import {useEffect,useRef,useState} from 'react';
import {parseReportDocumentTaskNumbers} from '../pandillasReportDocumentSelection';
import {requestReportDocumentDraftSelection} from '../pandillasReportEvidenceClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {useReportJointSelection} from './PandillasReportJointSelection';
/** Select acquired task results for a document draft; independent of source-file selection. */
export function PandillasReportDocumentSelectionControls({projectId,version,runId,taskCount}:{projectId:string;version:number;runId:string;taskCount:number}){
 const basket=useReportJointSelection();
 const [tasks,setTasks]=useState('1'),controller=useRef<AbortController|null>(null),scope=JSON.stringify([projectId,version,runId,taskCount,tasks]);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;text?:string;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 let valid=false;try{parseReportDocumentTaskNumbers(tasks,taskCount);valid=true;}catch{}
 async function prepare(){if(!valid||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),30000);
  try{const text=await requestReportDocumentDraftSelection(projectId,version,runId,parseReportDocumentTaskNumbers(tasks,taskCount),abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({text});}
  catch{if(isCurrent())setState({message:'No se pudo preparar el anexo de tareas seleccionadas.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Selección de tareas para el anexo" className="mt-3 space-y-2">
  <label>Tareas para el anexo, separadas por comas (hasta 5)<input aria-label="Tareas para el anexo" value={tasks} onChange={e=>setTasks(e.target.value)} className="bg-slate-900 border border-slate-600 rounded px-2"/></label>
  <button aria-busy={!!(state?.pending)} type="button" disabled={!valid||state?.pending} onClick={()=>void prepare()}>Preparar anexo de tareas seleccionadas</button>
  {basket&&<button type="button" disabled={!valid} onClick={()=>basket.setTasks(projectId,version,runId,parseReportDocumentTaskNumbers(tasks,taskCount))}>Usar estas tareas en el borrador conjunto</button>}
  <p>Compone un borrador con resultados adquiridos. Requiere GENERATE_REPORT; no certifica ni publica.</p>
  <div role="status">{state?.pending&&<p>Preparando anexo…</p>}{state?.message&&<p>{state.message}</p>}
   {state?.text&&<><p>Anexo compuesto mediante Document Engine · pendiente de revisión.</p>{state.text.length>30000&&<p>Vista limitada a 30000 caracteres.</p>}<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.text.slice(0,30000)}</pre></>}
  </div></section>;
}
