'use client';
import {useEffect,useRef} from 'react';
import {useReportJointSelection} from './PandillasReportJointSelection';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestReviewedInputList,requestR4InputList,type ReviewedInputListing} from '../pandillasReportReviewedInputClient';
export function PandillasReportReviewedInputControls(){
 const basket=useReportJointSelection(),scope=JSON.stringify([basket?.projectId,basket?.version]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;listing?:ReviewedInputListing;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 if(!basket)return null;
 const {projectId,version}=basket;
 async function list(r4=false){if(controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),60000);
  try{const listing=await (r4?requestR4InputList:requestReviewedInputList)(projectId,version,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({listing});}
  catch{if(isCurrent())setState({message:'No se pudo consultar la muestra de revisiones.'});}finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Selección de insumos con revisión vinculada" className="space-y-2 border-t border-slate-700 pt-3">
  <button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending} onClick={()=>void list()}>Consultar insumos con revisión vinculada</button>
  <button aria-busy={!!(state?.pending)} type="button" disabled={state?.pending} onClick={()=>void list(true)}>Consultar fotografías R4 con revisión final</button>
  <p>Muestra limitada, sin orden cronológico garantizado. La vigencia del contenido se comprueba al componer. No acredita integridad del archivo ni habilita su uso como evidencia final.</p>
  <p role="status">{state?.pending?'Consultando revisiones…':state?.message}</p>
  {state?.listing&&<><p>{state.listing.items.length} revisiones en esta muestra.{state.listing.moreAvailable?' Hay más fuera de la muestra.':''}</p>
   {state.listing.schemaVersion==='PANDILLAS_R4_INPUT_LIST_V1'&&<p>Revisiones finales R4 existentes. Esta consulta no las repite ni crea sellos retroactivos; los originales se verifican al componer.</p>}
   {!state.listing.items.length&&<p>No hay revisiones compatibles en esta muestra. No demuestra ausencia de evidencias o revisiones históricas.</p>}
   <ul>{state.listing.items.map(item=>{const selected=basket.selection.reviewedRefs?.some(r=>r.source===item.reference.source&&r.id===item.reference.id);return <li key={item.sealId??item.r4ReviewFingerprint}>
    <span>{item.reference.source} · {item.reference.id} · {item.reviewedAt}. Vigencia pendiente de comprobar. </span>
    <button type="button" aria-pressed={!!selected} onClick={()=>basket.toggleReviewed(projectId,version,item.reference)}>{selected?'Quitar insumo de la selección':'Usar insumo en borrador conjunto'}</button>
   </li>;})}</ul></>}
 </section>;
}
