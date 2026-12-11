'use client';
import {useEffect,useRef,useState} from 'react';
import {useProject} from '@/context/ProjectContext';
import {useAuth} from '@/context/AuthContext';
import {updateComparisonValidationStatus} from '@/services/geoint/temporalComparisonService';
import type {TemporalComparisonRecord} from '@/types/geointTemporalComparison';

/** Reads the existing governed temporal store. Opening history never creates a finding. */
export function TemporalComparisonHistory({projectId,revision=0}:{projectId:string;revision?:number}){
 const {isReadOnly}=useProject(),{user}=useAuth();
 const [records,setRecords]=useState<TemporalComparisonRecord[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [refresh,setRefresh]=useState(0),[selected,setSelected]=useState<string|null>(null),[comment,setComment]=useState(''),[saving,setSaving]=useState(false);
 const busy=useRef(false),scope=useRef({projectId,isReadOnly});scope.current={projectId,isReadOnly};
 useEffect(()=>{setSelected(null);setComment('');setRecords([]);},[projectId,user?.username]);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');
  void (async()=>{try{
   const response=await fetch(`/api/expedientes/${encodeURIComponent(projectId)}/geoint/temporal-comparisons`,{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('No fue posible consultar el historial.');
   const data=await response.json(),list=Array.isArray(data)?data:data.comparisons;
   if(!Array.isArray(list)||list.some((r:any)=>r.expedienteId!==projectId))throw Error('No se confirmó el expediente del historial.');
   if(!controller.signal.aborted)setRecords(list.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))));
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'No fue posible consultar el historial.');}
  finally{if(!controller.signal.aborted)setLoading(false);}})();return()=>controller.abort();
 },[projectId,revision,refresh,user?.username]);
 async function review(record:TemporalComparisonRecord,status:'APPROVED_EVIDENCE'|'REJECTED_FINDING'){
  if(busy.current||isReadOnly||!user?.username||!comment.trim())return;
  busy.current=true;setSaving(true);setError('');
  try{
   const updated=await updateComparisonValidationStatus(record.id,projectId,status,comment.trim(),user.username,true);
   if(scope.current.projectId!==projectId||scope.current.isReadOnly)return;
   if(!updated)throw Error('No se confirmó la validación.');
   setRecords(previous=>previous.map(item=>item.id===updated.id?updated:item));setSelected(null);setComment('');
  }catch{if(scope.current.projectId===projectId)setError('No se confirmó el cambio en el servidor. El análisis se conserva; actualiza el historial antes de reintentar.');}
  finally{busy.current=false;setSaving(false);}
 }
 return <section aria-label="Historial de análisis del Reloj" className="my-4 space-y-3 rounded-xl border border-slate-600 p-4">
  <h3 className="font-semibold">Historial de análisis del Reloj</h3>
  <p className="text-sm">Los análisis de IA se conservan como pendientes. Solo una validación humana confirmada los habilita para el informe.</p>
  <button type="button" disabled={loading||saving} onClick={()=>setRefresh(v=>v+1)} className="rounded border px-3 py-2">Actualizar historial</button>
  {loading&&<p role="status">Consultando análisis guardados…</p>}{error&&<p role="alert">{error}</p>}
  {!loading&&!error&&!records.length&&<p>No hay análisis temporales guardados en este expediente.</p>}
  {records.map(record=>{const result=record.analysisSnapshot?.result,reviewed=record.analystValidation?.status==='APPROVED_EVIDENCE',rejected=record.analystValidation?.status==='REJECTED_FINDING';
   const eligible=record.spatialValidation?.compatible&&record.temporalValidation?.valid&&record.evidenceA?.sourceEvidenceId!==record.evidenceB?.sourceEvidenceId;
   return <article key={record.id} data-temporal-history={record.id} className="space-y-2 rounded-lg border border-slate-600 p-3">
    <p className="font-medium">{reviewed?'Validado para el expediente':rejected?'Rechazado':'Pendiente de revisión humana'}</p>
    <p className="break-words text-xs">{record.id} · {record.createdAt}</p>
    <p className="text-sm">Toma A: {record.evidenceA?.captureDate||'Fecha no disponible'} · Toma B: {record.evidenceB?.captureDate||'Fecha no disponible'}</p>
    {result?<><p className="text-xs">IA: {result.model} · {record.analysisSnapshot?.acquiredAt}</p>
      <p className="whitespace-pre-wrap">{result.calibratedObservation}</p>
      {(['observationsA','observationsB','observedChanges','limitations'] as const).map((field,index)=>result[field]?.length>0&&<details key={field}><summary>{['Observación de la toma A','Observación de la toma B','Cambios observados','Limitaciones'][index]}</summary><ul className="list-disc pl-5">{result[field].map((text,i)=><li key={i}>{text}</li>)}</ul></details>)}
     </>:<p>Registro anterior sin resultado de IA archivado. Se conserva la revisión original.</p>}
    {record.analystValidation?.comments&&<p className="whitespace-pre-wrap text-sm">Revisión: {record.analystValidation.comments}</p>}
    {!eligible&&<p className="text-sm">Sin dos fechas distintas y fuentes compatibles no se acredita un cambio temporal para el informe.</p>}
    {!isReadOnly&&!reviewed&&!rejected&&result&&<>
     {selected!==record.id?<button type="button" disabled={saving} onClick={()=>{setSelected(record.id);setComment(result.calibratedObservation);}} className="rounded border px-3 py-2">Revisar resultado</button>:<div className="space-y-2">
      <label className="block">Contexto y fundamento de la validación<textarea value={comment} disabled={saving} onChange={e=>setComment(e.target.value)} className="block min-h-28 w-full rounded bg-slate-900 p-3"/></label>
      <button type="button" disabled={saving||!comment.trim()||!eligible} onClick={()=>void review(record,'APPROVED_EVIDENCE')} className="min-h-11 rounded bg-sky-700 px-3">{saving?'Guardando validación…':'Validar y agregar al expediente'}</button>
      <button type="button" disabled={saving||!comment.trim()} onClick={()=>void review(record,'REJECTED_FINDING')} className="ml-2 min-h-11 rounded border px-3">Rechazar resultado</button>
     </div>}
    </>}
   </article>;
  })}
 </section>;
}
