'use client';
import React,{useEffect,useRef,useState} from 'react';
import {calendarCut,CUT_ZONE,type buildInstitutionalCut} from '@/utils/perfiladorInstitutionalCut';
type Result=ReturnType<typeof buildInstitutionalCut>;
const ratio=(n:number,d:number)=>d?`${(100*n/d).toFixed(1)} % (${n}/${d})`:'Sin evaluación (0/0)';
export function PerfiladorInstitutionalCycleSummary(){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:CUT_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),m=Number(today.slice(5,7));
 const [period,setPeriod]=useState<'MONTH'|'QUARTER'|'CUSTOM'>('MONTH'),[year,setYear]=useState(today.slice(0,4)),[unit,setUnit]=useState(String(m)),[from,setFrom]=useState(today.slice(0,8)+'01'),[to,setTo]=useState(today);
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[errors,setErrors]=useState<Record<string,string>>({}),[message,setMessage]=useState(''),[page,setPage]=useState(0);
 const operation=useRef<AbortController|null>(null),sequence=useRef(0);
 useEffect(()=>()=>{sequence.current++;operation.current?.abort();},[]);
 const reset=()=>{sequence.current++;operation.current?.abort();setResult(null);setBusy(false);setMessage('');setErrors({});setPage(0);};
 async function load(){
  reset();const requestId=++sequence.current,controller=new AbortController();operation.current=controller;setBusy(true);
  try{
   const dates=period==='CUSTOM'?{from,to}:calendarCut(period,Number(year),Number(unit));
   const response=await fetch('/api/institutional/intelligence-cycle-summary?'+new URLSearchParams(dates),{credentials:'same-origin',cache:'no-store',signal:controller.signal});const data=await response.json();
   if(requestId!==sequence.current)return;
   if(!response.ok){setErrors(data.fields??{});throw Error(data.message??'Revisa la sesión, el periodo y tus permisos.');}
   if(data.schema!=='PERFILADOR_INSTITUTIONAL_CUT_V1'||data.partial!==false)throw Error('La respuesta no corresponde a un consolidado completo. Actualiza la consulta.');
   setResult(data);setPage(0);
  }catch(e){if(requestId!==sequence.current||controller.signal.aborted)return;const field=(e as any).field;if(field)setErrors({[field]:(e as Error).message});setMessage((e as Error).message);}
  finally{if(requestId===sequence.current)setBusy(false);}
 }
 const cls=(error?:string)=>'rounded border p-2 text-slate-900 '+(error?'border-red-500 bg-red-50':'border-slate-400 bg-white');
 const periodError=errors.period||errors.from||errors.to;
 return <details className="rounded border border-slate-500 p-3"><summary>Consolidado institucional mensual y trimestral</summary>
  <p>Reúne únicamente expedientes que tienes autorización para consultar. La captura del expediente permanece en esta pantalla.</p>
  <div className="my-3 flex flex-wrap gap-3">
   <label>Periodo<select aria-invalid={!!periodError} className={cls(periodError)} value={period} onChange={e=>{reset();const value=e.target.value as typeof period;setPeriod(value);setUnit(String(value==='QUARTER'?Math.ceil(m/3):m));}}><option value="MONTH">Mes</option><option value="QUARTER">Trimestre</option><option value="CUSTOM">Rango de fechas</option></select></label>
   {period!=='CUSTOM'?<><label>Año<input type="number" min="2000" max="2100" value={year} aria-invalid={!!periodError} className={cls(periodError)} onChange={e=>{reset();setYear(e.target.value);}}/></label><label>{period==='MONTH'?'Mes':'Trimestre'}<select value={unit} aria-invalid={!!periodError} className={cls(periodError)} onChange={e=>{reset();setUnit(e.target.value);}}>{Array.from({length:period==='MONTH'?12:4},(_,i)=><option key={i+1} value={i+1}>{period==='MONTH'?new Intl.DateTimeFormat('es-MX',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,i,1))):'Trimestre '+(i+1)}</option>)}</select></label></>:<>{(['from','to'] as const).map(k=><label key={k}>{k==='from'?'Desde':'Hasta'}<input type="date" value={k==='from'?from:to} aria-invalid={!!errors[k]} className={cls(errors[k])} onChange={e=>{reset();(k==='from'?setFrom:setTo)(e.target.value);}}/>{errors[k]&&<span className="block text-red-300">{errors[k]}</span>}</label>)}</>}
  </div>
  <button type="button" disabled={busy} onClick={()=>void load()} className="rounded border px-4 py-2 disabled:opacity-50">{busy?'Preparando corte completo…':'Consultar corte institucional'}</button>
  {message&&<p role="alert" className="mt-2 border border-red-500 p-2 text-red-200">{message}</p>}
  {result&&<div className="mt-3 space-y-3"><p>{result.from} a {result.to} · {result.timeZone}. Consulta completa de {result.totals.authorizedProjects} expedientes autorizados. Corte: {new Intl.DateTimeFormat('es-MX',{timeZone:CUT_ZONE,dateStyle:'medium',timeStyle:'short'}).format(new Date(result.asOf))}.{result.openPeriod?' Periodo todavía abierto.':''}</p>
   <dl className="grid gap-3 sm:grid-cols-2"><div><dt>Productos evaluados en el periodo</dt><dd>{result.totals.evaluatedCycles} ciclos · {result.totals.evaluations} fichas conservadas</dd></div><div><dt>Accionabilidad</dt><dd>{ratio(result.totals.actionabilityBasis.numerator,result.totals.actionabilityBasis.denominator)}</dd></div><div><dt>Cierre de brechas</dt><dd>{ratio(result.totals.gapClosureBasis.numerator,result.totals.gapClosureBasis.denominator)}</dd></div><div><dt>Claridad visual</dt><dd>{result.totals.averageClarity===null?'Sin evaluación':result.totals.averageClarity.toFixed(2)+' / 5'} · {result.totals.clarityBasis.count} evaluaciones</dd></div></dl>
   <p>Respuesta al objetivo: sí {result.totals.objectiveAnswers.yes}, parcial {result.totals.objectiveAnswers.partial}, no {result.totals.objectiveAnswers.no}. Oportunidad: {result.totals.onTime===null?'sin evaluación':(100*result.totals.onTime).toFixed(1)+' % oportunos'}.</p>
   <p>Autorizaciones: {result.totals.authorizedDeliveries}. Liberaciones de enlace registradas: {result.totals.releases}, en {result.totals.releasedCycles} ciclos; {result.totals.pendingFeedbackCycles} sin retroalimentación comprobada al corte. Cortes de impacto comparables: {result.totals.comparableImpactCuts}.</p>
   {result.totals.unverifiedFeedback>0&&<p className="text-amber-200">{result.totals.unverifiedFeedback} fichas históricas permanecen conservadas y fuera de las tasas por falta de vínculo verificable con una liberación válida.</p>}
   <p>Acciones: {result.totals.actions.executed} ejecutadas con soporte, {result.totals.actions.inProgress} en proceso, {result.totals.actions.modified} modificadas, {result.totals.actions.notAdopted} no adoptadas.</p>
   <ul className="text-sm">{result.notes.map(note=><li key={note}>{note}</li>)}</ul>
   <h4 className="font-semibold">Detalle por expediente</h4>{result.rows.slice(page*20,(page+1)*20).map(row=><div key={row.projectId} className="rounded border p-2"><p>{row.folio}: {row.evaluatedCycles} ciclos evaluados; {row.releases} liberaciones; {row.pendingFeedbackCycles} pendientes de retroalimentación. Accionabilidad: {row.actionability===null?'sin evaluación':(row.actionability*100).toFixed(1)+' %'}.</p></div>)}
   {result.rows.length>20&&<div><button type="button" disabled={!page} onClick={()=>setPage(p=>p-1)}>Anterior</button><span> Página {page+1} de {Math.ceil(result.rows.length/20)}. Las tasas corresponden a todo el corte.</span><button type="button" disabled={(page+1)*20>=result.rows.length} onClick={()=>setPage(p=>p+1)}>Siguiente</button></div>}
   <h4 className="font-semibold">Lecciones para mejorar el proceso</h4>{result.lessons.length?result.lessons.map(lesson=><p key={lesson.projectId+':'+lesson.feedbackId} className="whitespace-pre-wrap">{lesson.folio}: {lesson.text}</p>):<p>No hay lecciones de texto habilitadas para este corte.</p>}
  </div>}
 </details>;
}
