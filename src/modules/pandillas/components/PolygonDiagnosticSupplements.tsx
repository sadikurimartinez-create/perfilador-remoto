'use client';
import {useEffect,useRef,useState} from 'react';
import type {PolygonDiagnostic} from '../polygonDiagnostic';
import {polygonStreetViewCanContinue} from '../polygonStreetViewContinuation';
import {DIAGNOSTIC_SUPPLEMENT_SOURCES,SUPPLEMENT_LABELS,safeSupplementUrl,type DiagnosticSupplements,type DiagnosticSupplementSource,type SupplementCommand,type DuplicateCandidate,type DuplicateDecision} from '../polygonDiagnosticSupplements';
const endpoint='/api/pandillas/polygon-diagnostics/supplements';
const stateLabel:Record<string,string>={READY:'Disponible',PARTIAL:'Parcial / con vacíos',RUNNING:'En proceso',UNAVAILABLE:'No disponible',UNCONFIRMED:'No confirmado'};
const failure=(code:string)=>({POLYGON_DIAGNOSTIC_DENIED:'No tiene permisos vigentes para completar esta operación.',POLYGON_DIAGNOSTIC_RUNNING:'La fuente tiene una consulta en proceso. Actualice el estado antes de continuar.',POLYGON_DIAGNOSTIC_CONFLICT:'La revisión o el lote cambió en otra sesión. Actualice el estado.',POLYGON_DIAGNOSTIC_UNCONFIRMED:'El intento anterior no está confirmado. Revise el estado antes de reintentar.',POLYGON_DIAGNOSTIC_GEOMETRY_UNAVAILABLE:'No se pudo verificar que la cartografía coincida con el diagnóstico guardado.'}[code]??'No se pudo confirmar la operación. Actualice el estado antes de repetir.');
function validBundle(value:any):DiagnosticSupplements {const b=value?.supplements;if(b?.version!=='POLYGON_DIAGNOSTIC_SUPPLEMENTS_V1'||!Array.isArray(b.items)||!Array.isArray(b.candidates)||!b.candidateFingerprints||!Array.isArray(b.reviews))throw Error('Respuesta de complementos incompatible.');return b;}
function DuplicateReviewForm({candidate,bundle,disabled,onSave}:{candidate:DuplicateCandidate;bundle:DiagnosticSupplements;disabled:boolean;onSave:(candidate:DuplicateCandidate,decision:DuplicateDecision,note:string)=>void}){
 const previous=bundle.reviews.find(r=>r.candidateId===candidate.id),[decision,setDecision]=useState<DuplicateDecision>(previous?.decision??'POSSIBLE_SAME_EVENT'),[note,setNote]=useState(previous?.note??'');
 return <article className="space-y-2 rounded border border-slate-700 p-3"><p className="font-semibold">{candidate.reason==='SAME_PUBLICATION_URL'?'Misma URL de publicación':'Títulos similares: verificar el hecho'}</p>
  {[candidate.left,candidate.right].map((a,i)=><p key={i} className="text-sm">{a.colony} · {a.source} · <a className="text-cyan-300 underline" href={safeSupplementUrl(a.url)??undefined} target="_blank" rel="noopener noreferrer">{a.title}</a></p>)}
  {previous&&<p className="text-xs text-slate-400">Revisión {previous.version}, {new Date(previous.reviewedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}: {previous.note}</p>}
  <label className="block text-sm">Resultado de revisión<select aria-label="Resultado de revisión de duplicado" className="ml-2 rounded bg-slate-900 p-2" disabled={disabled} value={decision} onChange={e=>setDecision(e.target.value as DuplicateDecision)}><option value="SAME_PUBLICATION">Misma publicación</option><option value="POSSIBLE_SAME_EVENT">Posible mismo hecho, sin corroborar</option><option value="DISTINCT">Referencias distintas</option></select></label>
  <label className="block text-sm">Motivo o evidencia de la revisión<textarea aria-label="Motivo de revisión de duplicado" className="mt-1 block w-full rounded bg-slate-900 p-2" value={note} maxLength={1000} disabled={disabled} onChange={e=>setNote(e.target.value)}/></label>
  <button type="button" disabled={disabled||!note.trim()} className="rounded border border-cyan-700 px-3 py-2 disabled:opacity-40" onClick={()=>onSave(candidate,decision,note)}>Guardar revisión de duplicado</button>
 </article>;
}
export function PolygonDiagnosticSupplements({report,onChange,onBusy,onReady}:{report:PolygonDiagnostic;onReady?:(ready:boolean)=>void;onChange:(bundle:DiagnosticSupplements)=>void;onBusy:(busy:boolean)=>void}){
 const [bundle,setBundle]=useState<DiagnosticSupplements|null>(report.supplements??null),[sources,setSources]=useState<DiagnosticSupplementSource[]>(['DENUE','RSS','GOOGLE','STREETVIEW']);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[colonyIds,setColonyIds]=useState(report.colonies.map(c=>c.cvegeo));
 const callbacks=useRef({onChange,onBusy,onReady});callbacks.current={onChange,onBusy,onReady};
 const autoStarted=useRef(false);
 const lease=useRef(0),locked=useRef(false),stop=useRef(false),abort=useRef<AbortController|null>(null);
 const accept=(value:DiagnosticSupplements)=>{setBundle(value);callbacks.current.onChange(value);};
 const query=async(command?:SupplementCommand)=>{
  const controller=new AbortController();abort.current=controller;const timer=setTimeout(()=>controller.abort(),command?290000:30000);
  try{const r=await fetch(endpoint+(command?'':'?'+new URLSearchParams({projectId:report.projectId,diagnosticId:report.id})),{method:command?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal,...command?{headers:{'Content-Type':'application/json'},body:JSON.stringify(command)}:{}}),body=await r.json();
   if(!r.ok)throw Error(failure(body.error));return validBundle(body);
  }finally{clearTimeout(timer);}
 };
 const load=async()=>{if(locked.current)return;locked.current=true;setBusy(true);callbacks.current.onBusy(true);const ticket=++lease.current;
  try{const data=await query();if(ticket===lease.current){accept(data);if(data.selection)setSources(data.selection.sources);setMessage('Fuentes guardadas recuperadas; se completarán automáticamente las pendientes.');}}
  catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No fue posible cargar los complementos.');}
  finally{if(ticket===lease.current){locked.current=false;setBusy(false);callbacks.current.onBusy(false);if(autoStarted.current)callbacks.current.onReady?.(true);}}
 };
 useEffect(()=>{void load();return()=>{lease.current++;locked.current=false;abort.current?.abort();stop.current=true;};},[report.id,report.projectId]);
 const run=async(only?:{source:DiagnosticSupplementSource;cvegeo:string;retry:boolean})=>{
  if(locked.current||!bundle)return;locked.current=true;stop.current=false;callbacks.current.onReady?.(false);setBusy(true);callbacks.current.onBusy(true);const ticket=++lease.current;
  let latest=bundle;
  try{
   if(!only&&JSON.stringify([...sources].sort())!==JSON.stringify(latest.selection?.sources)){latest=await query({action:'select',projectId:report.projectId,diagnosticId:report.id,sources,expectedVersion:latest.selection?.version??0});if(ticket!==lease.current)return;accept(latest);}
   const jobs=only?[only]:colonyIds.flatMap(cvegeo=>sources.map(source=>({cvegeo,source,retry:source!=='DENUE'&&!!latest.items.find(i=>i.cvegeo===cvegeo&&i.source===source&&i.status!=='RUNNING'&&i.data?.acquisitionVersion!=='HISTORICAL_VISUAL_V2')})));
   for(const [index,job] of jobs.entries()){
    if(stop.current||ticket!==lease.current)break;const item=latest.items.find(i=>i.cvegeo===job.cvegeo&&i.source===job.source);
    const done=item?.source==='STREETVIEW'&&item.data?.streetPlan&&item.data.streetPlan.cursor>=item.data.streetPlan.points.length;
    if(!job.retry&&(item?.status==='READY'||item?.status==='RUNNING'||item?.status==='UNAVAILABLE'||item?.status==='UNCONFIRMED'||item?.status==='PARTIAL'&&item.source!=='STREETVIEW'||done))continue;
    setMessage(`${index+1} de ${jobs.length}: ${SUPPLEMENT_LABELS[job.source]} · ${report.colonies.find(c=>c.cvegeo===job.cvegeo)?.name}. Street View procesa dos puntos por lote.`);
    let current=item,first=true,continuePlan=false;
    do{
     const previous=latest;
     latest=await query({action:'acquire',projectId:report.projectId,diagnosticId:report.id,...job,retry:first&&job.retry,expectedRevision:current?.revision??0});
     if(ticket!==lease.current)return;accept(latest);
     continuePlan=job.source==='STREETVIEW'&&polygonStreetViewCanContinue(previous,latest,job.cvegeo);
     current=latest.items.find(i=>i.cvegeo===job.cvegeo&&i.source===job.source);first=false;
     if(current?.data?.streetPlan)setMessage(`Street View · ${report.colonies.find(c=>c.cvegeo===job.cvegeo)?.name}: ${current.data.streetPlan.cursor}/${current.data.streetPlan.points.length} puntos. Los siguientes lotes continúan automáticamente.`);
    }while(continuePlan&&!stop.current&&ticket===lease.current);
   }
   if(ticket===lease.current)setMessage(stop.current?'Se detuvieron las consultas siguientes; el último resultado confirmado quedó guardado.':'Consultas terminadas. Street View continuó sus lotes confirmados automáticamente; revise los vacíos indicados.');
  }catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No se confirmó la adquisición. Actualice el estado antes de repetir.');}
  finally{if(ticket===lease.current){locked.current=false;setBusy(false);callbacks.current.onBusy(false);callbacks.current.onReady?.(true);}}
 };
 useEffect(()=>{if(bundle&&!busy&&!autoStarted.current){autoStarted.current=true;void run();}},[bundle,busy]);
 const saveSelection=async()=>{
  if(locked.current||!bundle)return;locked.current=true;setBusy(true);callbacks.current.onBusy(true);const ticket=++lease.current;
  try{const latest=await query({action:'select',projectId:report.projectId,diagnosticId:report.id,sources,expectedVersion:bundle.selection?.version??0});if(ticket===lease.current){accept(latest);setMessage('Apartados seleccionados guardados. No se ejecutaron consultas externas; la evidencia de los otros apartados se conserva.');}}
  catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No se confirmó la selección.');}
  finally{if(ticket===lease.current){locked.current=false;setBusy(false);callbacks.current.onBusy(false);}}
 };
 const reconcile=async(cvegeo:string,source:DiagnosticSupplementSource,revision:number)=>{
  if(locked.current)return;locked.current=true;setBusy(true);callbacks.current.onBusy(true);const ticket=++lease.current;
  try{const data=await query({action:'reconcile',projectId:report.projectId,diagnosticId:report.id,cvegeo,source,expectedRevision:revision});if(ticket===lease.current){accept(data);setMessage('Intento vencido marcado como no confirmado; no se ejecutó una consulta externa.');}}
  catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No se pudo reconciliar el intento.');}
  finally{if(ticket===lease.current){locked.current=false;setBusy(false);callbacks.current.onBusy(false);}}
 };
 const review=async(candidate:DuplicateCandidate,decision:DuplicateDecision,note:string)=>{
  if(locked.current||!bundle)return;locked.current=true;setBusy(true);callbacks.current.onBusy(true);const ticket=++lease.current;
  try{const data=await query({action:'review',projectId:report.projectId,diagnosticId:report.id,candidateId:candidate.id,candidateFingerprint:bundle.candidateFingerprints[candidate.id],expectedVersion:bundle.reviews.find(r=>r.candidateId===candidate.id)?.version??0,decision,note});
   if(ticket===lease.current){accept(data);setMessage('Revisión guardada con evidencia y versión. Los conteos de hechos no se modificaron.');}}
  catch(error){if(ticket===lease.current)setMessage(error instanceof Error?error.message:'No se pudo guardar la revisión.');}
  finally{if(ticket===lease.current){locked.current=false;setBusy(false);callbacks.current.onBusy(false);}}
 };
 return <section aria-label="Complementos del diagnóstico · Fase 2" className="space-y-3 rounded border border-cyan-800 p-4"><h3 className="text-lg font-bold">Fuentes complementarias del diagnóstico</h3>
  <p className="text-sm text-slate-400">Las fuentes pendientes se completan automáticamente al abrir el diagnóstico. Después se integra el análisis de IA. Las noticias conservan su fecha y requieren contraste; no se suman como incidentes adicionales.</p>
  <fieldset disabled={busy} className="space-y-2"><legend>Colonias del diagnóstico</legend><div className="flex flex-wrap gap-3">{report.colonies.map(c=><label key={c.cvegeo}><input type="checkbox" checked={colonyIds.includes(c.cvegeo)} onChange={()=>setColonyIds(ids=>ids.includes(c.cvegeo)?ids.filter(id=>id!==c.cvegeo):[...ids,c.cvegeo])}/> {c.name}</label>)}</div>
   <div className="flex flex-wrap gap-3">{DIAGNOSTIC_SUPPLEMENT_SOURCES.map(source=><label key={source}><input type="checkbox" checked={sources.includes(source)} onChange={()=>setSources(rows=>rows.includes(source)?rows.filter(s=>s!==source):[...rows,source])}/> {SUPPLEMENT_LABELS[source]}</label>)}</div>
  </fieldset>
  <div className="flex flex-wrap gap-3"><button aria-busy={!!(busy)} type="button" disabled={busy||!bundle||!sources.length||!colonyIds.length} className="rounded bg-cyan-700 px-3 py-2 disabled:opacity-40" onClick={()=>void run()}>Completar fuentes seleccionadas</button><button aria-busy={!!(busy)} type="button" disabled={busy} className="rounded border border-slate-600 px-3 py-2" onClick={()=>void load()}>Actualizar estado de complementos</button><button aria-busy={!!(busy)} type="button" disabled={busy||!bundle} className="rounded border border-slate-600 px-3 py-2" onClick={()=>void saveSelection()}>Guardar apartados seleccionados</button>
   {busy&&<button type="button" className="rounded border border-amber-700 px-3 py-2" onClick={()=>{stop.current=true;setMessage('Se terminará la consulta actual y se detendrán las siguientes.');}}>Detener consultas siguientes</button>}</div>
  <p role="status" aria-live="polite">{message}</p>
  {bundle&&<><div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Colonia</th><th>Fuente</th><th>Estado / cobertura</th><th>Continuación</th></tr></thead><tbody>{bundle.items.map(i=><tr key={i.cvegeo+i.source} className="border-t border-slate-800"><td className="p-2">{report.colonies.find(c=>c.cvegeo===i.cvegeo)?.name}</td><td>{SUPPLEMENT_LABELS[i.source]}</td><td>{stateLabel[i.status]} {i.data?.streetPlan&&`· ${i.data.streetPlan.cursor}/${i.data.streetPlan.points.length} puntos de la ronda`}{i.reason&&<p className="text-xs text-amber-300">{i.reason}</p>}</td><td>{i.status==='RUNNING'&&<span className="text-xs text-slate-400">Actualizar estado; después de 10 minutos puede marcar el intento como no confirmado.</span>}{i.status==='RUNNING'&&i.startedAt&&Date.now()-Date.parse(i.startedAt)>=600000&&<button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void reconcile(i.cvegeo,i.source,i.revision)}>Marcar intento vencido como no confirmado</button>}{i.source==='STREETVIEW'&&i.status==='PARTIAL'&&i.data?.streetPlan&&i.data.streetPlan.cursor<i.data.streetPlan.points.length&&<button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void run({source:i.source,cvegeo:i.cvegeo,retry:false})}>Continuar lote de Street View</button>}{i.source==='STREETVIEW'&&i.status==='PARTIAL'&&i.data?.streetPlan&&i.data.streetPlan.cursor>=i.data.streetPlan.points.length&&i.data.panoramas.some(p=>['FAILED','NO_IMAGERY','OUTSIDE_AREA'].includes(p.status))&&<button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void run({source:i.source,cvegeo:i.cvegeo,retry:true})}>Reconsultar vacíos de Street View</button>}{(['UNAVAILABLE','UNCONFIRMED'].includes(i.status)||i.status==='PARTIAL'&&i.source!=='STREETVIEW')&&<button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void run({source:i.source,cvegeo:i.cvegeo,retry:true})}>Reintentar fuente</button>}</td></tr>)}</tbody></table></div>
   <details><summary className="cursor-pointer font-semibold">Posibles duplicados ({bundle.candidates.length}) · Revisados ({bundle.reviews.length})</summary><p className="my-2 text-sm text-slate-400">Las propuestas no fusionan publicaciones ni alteran incidencia o riñas. Cada decisión conserva motivo y auditoría. Elementos o pares fuera del límite de exploración/vista: {bundle.duplicateScanOmitted}.</p>
    {bundle.candidates.map(c=><DuplicateReviewForm key={c.id+':'+(bundle.reviews.find(r=>r.candidateId===c.id)?.version??0)} candidate={c} bundle={bundle} disabled={busy} onSave={(candidate,decision,note)=>void review(candidate,decision,note)}/>)}
   </details>
  </>}
 </section>;
}
