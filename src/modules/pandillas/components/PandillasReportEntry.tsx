'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {PandillasReportProjectSelector} from './PandillasReportProjectSelector';
import {requestReportDraft} from '../pandillasReportDraftClient';
import {parseReportDraftView,type ReportDraftView} from '../pandillasReportDraftContract';
import {ReportActionHelp} from './PandillasReportWorkflow';
export function PandillasReportEntry({projectId,onCreated,children,beforeSwitch,externalDraft}:{projectId:string|null;onCreated:(draft:ReportDraftView)=>void;beforeSwitch?:(draft:ReportDraftView|null)=>Promise<ReportDraftView|null|void>;externalDraft?:ReportDraftView|null;
 children:(context:{projectId:string|null;initialDraft:ReportDraftView|null;onSaved:(draft:ReportDraftView)=>void;contextReady:boolean;onContextReady:(ready:boolean)=>void})=>ReactNode}){
 const [destination,setDestination]=useState<string|null>(null),[draft,setDraft]=useState<ReportDraftView|null>(null),[opened,setOpened]=useState(false);
 const [initials,setInitials]=useState(''),[needsInitials,setNeedsInitials]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [contextReady,setContextReady]=useState(false);
 const [library,setLibrary]=useState<Array<{projectId:string;id:string;folio:string;createdAt:string}>|null>(null);
 const controller=useRef<AbortController|null>(null),lease=useRef(0),locked=useRef(false);
 const creationKey=useRef<string|null>(null);
 const effective=draft?.projectId??projectId??destination;
 useEffect(()=>()=>{lease.current++;controller.current?.abort();},[]);
 useEffect(()=>{if(externalDraft?.reportIdentity?.id===draft?.reportIdentity?.id&&externalDraft&&externalDraft.version!==draft?.version)setDraft(externalDraft);},[externalDraft?.version,externalDraft?.reportIdentity?.id]);
 const create=async()=>{
  if(!effective||locked.current)return;locked.current=true;setBusy(true);setMessage('');const ticket=++lease.current;
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),25000);
  try{
   const updated=await beforeSwitch?.(draft);if(updated)setDraft(updated);
   const previous=await requestReportDraft(effective,abort.signal);
   const response=await fetch('/api/pandillas/report-create',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({projectId:effective,expectedVersion:previous?.version??0,requestId:creationKey.current??(creationKey.current=crypto.randomUUID()),...(needsInitials?{initials}:{})})});
   const body=await response.json();if(ticket!==lease.current)return;
   if(!response.ok){if(['REPORT_INITIALS_REQUIRED','REPORT_INITIALS_IN_USE'].includes(body?.error)){setNeedsInitials(true);setMessage(body.error==='REPORT_INITIALS_IN_USE'?'Estas iniciales ya están registradas por otra cuenta. Agregue otra inicial para distinguir sus folios.':'Registre sus iniciales una sola vez (de 2 a 8 letras).');return;}throw Error(body?.error==='REPORT_CREATE_CONFLICT'?'Otra pestaña modificó el informe. No se creó otro folio.':'No se pudo confirmar la creación. Consulte el borrador guardado antes de volver a crear.');}
   const created=parseReportDraftView(body.draft,effective);setDraft(created);setOpened(true);setNeedsInitials(false);setContextReady(false);creationKey.current=null;setLibrary(null);onCreated(created);setMessage(`Informe creado: ${created.reportIdentity!.folio}`);
  }catch(error){if(ticket===lease.current)setMessage(abort.signal.aborted?'No se confirmó la creación. No repita: consulte el borrador guardado.':error instanceof Error?error.message:'No se pudo crear el informe.');}
  finally{clearTimeout(timer);if(ticket===lease.current){setBusy(false);locked.current=false;}}
 };
 const list=async()=>{
  if(locked.current)return;locked.current=true;setBusy(true);setMessage('');const ticket=++lease.current,abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),30000);
  try{const r=await fetch('/api/pandillas/report-library',{credentials:'same-origin',cache:'no-store',signal:abort.signal}),body=await r.json();
   if(!r.ok||!Array.isArray(body?.reports)||body.reports.some((v:any)=>typeof v.folio!=='string'||typeof v.projectId!=='string'||typeof v.id!=='string'))throw Error('No se pudo consultar su catálogo de informes.');
   if(ticket===lease.current)setLibrary(body.reports);
  }catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No se pudo abrir el catálogo.');}
  finally{clearTimeout(timer);if(ticket===lease.current){locked.current=false;setBusy(false);}}
 };
 const open=async(item:{projectId:string;id:string})=>{
  if(locked.current)return;locked.current=true;setBusy(true);setMessage('');const ticket=++lease.current,abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),30000);
  try{const updated=await beforeSwitch?.(draft);if(updated)setDraft(updated);const current=await requestReportDraft(item.projectId,abort.signal);
   const r=await fetch('/api/pandillas/report-library',{method:'POST',credentials:'same-origin',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:item.projectId,reportId:item.id,expectedVersion:current?.version??0})}),body=await r.json();
   if(!r.ok)throw Error('No se pudo confirmar la apertura. Sus campos guardados se conservan.');const restored=parseReportDraftView(body.draft,item.projectId);
   if(restored.reportIdentity?.id!==item.id)throw Error('Respuesta de apertura incompatible.');if(ticket!==lease.current)return;
   onCreated(restored);if(draft?.reportIdentity?.id!==restored.reportIdentity.id)setContextReady(false);setDraft(restored);setDestination(restored.projectId);setOpened(true);setLibrary(null);creationKey.current=null;setMessage(`Informe abierto: ${restored.reportIdentity.folio}`);
  }catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No se pudo abrir el informe.');}
  finally{clearTimeout(timer);if(ticket===lease.current){locked.current=false;setBusy(false);}}
 };
 return <>
  <section id="report-create" aria-label="Crear Informe" className="space-y-3 rounded-xl border border-cyan-800 bg-slate-950 p-4 text-slate-200">
   <div className="flex items-center gap-2"><button aria-busy={!!(busy)} type="button" disabled={!effective||busy} onClick={()=>void create()} className="rounded bg-cyan-700 px-4 py-3 font-semibold disabled:opacity-40">Crear Informe</button>
    <ReportActionHelp label="Crear Informe">Crea un folio con sus iniciales, IG, la fecha de México y su consecutivo personal. Las iniciales se solicitan una sola vez. Conserva las revisiones y resultados anteriores; no inicia barridos.</ReportActionHelp>
   <button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void list()} className="rounded border border-cyan-700 px-4 py-3 font-semibold disabled:opacity-40">Abrir Informe</button></div>
   {library&&<section role="dialog" aria-label="Mis informes" className="space-y-2 rounded border border-slate-600 p-3"><h3 className="font-semibold">Mis informes</h3>
    <button type="button" onClick={()=>setLibrary(null)}>Cerrar</button>{!library.length&&<p>Todavía no ha creado informes en los proyectos a los que tiene acceso.</p>}
    <ul>{library.map(item=><li key={item.id}><button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void open(item)} className="my-1 rounded border border-slate-600 px-3 py-2">{item.folio}</button></li>)}</ul>
   </section>}
   {draft?.reportIdentity&&<p className="font-semibold">{draft.reportIdentity.folio}</p>}
   {needsInitials&&<label className="block">Sus iniciales<input aria-label="Iniciales del autor" value={initials} maxLength={8} onChange={e=>setInitials(e.target.value.toUpperCase())} className="ml-2 rounded border border-slate-600 bg-slate-900 p-2"/></label>}
   {!projectId&&!opened&&<PandillasReportProjectSelector automatic value={destination} onChange={id=>{if(!locked.current){lease.current++;controller.current?.abort();creationKey.current=null;setBusy(false);setMessage('');}setDestination(id);}}/>}
   <p role="status">{message}</p>
  </section>
  {opened&&<div key={draft?.reportIdentity?.id??'LEGACY'}>{children({projectId:effective,initialDraft:draft,onSaved:saved=>{setDraft(saved);if(!projectId)setDestination(saved.projectId);},contextReady,onContextReady:setContextReady})}</div>}
 </>;
}
