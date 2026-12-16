"use client";
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import type {MonitoredWhatsappGroup} from '@/services/whatsappGroupsService';
type Message={id:string;groupId:string;text:string;receivedAt:string;sourceSentAt:string;media:{assetId:string;mimeType:string;state:string;receivedAt:string;sourceSentAt:string}[]};
type Job={jobId:string;groupId:string;state:string;errorCode?:string;counts?:{messages:number;media:number};finishedAt?:string};
const captureError=(code:string)=>code==='WHATSAPP_PAIRING_REQUIRED'?'La sesión de WhatsApp se cerró. Es necesario volver a vincular el colector desde el teléfono.':code==='WHATSAPP_CAPTURE_NOT_CONNECTED'?'El colector está desconectado de WhatsApp. No se ha confirmado una actualización.':'No se pudo completar la comprobación.';
const jobLabel:Record<string,string>={QUEUED:'En cola',RUNNING:'En curso',RETRY:'Pendiente de reintento',SUCCEEDED:'Comprobación finalizada',FAILED:'Comprobación fallida',CANCELLED:'Cancelada'};
const date=(v:string|null)=>v?new Intl.DateTimeFormat('es-MX',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'America/Mexico_City'}).format(new Date(v)):'Sin recepción';
const panel='rounded-2xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900';
export default function WhatsappGruposPage(){
 const [groups,setGroups]=useState<MonitoredWhatsappGroup[]>([]),[messages,setMessages]=useState<Message[]>([]);
 const [jobs,setJobs]=useState<Job[]>([]),[connection,setConnection]=useState('Comprobando conexión');
 const [selected,setSelected]=useState(''),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[connected,setConnected]=useState(false);
 const refresh=useCallback(async()=>{
  const response=await fetch('/api/whatsapp-grupos',{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)throw Error(response.status===401?'Inicia sesión para consultar los grupos.':response.status===403?'Tu cuenta no tiene permiso para consultar estos grupos.':'No fue posible consultar el colector. Intenta actualizar.');
  const data=await response.json();setGroups(data.groups);setMessages(data.messages);setJobs(data.jobs??[]);setConnected(Boolean(data.session?.connected));setConnection(data.session?.connected?'Captura continua conectada':captureError(data.session?.errorCode??'WHATSAPP_CAPTURE_NOT_CONNECTED'));setError('');
 },[]);
 useEffect(()=>{let active=true;const load=()=>refresh().catch(e=>{if(active)setError(e.message);});void load();const timer=setInterval(()=>void load(),15000);return()=>{active=false;clearInterval(timer);};},[refresh]);
 const visible=useMemo(()=>groups.filter(g=>(g.alias+' '+g.groupRef).toLowerCase().includes(search.toLowerCase())),[groups,search]);
 const selectedId=selected||visible[0]?.id;
 const group=groups.find(g=>g.id===selectedId);
 const items=messages.filter(m=>m.groupId===selectedId);
 const sweep=async(groupId?:string)=>{
  setBusy(true);setNotice('');setError('');try{
   const response=await fetch('/api/whatsapp-grupos/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:crypto.randomUUID(),...(groupId?{groupIds:[groupId]}:{})})});
   if(!response.ok){const result=await response.json().catch(()=>null);throw Error(response.status===401?'Inicia sesión para solicitar un barrido.':captureError(result?.error));}
   const result=await response.json();setNotice(`${result.jobs.length} comprobación(es) encolada(s). El resultado aparecerá al finalizar; esta solicitud aún no confirma mensajes nuevos.`);
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'No fue posible comprobar los grupos.');}finally{setBusy(false);}
 };
 return <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 text-slate-900 dark:text-slate-100">
  <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-bold">Grupos WhatsApp</h1><p role="status" className={`mt-1 text-sm ${connected?'':'text-amber-700 dark:text-amber-300'}`}>{connection} · Texto e imágenes · America/Mexico_City</p></div><div className="flex gap-2"><button className="rounded-lg border px-3 py-2 text-sm" onClick={()=>void refresh().catch(e=>setError(e.message))}>Actualizar</button><button className="rounded-lg bg-sky-700 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy} onClick={()=>void sweep()}>{busy?'Solicitando…':'Verificar monitoreo'}</button></div></div>
   {error&&<p role="alert" className="mt-3 rounded-lg bg-rose-100 p-3 text-sm text-rose-900">{error}</p>}{notice&&<p role="status" className="mt-3 rounded-lg bg-sky-100 p-3 text-sm text-sky-900">{notice}</p>}
   <div className="mt-4 flex flex-wrap gap-5 text-sm"><span>Grupos: <strong>{groups.length}</strong></span><span>Mensajes con texto: <strong>{groups.reduce((s,g)=>s+g.indexedTextCount,0)}</strong></span><span>Imágenes: <strong>{groups.reduce((s,g)=>s+g.indexedImageCount,0)}</strong></span></div>
   {jobs.length>0&&<ul aria-label="Últimas comprobaciones" className="mt-3 space-y-1 text-xs">{groups.map(g=>{const job=jobs.find(j=>j.groupId===g.id);return job?<li key={g.id}>{g.alias}: {jobLabel[job.state]??'Estado pendiente'}{job.state==='SUCCEEDED'&&job.counts?` · ${job.counts.messages} mensaje(s), ${job.counts.media} imagen(es)` : job.errorCode?` · ${captureError(job.errorCode)}`:''}{job.finishedAt?` · ${date(job.finishedAt)}`:''}</li>:null;})}</ul>}
  </section>
  <div className="grid gap-5 lg:grid-cols-[320px_1fr]"><aside className={panel}><label className="text-sm" htmlFor="wa-search">Buscar grupo</label><input id="wa-search" value={search} onChange={e=>setSearch(e.target.value)} className="mb-4 mt-2 w-full rounded-lg border bg-transparent p-2"/>
   {visible.map(g=><button key={g.id} onClick={()=>setSelected(g.id)} aria-pressed={selectedId===g.id} className={`mb-2 w-full rounded-xl border p-3 text-left ${selectedId===g.id?'border-sky-600 bg-sky-100 dark:bg-sky-950':'border-slate-300 dark:border-slate-700'}`}><strong className="block text-sm">{g.alias}</strong><span className="mt-1 block text-xs">{g.status} · Texto: {g.indexedTextCount} · Imágenes: {g.indexedImageCount}</span><span className="mt-1 block text-xs">Última recepción: {date(g.lastActivityAt)}</span></button>)}
   {!visible.length&&!error&&<p className="text-sm">No hay grupos disponibles.</p>}
   <a className="mt-4 block text-sm text-sky-700 underline dark:text-sky-300" href="https://wa-ingestor-ags.duckdns.org" target="_blank" rel="noreferrer">Administrar grupos y revisar reportes</a>
  </aside><section className={panel}><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{group?.alias??'Mensajes capturados'}</h2>{group&&<button disabled={busy} className="rounded-lg border px-3 py-1 text-sm disabled:opacity-50" onClick={()=>void sweep(group.id)}>Comprobar este grupo</button>}</div>
   <p className="mb-4 text-xs text-slate-500">Últimas 50 capturas de cada grupo. Cada texto e imagen conserva su hora de recepción y su fecha de origen. Actualización cada 15 segundos.</p>
   {!items.length&&<p className="py-8 text-center text-sm">No hay mensajes de este grupo entre las últimas 50 capturas. La ausencia de capturas no demuestra ausencia de actividad.</p>}
   <div className="flex flex-col gap-4">{items.map(m=><article key={m.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><div className="text-xs text-slate-500"><time dateTime={m.receivedAt}>Recibido: {date(m.receivedAt)}</time><span className="ml-3">Origen: {date(m.sourceSentAt)}</span></div>{m.text&&<p className="mt-2 whitespace-pre-wrap break-words text-sm">{m.text}</p>}{m.media.map(image=><figure key={image.assetId} className="mt-3"><img loading="lazy" src={`/api/whatsapp-grupos/media/${image.assetId}`} alt="Imagen recibida en el grupo" className="max-h-96 max-w-full rounded-lg object-contain"/><figcaption className="mt-1 text-xs text-slate-500">Imagen recibida: {date(image.receivedAt)} · Origen: {date(image.sourceSentAt)}</figcaption></figure>)}</article>)}</div>
  </section></div>
 </main>;
}
