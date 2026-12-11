'use client';
import {useEffect,useRef,useState} from 'react';
import {requestReportDraft} from '../pandillasReportDraftClient';
import {reportDraftFieldsKey,type ReportDraftView} from '../pandillasReportDraftContract';
import type {PandillasReportPlan} from '../pandillasReportPlan';
import type {SocioeconomicContextView} from '../pandillasSocioeconomicContext';
const errors:Record<string,string>={REPORT_CONTEXT_CLASSIFICATION_REQUIRED:'Seleccione la clasificación de cada área.',REPORT_CONTEXT_AREA_NOT_AUTHORIZED:'El área seleccionada todavía no tiene autorización para generar contexto.',REPORT_CONTEXT_DENIED:'Su cuenta requiere el permiso ANALYZE_SCINCE.',REPORT_CONTEXT_PREVIOUS_ATTEMPT_UNCONFIRMED:'Existe un intento sin resultado confirmado. No se repetirá la consulta.',REPORT_CONTEXT_SOURCE_UNAVAILABLE:'No se pudo obtener un contexto verificable de INEGI.'};
export function PandillasSocioeconomicContext({projectId,draft,value,selectedGangIds,onSaved,onReady}:{projectId:string|null;draft:ReportDraftView|null;value:PandillasReportPlan;selectedGangIds:string[];onSaved:(draft:ReportDraftView)=>void;onReady:(ready:boolean)=>void}){
 const [view,setView]=useState<SocioeconomicContextView|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const controller=useRef<AbortController|null>(null),lease=useRef(0),lock=useRef(false);
 const scope=JSON.stringify([projectId,draft?.reportIdentity?.id,selectedGangIds,value.areaClassifications]);
 useEffect(()=>{lease.current++;controller.current?.abort();lock.current=false;setBusy(false);setView(null);setMessage('');onReady(false);
  const ticket=lease.current,abort=new AbortController();controller.current=abort;
  if(projectId&&draft?.reportIdentity&&selectedGangIds.length&&selectedGangIds.every(id=>!!value.areaClassifications?.[id]?.length)){
   void fetch('/api/pandillas/report-socioeconomic-context',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:draft.version,operation:'READ'})})
    .then(r=>r.ok?r.json():null).then(body=>{const prior=body?.context;if(ticket===lease.current&&prior?.schemaVersion==='PANDILLAS_SOCIOECONOMIC_CONTEXT_V1'&&prior.reportId===draft.reportIdentity!.id&&prior.status==='READY'&&typeof prior.renderedText==='string'){setView(prior);onReady(true);}}).catch(()=>{});
  }
  return()=>{lease.current++;controller.current?.abort();};},[scope]);
 const ready=!!projectId&&!!draft?.reportIdentity&&selectedGangIds.length>0&&selectedGangIds.every(id=>!!value.areaClassifications?.[id]?.length);
 const generate=async()=>{
  if(!ready||lock.current)return;lock.current=true;setBusy(true);setMessage('');const ticket=++lease.current,abort=new AbortController();controller.current=abort;
  const timer=setTimeout(()=>abort.abort(),100000);
  try{
   let saved=draft!;
   if(reportDraftFieldsKey(value,selectedGangIds)!==reportDraftFieldsKey(saved.plan,saved.selectedGangIds)){
    saved=(await requestReportDraft(projectId!,abort.signal,{expectedVersion:saved.version,plan:value,selectedGangIds}))!;
    if(ticket!==lease.current)return;onSaved(saved);
   }
   const response=await fetch('/api/pandillas/report-socioeconomic-context',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:saved.version,operation:'GENERATE'})});
   const body=await response.json();if(ticket!==lease.current)return;
   if(!response.ok)throw Error(errors[body?.error]??'No se pudo confirmar el contexto. No se repetirá automáticamente.');
   const result=body.context as SocioeconomicContextView;
   if(result?.schemaVersion!=='PANDILLAS_SOCIOECONOMIC_CONTEXT_V1'||result.reportId!==saved.reportIdentity!.id||result.status!=='READY'||typeof result.renderedText!=='string'||!/^[a-f0-9]{64}$/.test(result.sha256))throw Error('Respuesta de contexto no verificable.');
   setView(result);onReady(true);
  }catch(error){if(ticket===lease.current)setMessage(abort.signal.aborted?'No se confirmó el resultado. No repita la consulta; el intento queda conservado.':error instanceof Error?error.message:'No se pudo generar el contexto.');}
  finally{clearTimeout(timer);if(ticket===lease.current){setBusy(false);lock.current=false;}}
 };
 return <section id="report-context" aria-label="Contexto socioeconómico" className="space-y-3 rounded border border-slate-700 p-4">
  <h2 className="font-bold">4. Contexto socioeconómico</h2>
  {view?<div className="whitespace-pre-wrap text-sm" data-context-sha256={view.sha256}>{view.renderedText}</div>:<>
   <button aria-busy={busy} type="button" disabled={!ready||busy} onClick={()=>void generate()} className="rounded bg-cyan-700 px-4 py-2 disabled:opacity-40">{busy?'Generando contexto…':'Generar contexto socioeconómico'}</button>
   {!ready&&<p className="text-sm text-slate-400">Cree el informe, seleccione sus pandillas y clasifique sus áreas.</p>}
   {message&&<p role="status">{message}</p>}
  </>}
 </section>;
}
