'use client';
import {ReportActionHelp} from './PandillasReportWorkflow';
import {useEffect,useRef,useState} from 'react';
import {requestReportAcquisition,ACQUISITION_UNCERTAIN,CONTEXT_ACQUISITION_MESSAGES} from '../pandillasReportAcquisitionClient';
import {REPORT_PREPARATION_BLOCKERS} from '../pandillasReportPreparationContract';
type Props={projectId:string|null;version:number|null;inputKey:string;savedMatches:boolean;disabled:boolean;selectedSources?:readonly string[];gangCount?:number};
export function PandillasReportAcquisitionControls(props:Props){
 return <Attempt key={JSON.stringify([props.projectId,props.version,props.inputKey,props.savedMatches,props.disabled])} {...props}/>;
}
function Attempt({projectId,version,savedMatches,disabled,selectedSources,gangCount}:Props){
 const incompatible=!!selectedSources&&(selectedSources.length!==1||!['scince','denue'].includes(selectedSources[0]))||gangCount!==undefined&&gangCount!==1;
 const [confirmed,confirm]=useState(false),[attempted,setAttempted]=useState(false),[message,setMessage]=useState('');
 const controller=useRef<AbortController|null>(null),mounted=useRef(true),lock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();};},[]);
 const execute=async()=>{
  if(lock.current||!confirmed||disabled||!savedMatches||!projectId||!version||incompatible)return;
  lock.current=true;setAttempted(true);setMessage('Solicitando ejecución…');
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),100000);
  try{const result=await requestReportAcquisition(projectId,version,abort.signal);
   if(mounted.current)setMessage(result.status==='BLOCKED'
    ?'No se ejecutaron barridos. '+[...new Set(result.preparation.blockers.map(b=>REPORT_PREPARATION_BLOCKERS[b.code]))].join(' ')
    :`Solicitud registrada: ${result.runId}. Consulte los recibos y revise los insumos; todavía no se autoriza su publicación.`);
  }catch(error){if(mounted.current)setMessage(error instanceof Error&&Object.values(CONTEXT_ACQUISITION_MESSAGES??{}).includes(error.message)?error.message:ACQUISITION_UNCERTAIN);}
  finally{clearTimeout(timer);}
 };
 return <section aria-label="Ejecución explícita de barridos" className="border-t border-slate-700 pt-3 space-y-2">
  <p className="text-sm">Ensayo: una pandilla autorizada y una fuente (SCINCE o DENUE).</p>
  {incompatible&&<p role="status" className="rounded border border-amber-700 p-3 text-amber-200">Este borrador tiene {selectedSources?.length??0} fuentes y {gangCount??0} pandillas. Para este ensayo, selecciona una pandilla autorizada y solo SCINCE o DENUE en <a href="#report-sources" className="underline">Fuentes</a>; después guarda los cambios. No se enviará ninguna solicitud con esta configuración.</p>}
  <label className="flex gap-2"><input type="checkbox" checked={confirmed} disabled={disabled||!savedMatches||attempted} onChange={e=>confirm(e.target.checked)}/>Solicito ejecutar el borrador guardado; las consultas habilitadas pueden consumir créditos de proveedores.</label>
  <button type="button" disabled={disabled||!savedMatches||!projectId||!version||!confirmed||attempted||incompatible} onClick={()=>void execute()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Solicitar ejecución de barridos</button><ReportActionHelp label="Ejecutar barridos">Ejecuta una sola solicitud del borrador guardado. El servidor verifica los permisos y el área autorizada. Puede consumir servicios. Si no hay respuesta confirmada, consulta el recibo antes de otro intento.</ReportActionHelp>
  {message&&<p role="status">{message}</p>}
  {attempted&&<p>No hay reintentos automáticos. Consulte los recibos de adquisición de este borrador antes de una nueva solicitud.</p>}
 </section>;
}
