'use client';
import {useEffect,useRef,useState} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import type {ReportPlateReceiptsView} from '../pandillasReportPlateReceiptsClient';
import {requestReportMapDocument} from '../pandillasReportMapDocumentClient';
import {useReportJointSelection} from './PandillasReportJointSelection';
export function PandillasReportMapDocumentSelectionControls({view}:{view:ReportPlateReceiptsView}){
 const basket=useReportJointSelection();
 const [selected,setSelected]=useState<string[]>([]),controller=useRef<AbortController|null>(null);
 const eligible=view.items.filter(r=>r.artifactReadEnabled),ids=selected.filter(id=>eligible.some(r=>r.receiptId===id)).sort();
 const selectionBoundary=JSON.stringify([view.projectId,view.draftVersion,view.items.map(r=>[r.receiptId,r.svgSha256,r.manifestSha256,r.artifactReadEnabled])]);
 useEffect(()=>{setSelected([]);},[selectionBoundary]);
 const scope=JSON.stringify([view.projectId,view.draftVersion,view.items,ids]);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;text?:string;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const query=async()=>{if(!ids.length||ids.length>3||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),60000);
  try{const text=await requestReportMapDocument(view.projectId,view.draftVersion,ids,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({text});}
  catch(e){if(isCurrent())setState({message:abort.signal.aborted?'La composición no terminó a tiempo.':e instanceof Error?e.message:'No fue posible preparar el borrador de láminas.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 if(!view.items.length)return null;
 return <section aria-label="Selección de láminas para borrador documental" className="space-y-2 border-t border-slate-700 pt-3">
  <fieldset><legend>Láminas para el borrador documental · hasta tres</legend>{view.items.map((r,i)=><label key={r.receiptId} className="block">
   <input type="checkbox" aria-label={`Seleccionar lámina ${i+1} para borrador`} checked={ids.includes(r.receiptId)} disabled={!r.artifactReadEnabled||!ids.includes(r.receiptId)&&ids.length>=3}
    onChange={e=>setSelected(prior=>e.target.checked?[...prior,r.receiptId]:prior.filter(id=>id!==r.receiptId))}/>{` Lámina ${i+1} · Colonias y radios · ${r.generatedAt}`}{!r.artifactReadEnabled?' · Admisión pendiente':''}
  </label>)}</fieldset>
  <p className="text-xs">La selección solicita composición de borrador con GENERATE_REPORT. No aprueba el informe final. Hasta 1 MiB de SVG en conjunto; el servidor vuelve a comprobar cada lámina.</p>
  <button aria-busy={!!(state?.pending)} type="button" disabled={!ids.length||state?.pending} onClick={()=>void query()}>Preparar borrador con láminas seleccionadas</button>
  {basket&&<button type="button" onClick={()=>basket.setMaps(view.projectId,view.draftVersion,ids)}>Usar esta selección de láminas en el borrador conjunto</button>}
  <div role="status">{state?.pending&&'Componiendo borrador de láminas…'}{state?.message}</div>
  {state?.text&&<><p>Borrador compuesto con Document Engine, con las láminas seleccionadas. Pendiente de revisión; sin certificación o publicación.</p><pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{state.text.slice(0,30000)}</pre>{state.text.length>30000&&<p>Vista limitada a 30000 caracteres.</p>}</>}
 </section>;
}
