'use client';
import {useEffect,useRef,useState} from 'react';
import {listPandillasReportProjects} from '@/lib/pandillasReportProjectActions';
import {reportContextId} from '../pandillasReportDraftContract';
import {ReportActionHelp} from './PandillasReportWorkflow';
export function PandillasReportProjectSelector({value,onChange,automatic=false}:{value:string|null;onChange:(id:string|null)=>void;automatic?:boolean}){
 const [projects,setProjects]=useState<Array<{id:string;name:string}>>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const mounted=useRef(true),lock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const load=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setMessage('');try{
  const items=await listPandillasReportProjects();
  if(!Array.isArray(items)||items.some(p=>!reportContextId(p.id)||typeof p.name!=='string')||new Set(items.map(p=>p.id)).size!==items.length)throw Error();
  if(mounted.current){setProjects(items);if(value&&!items.some(p=>p.id===value))onChange(null);if(automatic&&items.length===1)onChange(items[0].id);setMessage(items.length?'Seleccione el proyecto donde guardará este informe.':'No hay proyectos disponibles con acceso de lectura.');}
 }catch{if(mounted.current){setProjects([]);onChange(null);setMessage('No fue posible comprobar los proyectos autorizados. Sus campos se conservan.');}}
 finally{lock.current=false;if(mounted.current)setBusy(false);}};
 useEffect(()=>{if(automatic)void load();},[automatic]);
 if(automatic&&projects.length===1)return <p className="text-xs text-slate-400">Proyecto: {projects[0].name}</p>;
 return <section aria-label="Proyecto del informe" className="rounded border border-cyan-800 p-3 space-y-2">
  <p className="font-semibold">Proyecto del informe</p>
  {!automatic&&<><button aria-busy={busy} type="button" disabled={busy} onClick={()=>void load()} className="rounded border border-cyan-700 px-3 py-2 disabled:opacity-50">{busy?'Consultando proyectos…':'Cargar proyectos autorizados'}</button><ReportActionHelp label="Elegir proyecto">Muestra los proyectos a los que tienes acceso. Elegir el destino conserva los campos actuales; no guarda ni inicia barridos.</ReportActionHelp></>}
  {!!projects.length&&<label className="block">Guardar informe en
   <select aria-label="Proyecto donde guardar el informe" value={value??''} disabled={busy} onChange={e=>onChange(projects.some(p=>p.id===e.target.value)?e.target.value:null)} className="ml-2 rounded border border-slate-600 bg-slate-900 p-2">
    <option value="">Seleccione un proyecto</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
   </select></label>}
  <p role="status">{message}</p>
 </section>;
}
