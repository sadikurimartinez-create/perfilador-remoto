'use client';
import {useEffect,useRef} from 'react';
import type {JointDraftSelection} from '@/services/pandillasReportJointDraftService';
import {requestDraftExportReadiness,type DraftExportReadiness} from '../pandillasReportExportReadinessClient';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {SELECTED_FINAL_BINDING_LABELS} from '../pandillasReportSelectedFinalBindingContract';
const labels:Record<string,string>={GEOGRAPHY_INVALID_OR_MISSING:'Geografía canónica válida no incorporada.',HYPOTHESIS_NOT_FORMULATED:'Hipótesis humana formalizada no incorporada.',VALID_EVIDENCE_MISSING:'Evidencias utilizables no incorporadas; los archivos y citas por sí solos no las sustituyen.',VALID_FINDING_MISSING:'Hallazgos sustentados y trazables no incorporados.',SUPPORTED_ANALYSIS_MISSING:'Análisis sustentado y revisado no incorporado.'};
export function PandillasReportExportReadinessControls({projectId,version,selection}:{projectId:string;version:number;selection:JointDraftSelection}){
 const scope=JSON.stringify([projectId,version,selection]),controller=useRef<AbortController|null>(null),[state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;view?:DraftExportReadiness;message?:string}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const count=selection.taskIndices.length+selection.citations.length+selection.receiptIds.length+(selection.proposalIds?.length??0)+(selection.reviewedRefs?.length??0),hasContext=!!selection.runId||!!selection.reviewedRefs?.length;
 async function inspect(){if(!count||!hasContext||controller.current)return;const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),90000);
  try{const view=await requestDraftExportReadiness(projectId,version,selection,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({view});}catch{if(isCurrent())setState({message:'No se pudo comprobar el borrador actual. No se generó ningún archivo.'});}finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}}
 return <section aria-label="Preparación del borrador para exportación" className="space-y-2 border-t border-slate-700 pt-3">
  <button aria-busy={!!(state?.pending)} type="button" disabled={!count||!hasContext||state?.pending} onClick={()=>void inspect()}>Comprobar requisitos de exportación</button>
  <p>Evalúa únicamente el borrador seleccionado mediante los controles existentes. No examina todo el expediente, descarga archivos ni certifica el informe.</p>
  <div role="status">{state?.pending?'Comprobando estructura y requisitos del borrador…':state?.message}</div>
  {state?.view&&<><p>Estructura documental: {state.view.structural.valid?'válida para composición':'requiere correcciones'}. Esto no autoriza exportación institucional.</p>
   <p>{!state.view.institutionalInputBinding?'Contrato de entrada institucional no comprobado en esta respuesta.':state.view.institutionalInputBinding.status==='BLOCKED_BY_INPUT_READINESS'?'El contrato real del exportador rechaza el borrador: faltan insumos institucionales admitidos.':'El modelo de entrada pudo construirse; todavía requiere autorización y generación gobernada.'}</p>
   {state.view.selectedSourceBinding&&<><p>Cotejo con la fuente persistida autorizada: {state.view.selectedSourceBinding.allSelectedMatched?'coinciden los campos nativos seleccionados':'hay correspondencias pendientes'}. La coincidencia no acredita autoridad de origen ni admisión institucional.</p><ul>{state.view.selectedSourceBinding.items.map(i=><li key={i.reference.source+':'+i.reference.id}>{i.reference.source} · {i.reference.id}: {i.status==='MATCHED_PERSISTED_FIELDS'?'campos coincidentes':i.status==='NORMALIZED_OR_CHANGED_FIELDS'?'campos normalizados o distintos':i.status==='CHANNEL_NOT_PROJECTED'?'canal pendiente de incorporar a la fuente autorizada':'registro no encontrado en la proyección autorizada'}</li>)}</ul></>}
   {state.view.selectedFinalBinding&&<><p>Vínculo con insumos ya elegibles en la entrada institucional: {state.view.selectedFinalBinding.allMatchedExistingEligibleInput?'coinciden todos los insumos seleccionados':'hay vínculos pendientes'}. Este cotejo no crea admisiones ni autentica independientemente el origen.</p>
    <ul>{state.view.selectedFinalBinding.items.map(i=><li key={i.reference.source+':'+i.reference.id}>{i.reference.source} · {i.reference.id}: {SELECTED_FINAL_BINDING_LABELS[i.status]}</li>)}</ul></>}
   <ul>{state.view.readiness.blockingReasons.map((b,i)=><li key={i}>{labels[b.code]??`Requisito pendiente ${b.code}`} <span className="text-xs">({b.domain})</span></li>)}</ul>
   {state.view.institutionalInputBinding?.finalDocumentModelBuilt===true&&<p>Modelo final compuesto con los motores institucionales existentes. Aún falta materializar y revisar Word y PDF; no se generaron archivos ni se autorizó su publicación.</p>}
   <p>La comprobación del contrato no genera el documento final. Siguen pendientes la admisión de insumos, la revisión analítica y la frontera de generación gobernada.</p></>}
 </section>;
}
