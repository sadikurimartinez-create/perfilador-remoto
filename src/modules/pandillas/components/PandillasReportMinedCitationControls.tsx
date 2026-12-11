'use client';
import {useEffect,useRef,useState} from 'react';
import type {ReportEvidenceView} from '../pandillasReportEvidenceContract';
import {projectMinedCitations} from '../pandillasReportMinedCitationView';
import {requestMinedCitationDraft} from '../pandillasReportMinedCitationClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {useReportJointSelection} from './PandillasReportJointSelection';
const labels:Record<string,string>={CANDIDATES_FOR_REVIEW:'Terminada, pendiente de revisión',PARTIAL_REQUIRES_REVIEW:'Parcial, quedan lotes pendientes',LIMIT_REQUIRES_SELECTION:'Requiere reducir la selección documental',NO_EXTRACTABLE_TEXT:'Sin texto extraíble',FAILED:'No se completó',NOT_PERFORMED:'Sin minería registrada'};
export function PandillasReportMinedCitationControls({view}:{view:ReportEvidenceView}){
 const basket=useReportJointSelection();
 let projected:ReturnType<typeof projectMinedCitations>|null=null;try{projected=projectMinedCitations(view.payload);}catch{}
 const [selected,setSelected]=useState<string[]>([]),controller=useRef<AbortController|null>(null),boundary=JSON.stringify([view.projectId,view.draftVersion,view.runId,view.taskIndex,projected]);
 useEffect(()=>{setSelected([]);},[boundary]);
 const ids=selected.filter(id=>projected?.candidates.some(c=>c.citationId===id)).sort(),scope=JSON.stringify([boundary,ids]);
 const quoteChars=ids.reduce((sum,id)=>sum+(projected?.candidates.find(c=>c.citationId===id)?.quote.length??0),0);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;text?:string;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 async function prepare(){if(!ids.length||ids.length>5||quoteChars>8000||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),60000);
  try{const text=await requestMinedCitationDraft(view.projectId,view.draftVersion,view.runId,view.taskIndex,ids,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({text});}catch{if(isCurrent())setState({message:'No se pudo verificar o preparar la selección de citas.'});}finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 if(!projected)return <p>No fue posible verificar los candidatos documentales.</p>;
 return <section aria-label="Citas documentales propuestas por IA" className="space-y-2 border-t border-slate-700 pt-3"><p>Minería: {labels[projected.status]} · {projected.candidates.length} candidatos. Las etiquetas son propuestas de IA, pendientes de cotejo y revisión; no hechos acreditados.</p>
  {!projected.candidates.length&&<p>Sin candidatos disponibles; esto no prueba ausencia de información.</p>}
  <fieldset><legend>Citas para un borrador · hasta cinco y 8000 caracteres en total</legend>{projected.candidates.map((c,i)=><article key={c.citationId} className="rounded border border-slate-700 p-2"><label><input type="checkbox" aria-label={`Seleccionar cita ${i+1}`} checked={ids.includes(c.citationId)} disabled={!ids.includes(c.citationId)&&(ids.length>=5||quoteChars+c.quote.length>8000)} onChange={e=>setSelected(prior=>e.target.checked?[...prior,c.citationId]:prior.filter(id=>id!==c.citationId))}/>{c.proposedCategory} · propuesta de IA</label><blockquote className="whitespace-pre-wrap break-words">{c.quote}</blockquote><p className="text-xs break-words">Documento {c.documentId} · revisión {c.revision} · {c.kind} {c.number}<br/>SHA256 {c.sourceSha256}<br/>Cita {c.citationId}</p></article>)}</fieldset>
  <p>Elegir citas requiere permiso para generar informes. No registra aprobación, certificación ni publicación.</p>
  <button aria-busy={!!(state?.pending)} type="button" disabled={!ids.length||state?.pending} onClick={()=>void prepare()}>Preparar borrador con citas seleccionadas</button>
  {basket&&<button type="button" onClick={()=>basket.setCitations(view.projectId,view.draftVersion,view.runId,view.taskIndex,ids)}>Usar esta selección de citas en el borrador conjunto</button>}
  <div role="status">{state?.pending?'Preparando citas…':state?.message}</div>{state?.text&&<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.text}</pre>}
 </section>;
}
