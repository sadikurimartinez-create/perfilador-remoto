'use client';
import {ReportActionHelp} from './PandillasReportWorkflow';
import {useEffect,useRef} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestReportPreparation} from '../pandillasReportPreparationClient';
import {REPORT_PREPARATION_BLOCKERS,type ReportPreparationView} from '../pandillasReportPreparationContract';
import {REPORT_SOURCE_CATALOG} from '../pandillasReportPlan';
type State={status:'PENDING'|'FAILED'|'CHECKED';result?:ReportPreparationView;message?:string};
export function PandillasReportPreparationControls({projectId,version,inputKey,savedMatches,disabled,gangLabels={}}:{
  projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean;
  gangLabels?:Readonly<Record<string,string>>;
}){
  const scope=JSON.stringify([projectId,version,inputKey,savedMatches,disabled]);
  const [state,setState,isCurrent]=useScopedPandillasAnalysis<State>(scope),controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
  const check=async()=>{
    if(!projectId||!version||!savedMatches||disabled||controller.current)return;
    const abort=new AbortController();controller.current=abort;setState({status:'PENDING'});
    const timeout=setTimeout(()=>abort.abort(),30000);
    try{const result=await requestReportPreparation(projectId,version,abort.signal);
      if(isCurrent()&&!abort.signal.aborted)setState({status:'CHECKED',result});
    }catch(error){if(isCurrent())setState({status:'FAILED',message:abort.signal.aborted?'La comprobación no terminó a tiempo. No se ejecutó ningún barrido.':error instanceof Error?error.message:'No fue posible comprobar el plan.'});}
    finally{clearTimeout(timeout);if(controller.current===abort)controller.current=null;}
  };
  return <section aria-label="Preparación de los barridos" className="border-t border-slate-700 pt-3 space-y-2">
    <button type="button" disabled={disabled||!projectId||!version||!savedMatches||state?.status==='PENDING'} onClick={()=>void check()}
      className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Comprobar preparación del borrador</button><ReportActionHelp label="Comprobar preparación">Revisa versión, accesos y requisitos generales. No consulta proveedores. La autorización del ensayo limitado se revalida al ejecutar.</ReportActionHelp>
    {!savedMatches&&<p>Guarde o cargue los campos y las pandillas antes de comprobar su preparación.</p>}
    {state?.status==='PENDING'&&<p role="status">Comprobando preparación…</p>}
    {state?.status==='FAILED'&&<p role="status">{state.message}</p>}
    {state?.result&&<div role="status" className="space-y-2">
      <strong>El plan tiene requisitos pendientes. No se ejecutaron barridos.</strong>
      <p>Versión {state.result.draftVersion}. Fuentes solicitadas: {state.result.sourceRequests.map(r=>REPORT_SOURCE_CATALOG.find(s=>s.id===r.source)!.label).join(', ')||'Sin selección'}.</p>
      <ul className="list-disc pl-5 max-h-64 overflow-y-auto">{state.result.blockers.map((b,index)=><li key={index} className="break-words">
        {b.gangId?`Pandilla ${Object.hasOwn(gangLabels,b.gangId)?gangLabels[b.gangId]:b.gangId}: `:''}{b.source?`${REPORT_SOURCE_CATALOG.find(s=>s.id===b.source)!.label}: `:''}{REPORT_PREPARATION_BLOCKERS[b.code]}
      </li>)}</ul>
      {state.result.blockers.some(b=>b.code.startsWith('TERRITORY_'))&&<p><a href="#pandillas-territory-review" className="underline">Ir a la revisión de colonias del borrador</a>. Comprobar referencias o polígonos no guarda vínculos ni aprueba territorios.</p>}
      <details><summary>Recibo de comprobación</summary><p>{state.result.inspectionId} · {state.result.checkedAt}. Comprobación puntual; no es autorización para ejecutar ni certificado de informe.</p></details>
    </div>}
  </section>;
}
