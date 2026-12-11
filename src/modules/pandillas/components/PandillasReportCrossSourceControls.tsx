'use client';
import {useEffect,useRef,useState} from 'react';
import {analyticalReportChapter} from '../pandillasReportOutline';
import {requestReportCrossSourceDraft} from '../pandillasReportCrossSourceClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
export function PandillasReportCrossSourceControls({projectId,version,runId,taskIndices}:{projectId:string;version:number;runId:string;taskIndices:number[]}){
 const [chapterId,setChapterId]=useState('');
 const scope=JSON.stringify([projectId,version,runId,taskIndices,chapterId]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;text?:string;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 async function propose(){if(taskIndices.length<2||taskIndices.length>5||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),90000);
  try{const text=await requestReportCrossSourceDraft(projectId,version,runId,taskIndices,abort.signal,chapterId||undefined);if(isCurrent()&&!abort.signal.aborted)setState({text});}
  catch{if(isCurrent())setState({message:'El cruce no pudo confirmarse. No se reintenta automáticamente; revise el estado antes de otro intento.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Cruce propuesto de insumos" className="space-y-2 border-t border-slate-700 pt-3">
  <p>Seleccione entre dos y cinco tareas de fuentes para el borrador conjunto. Esta acción consulta IA con esos resultados adquiridos; no inicia otro barrido. Las citas documentales y láminas seleccionadas por separado no forman parte de este cruce.</p>
  <label>Sección de la propuesta <select value={chapterId} onChange={e=>setChapterId(e.target.value)}><option value="">Cruce general · integración de hallazgos</option>{['2','3','4','5','6','7','8','9','10'].map(id=><option key={id} value={id}>{id}. {analyticalReportChapter(id)!.title}</option>)}</select></label>
  <p>Para una sección específica, seleccione únicamente tareas de sus fuentes; el servidor comprueba su compatibilidad. La sección no acredita pertinencia ni corroboración.</p>
  <button aria-busy={!!(state?.pending)} type="button" disabled={taskIndices.length<2||taskIndices.length>5||!runId||state?.pending} onClick={()=>void propose()}>Proponer cruce de tareas con IA</button>
  <p>Propone coincidencias, posibles contradicciones y líneas de contraste con citas literales. Conserva una propuesta privada pendiente de revisión; requiere escritura y permiso para generar informes. No corrobora hechos, calcula probabilidades ni aprueba el informe.</p>
  <div role="status">{state?.pending?'Consultando IA y comprobando las citas…':state?.message}</div>
  {state?.text&&<><p>Propuestas pendientes de revisión. No incorporadas automáticamente al informe final.</p>{state.text.length>30000&&<p>Vista limitada a 30000 caracteres.</p>}<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.text.slice(0,30000)}</pre></>}
 </section>;
}
