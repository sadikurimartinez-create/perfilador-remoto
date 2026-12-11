'use client';
import {useEffect,useRef} from 'react';
import {requestSavedCrossSourceProposal,requestSavedCrossSourceProposals,type SavedProposalList} from '../pandillasReportCrossSourceProposalClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {PandillasReportProposalReviewControls} from './PandillasReportProposalReviewControls';
import {useReportJointSelection} from './PandillasReportJointSelection';
export function PandillasReportSavedProposalsControls({projectId,version}:{projectId:string;version:number}){
 const basket=useReportJointSelection();
 const scope=JSON.stringify([projectId,version]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;list?:SavedProposalList;text?:string;proposalId?:string;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 async function query(id?:string){if(controller.current)return;const abort=new AbortController();controller.current=abort;setState({list:state?.list,pending:true});const timer=setTimeout(()=>abort.abort(),60000);
  try{if(id){const text=await requestSavedCrossSourceProposal(projectId,version,id,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({list:state?.list,text,proposalId:id});}else{const list=await requestSavedCrossSourceProposals(projectId,version,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({list});}}
  catch{if(isCurrent())setState({list:state?.list,message:'No se pudo verificar la consulta. El plan, los insumos o los accesos pueden haber cambiado.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Propuestas de cruce guardadas" className="space-y-2 border-t border-slate-700 pt-3">
  <button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending} onClick={()=>void query()}>Consultar mis propuestas guardadas</button>
  <p>Consulta privada de esta versión. No llama a IA ni repite barridos. Abrir una propuesta vuelve a verificar sus insumos y accesos; no la aprueba.</p>
  <div role="status">{state?.pending?'Verificando propuestas guardadas…':state?.message}</div>
  {state?.list&&<><p>Selección limitada a cinco propuestas; no representa necesariamente las más recientes ni el historial completo.</p>{!state.list.items.length&&<p>No hay propuestas en esta consulta. No acredita ausencia de análisis anteriores.</p>}{state.list.moreAvailable&&<p>Hay más propuestas fuera de esta selección.</p>}
   <ul>{state.list.items.map((r,i)=><li key={r.proposalId} className="break-words">Propuesta {i+1} · {r.createdAt} · tareas {r.taskIndices.map(i=>i+1).join(', ')} · {r.chapterId?'sección '+r.chapterId:'cruce general'} · pendiente de revisión <button aria-busy={!!(state.pending)} type="button" disabled={state.pending} onClick={()=>void query(r.proposalId)}>Abrir propuesta {i+1}</button></li>)}</ul></>}
  {state?.text&&<><p>Propuesta recuperada; pendiente de revisión humana.</p>{state.text.length>30000&&<p>Vista limitada a 30000 caracteres.</p>}<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.text.slice(0,30000)}</pre>
   {basket&&state.proposalId&&state.list?.items.some(i=>i.proposalId===state.proposalId)&&<button type="button" onClick={()=>{const item=state.list!.items.find(i=>i.proposalId===state.proposalId)!;basket.toggleProposal(projectId,version,item.runId,item.proposalId);}}>{basket.selection.proposalIds?.includes(state.proposalId)?'Quitar propuesta del borrador conjunto':'Añadir propuesta al borrador conjunto'}</button>}
   {state.proposalId&&<PandillasReportProposalReviewControls key={JSON.stringify([projectId,version,state.proposalId])} projectId={projectId} version={version} proposalId={state.proposalId}/>}</>}
 </section>;
}
