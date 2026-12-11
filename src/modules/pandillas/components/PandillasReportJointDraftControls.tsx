'use client';
import {useEffect,useRef} from 'react';
import type {JointDraftSelection} from '@/services/pandillasReportJointDraftService';
import {requestReportJointDraft} from '../pandillasReportJointDraftClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {useReportJointSelection} from './PandillasReportJointSelection';
import {PandillasReportCrossSourceControls} from './PandillasReportCrossSourceControls';
import {PandillasReportSavedProposalsControls} from './PandillasReportSavedProposalsControls';
import {PandillasReportExportReadinessControls} from './PandillasReportExportReadinessControls';
import {PandillasReportReviewedInputControls} from './PandillasReportReviewedInputControls';
import {PandillasReportFindingSupportReviewControls} from './PandillasReportFindingSupportReviewControls';
export function PandillasReportJointSelectionSummary(){
 const basket=useReportJointSelection();if(!basket)return null;
 return <><p role="status">{basket.notice}</p><button type="button" onClick={basket.clear}>Vaciar selección conjunta</button>
  <PandillasReportReviewedInputControls/>
  <PandillasReportFindingSupportReviewControls projectId={basket.projectId} version={basket.version} references={basket.selection.reviewedRefs??[]} selectedReviews={basket.selection.supportReviewRefs} onSelectReview={ref=>basket.toggleSupportReview(basket.projectId,basket.version,ref)}/>
  {!!basket.selection.supportReviewRefs?.length&&<ul>{basket.selection.supportReviewRefs.map(r=><li key={r.reviewId}>Revisión seleccionada: {r.findingId} · {r.claimField} · {r.reviewId} <button type="button" onClick={()=>basket.toggleSupportReview(basket.projectId,basket.version,r)}>Quitar revisión seleccionada</button></li>)}</ul>}
  <PandillasReportJointDraftControls projectId={basket.projectId} version={basket.version} selection={basket.selection} disabled={!basket.selection.runId&&!basket.selection.reviewedRefs?.length}/>
  <PandillasReportCrossSourceControls projectId={basket.projectId} version={basket.version} runId={basket.selection.runId} taskIndices={basket.selection.taskIndices}/>
  <PandillasReportSavedProposalsControls projectId={basket.projectId} version={basket.version}/>
  <PandillasReportExportReadinessControls projectId={basket.projectId} version={basket.version} selection={basket.selection}/></>;
}
/** Receives explicit selections from its parent; never reads or starts acquisitions. */
export function PandillasReportJointDraftControls({projectId,version,selection,disabled=false}:{projectId:string;version:number;selection:JointDraftSelection;disabled?:boolean}){
 const scope=JSON.stringify([projectId,version,selection,disabled]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;text?:string;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const count=(selection.reviewedRefs?.length??0)+(selection.proposalIds?.length??0)+selection.taskIndices.length+selection.receiptIds.length+selection.citations.reduce((n,c)=>n+c.citationIds.length,0);
 async function prepare(){if(disabled||!count||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),90000);
  try{const text=await requestReportJointDraft(projectId,version,selection,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({text});}
  catch{if(isCurrent())setState({message:'No se pudo completar la composición. No se certificó ni publicó ningún informe.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Borrador conjunto del informe" className="space-y-2 rounded border border-slate-700 p-3">
  <p>Selección conjunta: {selection.taskIndices.length} tareas de fuentes, {selection.citations.reduce((n,c)=>n+c.citationIds.length,0)} citas y {selection.receiptIds.length} láminas y {selection.proposalIds?.length??0} propuestas guardadas; {selection.reviewedRefs?.length??0} insumos con revisión vinculada; {selection.supportReviewRefs?.length??0} revisiones humanas de soporte.</p>
  <p>Requiere permiso para generar informes y acceso vigente a cada insumo. La composición queda pendiente de revisión; no inicia barridos, aprueba hechos ni publica.</p>
  <button aria-busy={!!(state?.pending)} type="button" disabled={disabled||!count||state?.pending} onClick={()=>void prepare()}>Preparar borrador conjunto</button>
  <div role="status">{state?.pending?'Componiendo y comprobando los insumos…':state?.message}</div>
  {state?.text&&<><p>Borrador conjunto pendiente de revisión.</p>{state.text.length>30000&&<p>Vista limitada a 30000 caracteres.</p>}<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.text.slice(0,30000)}</pre></>}
 </section>;
}
