'use client';
import {PolygonDiagnosticAnalysis} from './PolygonDiagnosticAnalysis';
import {PolygonDiagnosticPrograms} from './PolygonDiagnosticPrograms';
import {PolygonDiagnosticFollowup} from './PolygonDiagnosticFollowup';
import {PolygonDiagnosticSupplements} from './PolygonDiagnosticSupplements';
import {useEffect,useRef,useState} from 'react';
import {INEGI_MUNICIPALITIES} from '../pandillasInfluenceSelection';
import {MAX_DIAGNOSTIC_COLONIES,POLYGON_DIAGNOSTIC_VERSION,type PolygonDiagnostic,type PolygonDiagnosticRequest} from '../polygonDiagnostic';
import {renderPolygonDiagnosticHtml} from '../polygonDiagnosticReport';
import {diagnosticSourceMessage} from '../diagnosticSourceStatus';
type Colony={cvegeo:string;municipalityCode:string;name:string;settlementType:string|null};
type HistoryItem={projectId?:string;id:string;name:string;createdAt:string;status:string};
const endpoint='/api/pandillas/polygon-diagnostics';
const field='rounded border border-slate-600 bg-slate-950 p-2 text-slate-100';
const errors:Record<string,string>={
 POLYGON_DIAGNOSTIC_INITIALS_IN_USE:'Esas iniciales están registradas por otra persona. Capture iniciales distintas.',
 POLYGON_DIAGNOSTIC_INITIALS_MISMATCH:'Use las iniciales que ya tiene registradas para la numeración de informes.',
 POLYGON_DIAGNOSTIC_DENIED:'Su sesión no tiene todos los permisos necesarios para este diagnóstico en el proyecto seleccionado.',
 POLYGON_DIAGNOSTIC_UNAUTHENTICATED:'La sesión terminó. Inicie sesión nuevamente.',
 POLYGON_DIAGNOSTIC_GEOMETRY_UNAVAILABLE:'No se pudieron verificar los límites de las colonias seleccionadas.',
 POLYGON_DIAGNOSTIC_CONTEXT_CHANGED:'El catálogo cambió durante la consulta. Revise la selección antes de generar un nuevo diagnóstico.',
 POLYGON_DIAGNOSTIC_RUNNING:'El diagnóstico continúa en proceso. Consulte el historial antes de volver a generar.',
 POLYGON_DIAGNOSTIC_UNCONFIRMED:'La generación no se completó. El intento permanece en el historial; puede iniciar un nuevo diagnóstico.',
 POLYGON_DIAGNOSTIC_CONFLICT:'Este intento ya está registrado. Consulte el historial.',
 POLYGON_DIAGNOSTIC_INVALID:'Revise el nombre, las colonias, las fechas y las etiquetas seleccionadas.',
 POLYGON_DIAGNOSTIC_LABELS_UNAVAILABLE:'No se pudo verificar el catálogo de etiquetas de riñas.',
 POLYGON_DIAGNOSTIC_CAPACITY:'El diagnóstico excede el tamaño permitido. Reduzca la selección de colonias o el periodo.',
};
function parseResponse(value:any,projectId:string):PolygonDiagnostic{
 const d=value?.diagnostic;if(d?.schemaVersion!==POLYGON_DIAGNOSTIC_VERSION||d.projectId!==projectId||!Array.isArray(d.colonies)||!d.colonies.length)throw Error('Respuesta de diagnóstico incompatible.');return d;
}
export function PandillasPolygonDiagnostic({projectId:initialProjectId}:{projectId:string|null}){
 const [destination,setDestination]=useState<string|null>(initialProjectId),[municipality,setMunicipality]=useState('001'),[search,setSearch]=useState('');
 const [items,setItems]=useState<Colony[]>([]),[selected,setSelected]=useState<Colony[]>([]),[name,setName]=useState('');
 const [context,setContext]=useState(''),[initials,setInitials]=useState('');
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
 const [from,setFrom]=useState(today.slice(0,4)+'-01-01'),[to,setTo]=useState(today),[labels,setLabels]=useState<string[]>([]),[rinaLabels,setRinaLabels]=useState<string[]>([]);
 const [catalogMessage,setCatalogMessage]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [supplementBusy,setSupplementBusy]=useState(false),[followupBusy,setFollowupBusy]=useState(false);
 const [sourcesReady,setSourcesReady]=useState(false);
 const [exportMessage,setExportMessage]=useState('');
 const [exportBusy,setExportBusy]=useState(false),[analysisBusy,setAnalysisBusy]=useState(false),[programBusy,setProgramBusy]=useState(false);

 const [report,setReport]=useState<PolygonDiagnostic|null>(null),[history,setHistory]=useState<HistoryItem[]|null>(null);
 const externalBusy=supplementBusy||followupBusy||exportBusy||analysisBusy||programBusy||(report!==null&&!sourcesReady);
 const exportBlocked=externalBusy||report?.analysis?.mode==='DESCRIPTIVE'||report?.analysis?.result.model==='descriptive-rules-v1'||!report?.analysis?.result.diagnosticNarrative?.insights.length;
 const projectId=initialProjectId??destination,lease=useRef(0),lock=useRef(false),controller=useRef<AbortController|null>(null),attempt=useRef<{key:string;id:string}|null>(null),rinaInitialized=useRef(false);
 const previousProject=useRef(projectId);
 useEffect(()=>setExportMessage(''),[report?.id]);
 useEffect(()=>{if(previousProject.current===null&&projectId&&!initialProjectId){previousProject.current=projectId;return;}previousProject.current=projectId;lease.current++;controller.current?.abort();lock.current=false;rinaInitialized.current=false;setBusy(false);setSupplementBusy(false);setFollowupBusy(false);setSelected([]);setRinaLabels([]);setReport(null);setHistory(null);setMessage('');attempt.current=null;},[projectId]);
 useEffect(()=>()=>{lease.current++;controller.current?.abort();},[]);
 useEffect(()=>{if(initialProjectId)return;let live=true;const abort=new AbortController();setMessage('Comprobando el espacio autorizado para generar informes…');
  void fetch(endpoint+'?mode=destination',{credentials:'same-origin',cache:'no-store',signal:abort.signal}).then(async response=>{const body=await response.json();if(!response.ok||typeof body.projectId!=='string')throw Error();if(live)setDestination(body.projectId);}).catch(()=>{if(live)setMessage('No se encontró un espacio con todos los permisos de generación y consulta censal. Puede consultar el historial autorizado.');});
  return()=>{live=false;abort.abort();};
 },[initialProjectId]);

 useEffect(()=>{
  if(!projectId)return;let live=true;const abort=new AbortController();setLoading(true);setItems([]);setLabels([]);setCatalogMessage('');
  const timer=setTimeout(()=>abort.abort(),30000);
  void fetch(endpoint+'?'+new URLSearchParams({projectId,municipalityCode:municipality}),{credentials:'same-origin',cache:'no-store',signal:abort.signal}).then(async r=>{const body=await r.json();if(!r.ok)throw Error(errors[body.error]??'No se pudo consultar el catálogo.');
   if(!Array.isArray(body.items)||!Array.isArray(body.rinaLabels))throw Error('Catálogo incompatible.');
   if(live){if(typeof body.initials==='string')setInitials(current=>current||body.initials);setItems(body.items);setLabels(body.rinaLabels);setCatalogMessage(body.labelsAvailable?(body.rinaLabels.length?'':'El catálogo verificado no contiene etiquetas disponibles. El apartado de riñas quedará sin configurar.'):(body.labelsReason?diagnosticSourceMessage(body.labelsReason)+' ':'Catálogo de reportes de riñas no disponible. ')+'El apartado de riñas quedará sin configurar.');
    if(body.labelsAvailable&&!rinaInitialized.current){rinaInitialized.current=true;setRinaLabels(body.rinaLabels.filter((label:string)=>['rina','rinas'].includes(label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim())));}}
  }).catch(error=>{if(live)setCatalogMessage(error.message??'No se pudo cargar el catálogo.');}).finally(()=>{clearTimeout(timer);if(live)setLoading(false);});
  return()=>{live=false;clearTimeout(timer);abort.abort();};
 },[projectId,municipality]);
 const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const perform=async(kind:'generate'|'list'|'open',id?:string,openedProjectId?:string)=>{
  const targetProjectId=kind==='open'?openedProjectId??projectId:projectId;
  if(kind!=='list'&&!targetProjectId||lock.current||externalBusy)return;lock.current=true;setBusy(true);setMessage('');const ticket=++lease.current,abort=new AbortController();controller.current=abort;
  const timer=setTimeout(()=>abort.abort(),kind==='generate'?290000:30000);
  try{
   let url=kind==='list'?endpoint+'?mode=history':endpoint+'?'+new URLSearchParams({projectId:targetProjectId!,...kind==='open'?{id:id!}:{}}),options:RequestInit={credentials:'same-origin',cache:'no-store',signal:abort.signal};
   if(kind==='generate'){
    const input:Omit<PolygonDiagnosticRequest,'requestId'>={projectId:targetProjectId!,name,context,initials,from,to,colonies:selected.map(({cvegeo,municipalityCode})=>({cvegeo,municipalityCode})),rinaLabels};
    const key=JSON.stringify(input);if(attempt.current?.key!==key)attempt.current={key,id:crypto.randomUUID()};
    url=endpoint;options={...options,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,requestId:attempt.current.id})};
    setMessage('Consultando censos, catálogo e incidencia. El resultado se guardará con sus fuentes.');
   }
   const response=await fetch(url,options),body=await response.json();if(ticket!==lease.current)return;
   if(!response.ok)throw Error(errors[body.error]??'No fue posible completar la consulta. Revise el historial antes de repetir.');
   if(kind==='list'){if(!Array.isArray(body.diagnostics))throw Error('Historial incompatible.');setHistory(body.diagnostics);setMessage(body.diagnostics.length?'Historial actualizado.':'Todavía no hay informes guardados a los que tenga acceso.');}
   else{const result=parseResponse(body,targetProjectId!);if(report?.id!==result.id){setSourcesReady(false);setSupplementBusy(true);setFollowupBusy(true);}setReport(current=>current?.id===result.id?{...result,...(current.supplements?{supplements:current.supplements}:{}),...(current.followup?{followup:current.followup}:{})}:result);setMessage('Base del diagnóstico guardada. Se completan automáticamente las fuentes y el análisis; espere a que se habilite la descarga.');}
  }catch(error){if(ticket===lease.current)setMessage(abort.signal.aborted?'No se confirmó el resultado de la consulta. Consulte el historial antes de repetir.':error instanceof Error?error.message:'No se pudo completar el diagnóstico.');}
  finally{clearTimeout(timer);if(ticket===lease.current){lock.current=false;setBusy(false);}}
 };
 const word=async()=>{if(!report||exportBlocked||busy)return;setExportBusy(true);setExportMessage('Preparando Word con el informe y sus figuras…');
  try{const {prepareGovernedDocument}=await import('@/utils/documentGovernanceClient'),governance=await prepareGovernedDocument(report.projectId,'Pan'),{exportPolygonDiagnosticWord}=await import('../polygonDiagnosticExport'),blob=await exportPolygonDiagnosticWord(report,governance),{governBrowserReport,downloadGovernedReport}=await import('@/utils/governBrowserReport');downloadGovernedReport(await governBrowserReport(blob,report.projectId,report.name,'Pan',governance));setExportMessage('Documento Word preparado con folio, clasificación y marca de agua.');}
  catch(error){setExportMessage(error instanceof Error&&error.message==='DIAGNOSTIC_SATELLITE_UNAVAILABLE'?'No se recuperó la capa satelital de un mapa. Se detuvo la exportación para evitar un informe incompleto. Reintente Guardar Word; el análisis de IA sigue guardado.':'No se pudo preparar el documento Word. El informe guardado se conserva.');}finally{setExportBusy(false);}
 };
 const print=async()=>{if(!report||externalBusy||busy)return;const win=window.open('','_blank');if(!win){setExportMessage('Permita abrir la ventana de impresión para guardar el PDF.');return;}win.opener=null;win.document.write('<p>Preparando imágenes del informe…</p>');setExportBusy(true);
  try{const {preparePolygonDiagnosticPrint}=await import('../polygonDiagnosticExport'),html=await preparePolygonDiagnosticPrint(report);if(win.closed)return;win.document.open();win.document.write(html);win.document.close();await Promise.all(Array.from(win.document.images).map(image=>image.decode().catch(()=>{})));await win.document.fonts.ready;win.focus();win.print();}
  catch{if(!win.closed){win.document.body.textContent='No se pudo preparar la impresión. El diagnóstico guardado se conserva.';}setExportMessage('No se pudo preparar el PDF. Puede repetir la exportación.');}finally{setExportBusy(false);}
 };

 return <section aria-label="Diagnóstico por Polígonos" className="space-y-4 rounded-xl border border-cyan-700 bg-slate-950 p-5 text-slate-200">
  <h2 className="text-xl font-bold">Diagnóstico por Polígonos</h2><p className="text-sm text-slate-400">Seleccione una o varias colonias para analizar demografía, pandillas vinculadas, incidencia y reportes de riñas.</p>
  <button aria-busy={!!(busy)} type="button" className="rounded border border-cyan-700 px-4 py-2 disabled:opacity-40" disabled={busy||externalBusy} onClick={()=>void perform('list')}>Abrir diagnósticos guardados</button>
  <fieldset disabled={busy||externalBusy||!projectId} className="space-y-3 disabled:opacity-60">
   <label className="block">Iniciales para el folio<input aria-label="Iniciales para el folio" className={field+' ml-2'} value={initials} maxLength={8} onChange={ev=>setInitials(ev.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/gi,'').toUpperCase())} placeholder="Ej. SKM"/></label>
   <label className="block">Nombre del diagnóstico<input className={field+' mt-1 block w-full'} value={name} maxLength={160} onChange={ev=>setName(ev.target.value)} placeholder="Ej. Polígono Oriente"/></label>
   <label className="block">Contexto y objetivo del informe<textarea className={field+' mt-1 block w-full'} value={context} maxLength={4000} onChange={ev=>setContext(ev.target.value)} placeholder="Describa el motivo de la consulta y las preguntas que debe responder el diagnóstico."/></label>
   <div className="flex flex-wrap gap-4"><label>Desde<input type="date" className={field+' ml-2'} value={from} onChange={ev=>setFrom(ev.target.value)}/></label><label>Hasta<input type="date" className={field+' ml-2'} value={to} onChange={ev=>setTo(ev.target.value)}/></label></div>
   <p className="text-xs text-slate-400">Se compara con el periodo inmediatamente anterior de igual duración. Demografía: Censo 2020.</p>
   <label className="block">Municipio<select className={field+' ml-2'} value={municipality} onChange={ev=>{setMunicipality(ev.target.value);setSearch('');}}>{INEGI_MUNICIPALITIES.map((m,i)=><option key={m} value={String(i+1).padStart(3,'0')}>{m}</option>)}</select></label>
   <label className="block">Buscar colonia<input className={field+' ml-2'} value={search} onChange={ev=>setSearch(ev.target.value)} placeholder="Nombre de colonia o fraccionamiento"/></label>
   <p>{selected.length} de {MAX_DIAGNOSTIC_COLONIES} colonias seleccionadas</p>
   {!!selected.length&&<ul className="flex flex-wrap gap-2">{selected.map(c=><li key={c.cvegeo}><button type="button" className="rounded border border-cyan-700 px-2 py-1" onClick={()=>setSelected(rows=>rows.filter(r=>r.cvegeo!==c.cvegeo))} aria-label={'Quitar '+c.name}>{c.name} ×</button></li>)}</ul>}
   <div aria-label="Colonias disponibles" className="max-h-60 overflow-auto rounded border border-slate-700 p-2">{loading?<p>Cargando colonias…</p>:items.filter(c=>normalize(c.name).includes(normalize(search))).map(c=>{const checked=selected.some(r=>r.cvegeo===c.cvegeo);return <label key={c.cvegeo} className="flex items-center gap-2 p-1"><input type="checkbox" checked={checked} disabled={!checked&&selected.length>=MAX_DIAGNOSTIC_COLONIES} onChange={()=>setSelected(rows=>checked?rows.filter(r=>r.cvegeo!==c.cvegeo):[...rows,c])}/>{c.name} · {c.settlementType??'Asentamiento'} · {c.cvegeo}</label>;})}</div>
   <details><summary className="cursor-pointer">Configurar etiquetas de riñas ({rinaLabels.length} seleccionadas)</summary><p className="my-2 text-xs text-slate-400">Fuente operativa C5i: enero–septiembre de 2026 y lote complementario parcial del 1 al 19 de octubre. RIÑA identifica riñas reportadas; lesiones y otros incidentes relacionados se incluyen solo si selecciona sus etiquetas. Las etiquetas buscan coincidencias en la descripción original o complementaria, sin duplicar ni reclasificar el incidente. El informe cruza descripciones, menciones del relato, lesiones y atención por el área y las etiquetas elegidas. Las atenciones no se suman a los incidentes. Estos reportes no acreditan hechos confirmados ni autoría. Si no elige ninguna, ese apartado se mostrará sin configurar.</p>
    <div className="max-h-48 overflow-auto">{labels.map(label=><label key={label} className="flex gap-2 p-1"><input type="checkbox" checked={rinaLabels.includes(label)} disabled={!rinaLabels.includes(label)&&rinaLabels.length>=30} onChange={()=>setRinaLabels(rows=>rows.includes(label)?rows.filter(r=>r!==label):[...rows,label])}/>{label}</label>)}</div>
   </details>
   <p role="status" className="text-sm text-amber-300">{catalogMessage}</p>
  </fieldset>
  <div className="flex flex-wrap gap-3"><button aria-busy={busy} type="button" className="rounded bg-cyan-700 px-4 py-2 font-semibold disabled:opacity-40" disabled={busy||supplementBusy||loading||!projectId||!name.trim()||!/^[A-Z]{2,8}$/.test(initials)||!selected.length||!from||!to||from>to} onClick={()=>void perform('generate')}>{busy?'Consultando…':'Generar diagnóstico'}</button>
  </div>
  <p role="status" aria-live="polite">{message}</p>
  {history&&<ul aria-label="Diagnósticos guardados" className="space-y-2">{history.map(h=><li key={h.id}><button aria-busy={!!(busy)} type="button" className="rounded border border-slate-600 p-2" disabled={busy||supplementBusy||h.status!=='READY'} onClick={()=>void perform('open',h.id,h.projectId)}>{h.name} · {new Date(h.createdAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})} · {h.status==='READY'?'Disponible':h.status==='RUNNING'?'En proceso':'No confirmado'}</button></li>)}</ul>}
  {report&&<div className="space-y-3"><PolygonDiagnosticSupplements onReady={setSourcesReady} key={report.id} report={report} onBusy={setSupplementBusy} onChange={bundle=>setReport(current=>current?.id===report.id?{...current,supplements:bundle}:current)}/><PolygonDiagnosticFollowup key={report.id} report={report} onBusy={setFollowupBusy} onChange={followup=>setReport(current=>current?.id===report.id?{...current,followup}:current)}/><p role="status">{exportBlocked?'La descarga requiere conclusiones y sugerencias procesadas con IA y mapas con capa satelital.':'Análisis de IA completo. Puede descargar el informe.'}</p><div className="flex flex-wrap gap-3"><button type="button" className="rounded border border-cyan-700 px-3 py-2 disabled:opacity-40" disabled={exportBlocked} onClick={()=>void print()}>Imprimir / Guardar PDF</button><button aria-busy={exportBusy} type="button" className="rounded border border-slate-600 px-3 py-2" disabled={exportBlocked||busy} onClick={()=>void word()}>{exportBusy?'Preparando exportación…':'Guardar Word'}</button></div>{exportMessage&&<p role="status" aria-live="polite">{exportMessage}</p>}
   <PolygonDiagnosticPrograms key={'programs'+report.projectId+report.id} report={report} onBusy={setProgramBusy} onChange={programSelection=>setReport(current=>current?.id===report.id?{...current,programSelection:programSelection??undefined}:current)}/>
   <PolygonDiagnosticAnalysis paused={!sourcesReady||supplementBusy||programBusy} key={report.projectId+report.id} report={report} onBusy={setAnalysisBusy} onChange={analysis=>setReport(current=>current?.id===report.id?{...current,analysis:analysis??undefined}:current)}/>
   <iframe title="Informe del diagnóstico por polígonos" sandbox="" srcDoc={renderPolygonDiagnosticHtml(report)} className="h-[850px] w-full rounded border border-slate-700 bg-white"/>
  </div>}
 </section>;
}
