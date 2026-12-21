'use client';
import {useEffect,useState} from 'react';
import {validSharedIncidenceReportResult} from '@/utils/sharedIncidenceReportSnapshot';
import type {PerfiladorInstitutionalIncidenceResult} from '@/types/perfiladorInstitutionalIncidence';
import {SelectedIncidenceTemporalSummary} from './SelectedIncidenceTemporalSummary';
import {focusValidationTarget} from './FieldValidation';
type State={status:'LOADING'|'ERROR'|'MISSING'|'HISTORICAL'|'CURRENT'|'STALE';result:PerfiladorInstitutionalIncidenceResult|null};
export function IncidencePlanningSummary({projectId,scopeKey,geographyRevision}:{projectId:string;scopeKey:string;geographyRevision:string}){
 const [state,setState]=useState<State>({status:'LOADING',result:null}),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let controller:AbortController|null=null,disposed=false;
  const load=async()=>{controller?.abort();const active=new AbortController();controller=active;setState({status:'LOADING',result:null});
   try{const response=await fetch('/api/perfilador/institutional-incidence/report-snapshot?projectId='+encodeURIComponent(projectId),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([active.signal,AbortSignal.timeout(30000)])}),value=await response.json();
    if(!response.ok||value.projectId!==projectId||!['MISSING','HISTORICAL','CURRENT','STALE'].includes(value.status)||(['CURRENT','STALE'].includes(value.status)?!validSharedIncidenceReportResult(value.result)||value.result.projectId!==projectId:value.result!==null))throw Error('INVALID_SUMMARY');
    if(!disposed&&!active.signal.aborted)setState(value);
   }catch{if(!disposed&&!active.signal.aborted)setState({status:'ERROR',result:null});}
  };
  const changed=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.projectId===projectId&&detail?.stage==='incidence')void load();};
  if(projectId)void load();else setState({status:'MISSING',result:null});
  window.addEventListener('perfilador:ordered-source-ready',changed);return()=>{disposed=true;controller?.abort();window.removeEventListener('perfilador:ordered-source-ready',changed);};
 },[projectId,scopeKey,geographyRevision,retry]);
 const channel=state.result?.channels.find(c=>c.channel==='INCIDENCE'),pending=['ERROR','MISSING','HISTORICAL','STALE'].includes(state.status);
 return <section id="planning-incidence-summary" aria-label="Resumen de incidencia delictiva" className={'space-y-2 rounded border p-3 '+(pending?'border-red-500':'border-slate-600')}>
  <h4 className="font-semibold">Incidencia delictiva · consulta guardada</h4>
  <p role="status" className="text-sm">{state.status==='LOADING'?'Comprobando la consulta guardada…':state.status==='ERROR'?'No se pudo comprobar incidencia. Reintenta la consulta; la planeación se conserva.':state.status==='MISSING'?'No hay un barrido de incidencia guardado. Realízalo en el apartado Incidencia delictiva.':state.status==='HISTORICAL'?'Hay un producto histórico conservado. Actualiza el barrido para obtener un resumen verificable.':state.status==='STALE'?'La consulta guardada corresponde a otra geografía o radio. Se conserva como antecedente; actualiza el barrido.':'Resumen guardado para el territorio actual. No es necesario volver a capturarlo.'}</p>
  {channel&&state.result&&<div className="space-y-2 text-sm"><p>{channel.total?.toLocaleString('es-MX')} registros de fuente. Consulta: {new Date(state.result.queriedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}.</p>{channel.selectedTemporal?<SelectedIncidenceTemporalSummary value={channel.selectedTemporal}/>:<p>El resumen histórico no acredita el periodo de los registros seleccionados; la cobertura de archivo se detalla abajo.</p>}
   <ul>{channel.datasets.map(dataset=><li key={dataset.id}>{dataset.name} · {dataset.sourceOrganization} · versión {dataset.version} · cobertura de archivo: {dataset.start} a {dataset.end}</li>)}</ul>
   <p>La cobertura de archivo y el periodo solicitado del estudio son distintos. No se presume continuidad, exhaustividad ni delitos confirmados.</p>
  </div>}
  {state.status==='ERROR'&&<button type="button" className="rounded border px-3 py-2" onClick={()=>setRetry(v=>v+1)}>Reintentar resumen</button>}
  <button type="button" className="rounded border px-3 py-2" onClick={()=>focusValidationTarget('perfilador-step-incidence')}>Ir a Incidencia delictiva</button>
 </section>;
}
