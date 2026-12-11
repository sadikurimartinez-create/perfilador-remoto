'use client';
import {ReportActionHelp} from './PandillasReportWorkflow';
import {useEffect,useRef} from 'react';
import {useScopedPandillasAnalysis} from '../useScopedPandillasAnalysis';
import {requestTerritoryReview,type TerritoryReviewView} from '../pandillasReportTerritoryReviewClient';
import {PandillasTerritoryReviewMap} from './PandillasTerritoryReviewMap';
import {assessTerritoryReview,territoryReviewNextStepLabels} from '../pandillasTerritoryReviewAssessment';
import {compareTerritoryReference} from '../pandillasTerritoryReferenceComparison';
import {buildTerritoryDecisionDossier} from '../pandillasTerritoryDecisionDossier';
const labels:Record<string,string>={INVALID_REFERENCE:'Referencia inválida',VERSION_CONFLICT:'La versión no corresponde',GEOMETRY_QUARANTINED:'Geometría excluida',
 READ_CAPABILITY_REQUIRED:'Lectura territorial aún no configurada',NOT_FOUND:'Colonia no encontrada en esta versión',AMBIGUOUS:'Identidad ambigua',INTEGRITY_FAILURE:'No coincide la evidencia almacenada',TECHNICAL_FAILURE:'Catálogo no disponible para esta revisión',BASE_CARTOGRAPHY_NOT_AUTHORIZED:'Uso de base cartográfica no autorizado'};
export function PandillasReportTerritoryReviewControls({projectId,version,inputKey,savedMatches,disabled,palette={}}:{projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean;palette?:Readonly<Record<string,string>>}){
 const scope=JSON.stringify([projectId,version,inputKey,savedMatches,disabled]),controller=useRef<AbortController|null>(null);
 const [state,setState,isCurrent]=useScopedPandillasAnalysis<{pending?:boolean;message?:string;view?:TerritoryReviewView}>(scope);
 useEffect(()=>()=>{controller.current?.abort();controller.current=null;},[scope]);
 const query=async()=>{
  if(!projectId||!version||!savedMatches||disabled||controller.current)return;
  const abort=new AbortController();controller.current=abort;setState({pending:true});const timer=setTimeout(()=>abort.abort(),45000);
  try{const view=await requestTerritoryReview(projectId,version,abort.signal);if(isCurrent()&&!abort.signal.aborted)setState({view});}
  catch(error){if(isCurrent())setState({message:abort.signal.aborted?'La revisión no terminó a tiempo.':error instanceof Error?error.message:'No fue posible revisar las colonias.'});}
  finally{clearTimeout(timer);if(controller.current===abort)controller.current=null;}
 };
 const color=(id:string)=>/^#[a-f0-9]{6}$/i.test(palette[id]??'')?palette[id]:'#38bdf8';
 const assessment=state?.view?assessTerritoryReview(state.view):null;
 const dossier=state?.view?buildTerritoryDecisionDossier(state.view):null;
 const downloadDossier=()=>{if(!dossier)return;const url=URL.createObjectURL(new Blob([JSON.stringify(dossier,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`revision-territorial-${dossier.projectId}-v${dossier.draftVersion}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return <section id="pandillas-territory-review" aria-label="Revisión técnica de colonias" className="border-t border-slate-700 pt-3 space-y-2">
  <button aria-busy={!!(state?.pending)} type="button" disabled={disabled||!projectId||!version||!savedMatches||state?.pending} onClick={()=>void query()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Revisar colonias del borrador</button><ReportActionHelp label="Revisar colonias">Comprueba las referencias y polígonos de las colonias guardadas. No modifica asociaciones, aprueba radios ni ejecuta barridos.</ReportActionHelp>
  <div role="status" aria-live="polite">{state?.pending&&<p>Verificando versión, accesos y polígonos…</p>}{state?.message&&<p>{state.message}</p>}</div>
  {state?.view&&<>
   <p><strong>Vista técnica de candidatos. No acredita presencia o influencia de una pandilla.</strong></p>
   {state.view.gangs.some(g=>g.items?.some(i=>i.value?.visualizationEligibility==='BASE_CARTOGRAPHY_ONLY'))&&<p role="note">Base cartográfica autorizada: DCAH 2025 · dcah-base-cartography-20261018-01. Las asociaciones pandilla–colonia y los radios siguen pendientes; no habilita barridos ni incorporación al informe final.</p>}
   {dossier&&<details><summary>Expediente técnico para la decisión territorial</summary>
    <p>Proyecto {dossier.projectId} · borrador {dossier.draftVersion}. La revisión de asociaciones y radios sigue pendiente; no habilita barridos.</p>
    <ol className="list-decimal pl-5">{dossier.requiredDecisions.map(text=><li key={text}>{text}</li>)}</ol>
    <p>La descarga conserva las referencias, polígonos completos, centroides y radios calculados. El fundamento documental y la aprobación de la configuración de radios siguen sin comprobarse.</p>
    <p className="text-xs">Contiene información contextual de pandillas. La descarga no autoriza compartirla ni incorporarla al informe final.</p>
    <button type="button" onClick={downloadDossier}>Descargar expediente técnico JSON</button>
   </details>}
   {assessment&&<div className="space-y-2">
    <div className="overflow-x-auto"><table className="w-full text-sm text-left">
     <caption className="text-left font-semibold">Pendientes de revisión por pandilla</caption>
     <thead><tr><th scope="col">Pandilla</th><th scope="col">Referencias</th><th scope="col">Resueltas en catálogo</th><th scope="col">Sin resolver</th><th scope="col">Sin vínculo de versión</th></tr></thead>
     <tbody>{assessment.gangs.map(g=><tr key={g.gangId}><th scope="row">{g.gangName}</th><td>{g.references}</td><td>{g.resolved}</td><td>{g.unresolved}</td><td>{g.unbound}{g.bindingUnknown>0?` · ${g.bindingUnknown} sin comprobar`:''}</td></tr>)}</tbody>
    </table></div>
    <p className="text-xs">Se cuentan referencias guardadas, no eventos, integrantes ni aprobaciones. Una misma colonia puede tener varias referencias.</p>
    {assessment.gangs.map(g=><div key={g.gangId}><strong>{g.gangName}</strong><ul>{g.nextSteps.map(step=><li key={step}>{territoryReviewNextStepLabels[step]}</li>)}</ul></div>)}
   </div>}
   <PandillasTerritoryReviewMap view={state.view} palette={palette}/>
   <ul className="space-y-2">{state.view.gangs.map(g=><li key={g.gangId}>
    <span aria-hidden="true" style={{backgroundColor:color(g.gangId)}} className="inline-block w-3 h-3 mr-2"/>{g.gangName}
    {g.status==='INVALID_MASTER_REFERENCES'?<p>Las referencias guardadas requieren corrección.</p>:!g.items?.length?<p>Sin referencias territoriales activas.</p>:
     <ul>{g.items.map((r,i)=>{const comparison=compareTerritoryReference(r);return <li key={i} className="break-words">{r.value?`${r.value.name} · ${r.value.cvegeo} · radio ${r.value.envelope.radiusMeters} m · pendiente de revisión`:(labels[r.status]??'Referencia pendiente')}
      {r.storedDatasetVersionBound===false&&<span> · Propuesta de vínculo versionado; no guardada.</span>}
      {r.storedDatasetVersionBound===true&&<span> · Referencia con versión guardada; no equivale a aprobación.</span>}
      {r.storedDatasetVersionBound===undefined&&<span> · Vínculo de versión sin comprobar.</span>}
      {comparison.status==='COMPARISON_ONLY'?<details><summary>Comparar referencia guardada y catálogo</summary>
       <dl className="text-xs space-y-1">
        <dt>Identidad guardada</dt><dd>{comparison.stored.cvegeo} · municipio {comparison.stored.municipalityCode}</dd>
        <dt>Nombre guardado</dt><dd>{comparison.stored.snapshotName??'Esta referencia documentada no guarda un nombre de colonia.'}</dd>
        <dt>Versión guardada</dt><dd>{comparison.stored.datasetVersionId??'Sin vínculo de versión guardado.'}</dd>
        <dt>Catálogo candidato</dt><dd>{comparison.catalog?`${comparison.catalog.name} · ${comparison.catalog.cvegeo} · ${comparison.catalog.datasetVersionId}`:'Sin resultado verificable para esta referencia.'}</dd>
       </dl>
       {comparison.nameComparison==='DIFFERENT'&&<p>El nombre guardado difiere del catálogo. Revise el snapshot; no se corrigió ni se vinculó por nombre.</p>}
       {comparison.stored.reviewStatus==='VALIDATED'&&<p>La referencia registra VALIDATED; este dato no admite la geometría ni habilita el análisis.</p>}
       <p className="text-xs">Comparación de lectura. Confirmar o corregir la asociación requiere una decisión documentada; este visor no modifica el registro.</p>
      </details>:<p className="text-xs">No hay snapshot guardado disponible para comparar esta referencia.</p>}</li>;})}</ul>}
   </li>)}</ul>
   <p className="text-xs">Fuente: INEGI DCAH 2025. Esquema sin mapa base; círculos aproximados para revisión, no para navegación. Punto: centro del radio. Cruz: centroide geométrico. Se conservan huecos y componentes; el radio incluye áreas externas a la colonia. No se incorpora al informe ni habilita ejecución.</p>
  </>}
 </section>;
}
