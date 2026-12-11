'use client';
import {useEffect,useRef,useState} from 'react';
import {useReportJointSelection} from './PandillasReportJointSelection';
import {PandillasReportFinalGenerationControls} from './PandillasReportFinalGenerationControls';
import {requestPandillasSelectedAnalyses} from '../pandillasReportFinalGenerationClient';
import type {ReviewedInputRef} from '../pandillasReportReviewedInputContract';
export function PandillasReportSelectedGenerationControls(){
 const basket=useReportJointSelection();if(!basket)return null;
 const refs=basket.selection.reviewedRefs??[];
 return <SelectedGeneration key={JSON.stringify([basket.projectId,basket.version,refs])} projectId={basket.projectId} version={basket.version} refs={refs}/>;
}
function SelectedGeneration({projectId,version,refs}:{projectId:string;version:number;refs:ReviewedInputRef[]}){
 const [analyses,setAnalyses]=useState<Array<{id:string;title:string}>>([]),[chosen,choose]=useState<string[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const mounted=useRef(true),controller=useRef<AbortController|null>(null),lock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();};},[]);
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);choose([]);setAnalyses([]);
  const abort=new AbortController();controller.current=abort;const timeout=setTimeout(()=>abort.abort(),30000);
  try{const result=await requestPandillasSelectedAnalyses(projectId,version,abort.signal);if(!mounted.current||abort.signal.aborted)return;setAnalyses(result.analyses);
   setNotice(result.status==='BLOCKED'?'El expediente aún no reúne los insumos institucionales necesarios.':result.analyses.length?`Seleccione hasta diez análisis revisados. ${result.omittedCount?'Hay más análisis que no se muestran en esta lista.':''}`:'No hay análisis revisados disponibles.');
  }catch{if(mounted.current)setNotice('No se pudo comprobar el catálogo de análisis. No se inició ninguna generación.');}
  finally{clearTimeout(timeout);lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <section aria-label="Informe de los insumos seleccionados" className="border-t border-slate-700 pt-3 space-y-2">
  <h4 className="font-semibold">Informe de la selección revisada</h4>
  <p>Incluye los insumos revisados elegidos y los análisis que marque aquí. Los capítulos y mapas se reconstruyen para ese alcance; las propuestas pendientes, citas de minería y láminas del borrador no se incorporan automáticamente.</p>
  {!refs.length?<p>Seleccione primero evidencias y hallazgos revisados.</p>:<>
   <button aria-busy={busy} type="button" disabled={busy} onClick={()=>void load()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">{busy?'Consultando análisis…':'Consultar análisis revisados'}</button>
   {analyses.map(row=><label key={row.id} className="flex gap-2"><input type="checkbox" checked={chosen.includes(row.id)} disabled={busy||!chosen.includes(row.id)&&chosen.length>=10} onChange={e=>choose(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))}/>{row.title}</label>)}
   {!!chosen.length&&<PandillasReportFinalGenerationControls projectId={projectId} version={version} inputKey={JSON.stringify([refs,chosen])} savedMatches={true} disabled={busy} selection={{reviewedRefs:refs,analysisIds:chosen}}/>}
  </>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
