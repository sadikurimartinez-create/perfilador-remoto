"use client";
import {useEffect,useRef,useState} from 'react';
import {AnalysisHelpButton as Action} from './incidence-analysis/AnalysisHelpButton';
import type {SharedStatisticalContextResult,StatisticalConsumerId} from '@/types/sharedStatisticalContext';
type Source={id:string;name:string;version:string;from:string;to:string;geographicReferences:string[];provenanceStatus:string};
const field='rounded border border-slate-600 bg-slate-900 p-2 text-sm text-slate-100';
export function SharedStatisticalContextPanel({consumer,projectId}:{consumer:StatisticalConsumerId;projectId?:string}){
  const [sources,setSources]=useState<Source[]>([]),[selected,setSelected]=useState<string[]>([]),[geography,setGeography]=useState('');
  const [from,setFrom]=useState(''),[to,setTo]=useState(''),[lat,setLat]=useState(''),[lng,setLng]=useState(''),[radius,setRadius]=useState('1000');
  const [result,setResult]=useState<SharedStatisticalContextResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const active=useRef<AbortController|null>(null),revision=useRef(0);
  useEffect(()=>{revision.current++;active.current?.abort();setResult(null);setSources([]);setSelected([]);setGeography('');setError('');setBusy(false);return()=>active.current?.abort();},[consumer,projectId]);
  const fetchData=async(url:string,options?:RequestInit)=>{
    active.current?.abort();const controller=new AbortController();active.current=controller;const current=++revision.current;setBusy(true);setError('');
    try{const response=await fetch(url,{...options,cache:'no-store',credentials:'same-origin',signal:controller.signal});const data=await response.json();
      if(!response.ok)throw Error(data.error==='ANALYSIS_STORAGE_NOT_READY'?'El acervo común requiere completar su instalación y registro de fuentes.':data.error==='SOURCE_ROW_LIMIT'?'Reduce el periodo o añade un radio; el límite inicial es de 100 000 registros.':'No se pudo consultar. Revisa fechas, ámbito, fuentes admitidas y acceso al expediente.');
      if(controller.signal.aborted||current!==revision.current)return null;return data;
    }catch(e){if(!controller.signal.aborted&&current===revision.current)setError(e instanceof Error?e.message:'Consulta no disponible.');return null;}
    finally{if(current===revision.current)setBusy(false);}
  };
  return <details className="my-4 rounded border border-slate-600 p-4" aria-label={`Acervo estadístico común ${consumer}`}>
    <summary className="cursor-pointer text-sm font-semibold">Consultar acervo estadístico común</summary>
    <div className="mt-4 grid gap-4">
      <Action disabled={busy} help="Lista las fuentes del mismo acervo usado por Incidencia. Esta consulta es contexto descriptivo y no aprueba evidencias, atribuciones o riesgo de inundación." onClick={()=>void fetchData(`/api/statistical-corpus/sources?consumer=${consumer}`).then(data=>{if(data)setSources(data.sources);})}>Seleccionar fuentes compartidas</Action>
      {sources.map(s=><label key={s.id} className="flex gap-2 text-sm"><input type="checkbox" disabled={busy||s.provenanceStatus!=='VERIFIED'} checked={selected.includes(s.id)} onChange={e=>{
        setResult(null);setSelected(e.target.checked?[...selected,s.id]:selected.filter(id=>id!==s.id));if(!from)setFrom(s.from);if(!to)setTo(s.to);
      }}/>{s.name} · {s.version}</label>)}
      <label className="grid gap-2 text-sm">Ámbito aprobado<select className={field} value={geography} disabled={busy} onChange={e=>{setResult(null);setGeography(e.target.value);}}>
        <option value="">Seleccionar ámbito</option>{[...new Set(sources.filter(s=>selected.includes(s.id)).flatMap(s=>s.geographicReferences))].map(g=><option key={g} value={g}>{g}</option>)}
      </select></label>
      <div className="grid grid-cols-2 gap-3"><label className="grid gap-2 text-sm">Desde<input type="date" className={field} disabled={busy} value={from} onChange={e=>{setResult(null);setFrom(e.target.value);}}/></label>
        <label className="grid gap-2 text-sm">Hasta<input type="date" className={field} disabled={busy} value={to} onChange={e=>{setResult(null);setTo(e.target.value);}}/></label></div>
      {!projectId&&<div className="grid grid-cols-2 gap-3"><label className="grid gap-2 text-sm">Latitud del centro (opcional)<input className={field} type="number" min="-80" max="80" step="any" disabled={busy} value={lat} onChange={e=>{setResult(null);setLat(e.target.value);}}/></label>
        <label className="grid gap-2 text-sm">Longitud del centro (opcional)<input className={field} type="number" min="-180" max="180" step="any" disabled={busy} value={lng} onChange={e=>{setResult(null);setLng(e.target.value);}}/></label></div>}
      <label className="grid gap-2 text-sm">Radio para punto o corredor (metros)<input type="number" min="1" max="10000" className={field} disabled={busy} value={radius} onChange={e=>{setResult(null);setRadius(e.target.value);}}/></label>
      <Action disabled={busy||!selected.length||!geography||!from||!to||from>to||(!projectId&&((lat==='')!==(lng==='')))} help={projectId?'Consulta usando la geografía canónica y el permiso de lectura del expediente. No altera su resumen certificado.':'Consulta el ámbito aprobado completo o el radio que captures. Conserva fuentes separadas y no atribuye hechos a personas o grupos.'} onClick={()=>{
        setResult(null);void fetchData('/api/statistical-corpus/context',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consumer,...(projectId?{projectId}:{}),datasetIds:selected,geographicReference:geography,from,to,radiusMeters:Number(radius),...(!projectId&&lat!==''&&lng!==''?{center:{lat:Number(lat),lng:Number(lng)}}:{})})}).then(data=>{if(data)setResult(data);});
      }}>{busy?'Consultando…':'Consultar contexto estadístico'}</Action>
      {error&&<p role="alert" className="text-sm text-amber-300">{error}</p>}
      {result&&<div role="status" className="grid gap-3">{result.sources.map(s=><label key={s.id} className="grid gap-2 text-sm">{s.name} · {s.version}<input readOnly className={field} value={`${s.records} registros de fuente${result.query.spatialSubset?' georreferenciados en el área solicitada':''}`}/></label>)}</div>}
    </div>
  </details>;
}
