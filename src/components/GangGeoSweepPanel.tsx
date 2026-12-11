"use client";
import {DEFAULT_ANALYSIS_RADIUS_METERS} from '@/utils/analysisAreaPolicy';

import {OrderedFlowAnalysisPanel} from "./OrderedFlowAnalysisPanel";
import {useAuth} from "@/context/AuthContext";
import {useProject} from "@/context/ProjectContext";
import React,{useEffect,useRef,useState} from 'react';
import {GoogleMap,Marker,Polygon,Polyline,Circle,useJsApiLoader} from '@react-google-maps/api';
import type {PerfiladorPandillasCross,CrossReference} from '@/modules/pandillas/perfiladorCross';
import {perfiladorAnalysisArea} from '@/utils/perfiladorAnalysisArea';
import type {CanonicalGeometry} from '@/utils/canonicalProjectGeography';
const LIBRARIES:('places'|'visualization'|'drawing')[]=['places','visualization','drawing'];
const notices:Record<string,string>={
 PANDILLAS_CROSS_UNAUTHENTICATED:'Inicia sesión nuevamente para consultar Pandillas.',
 PANDILLAS_CROSS_DENIED:'Tu cuenta no tiene acceso vigente al expediente o a Pandillas.',
 PANDILLAS_CROSS_CHANGED:'La información cambió. Consulta nuevamente antes de incorporar el resultado.',
 PANDILLAS_CROSS_CAPACITY:'Precisa la consulta para reducir el tamaño del resultado.',
 PANDILLAS_CROSS_INVALID:'Escribe qué deseas buscar y revisa el radio de consulta.',
};
export function GangGeoSweepPanel({projectId,project,onUpdateProject}:{projectId:string;project:any;onUpdateProject:()=>Promise<void>}){
 const {user}=useAuth(),{isReadOnly}=useProject();const currentActor=useRef(String(user?.id||''));currentActor.current=String(user?.id||'');
 const [query,setQuery]=useState(''),[radius,setRadius]=useState(1000),[result,setResult]=useState<PerfiladorPandillasCross|null>(null);
 const [busy,setBusy]=useState<'QUERY'|'ATTACH'|null>(null),[message,setMessage]=useState(''),[saved,setSaved]=useState(false),[help,setHelp]=useState<string|null>(null);
 const generation=useRef(0),controller=useRef<AbortController|null>(null),currentProject=useRef(projectId);currentProject.current=projectId;
 const {isLoaded}=useJsApiLoader({id:'google-map-script',googleMapsApiKey:process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY??'',libraries:LIBRARIES});
 useEffect(()=>{
  generation.current++;controller.current?.abort();setBusy(null);setMessage('');
  const prior=project?.perfiladorPandillasCross;
  if(prior?.schema==='PERFILADOR_PANDILLAS_CROSS_V1'&&prior.projectId===projectId){setResult(prior);setQuery(prior.request.query);setRadius(prior.request.radiusMeters);setSaved(true);}
  else{setResult(null);setQuery('');setRadius(1000);setSaved(false);}
  return()=>{generation.current++;controller.current?.abort();};
  // A server reload of this saved cross is authoritative; unrelated project edits do not erase an active query.
 },[projectId,project?.perfiladorPandillasCross?.fingerprint,user?.id]);
 async function run(operation:'QUERY'|'ATTACH'){
  if(operation==='ATTACH'&&isReadOnly)return;const actorScope=currentActor.current;
  const n=++generation.current,id=projectId,c=new AbortController();controller.current?.abort();controller.current=c;
  setBusy(operation);setMessage('');const timeout=setTimeout(()=>c.abort(),110000);
  try{
   const request=operation==='ATTACH'&&result?result.request:{projectId,query,radiusMeters:rectorArea?.radiusMeters??DEFAULT_ANALYSIS_RADIUS_METERS};
   const response=await fetch('/api/perfilador/pandillas-cross',{method:'POST',headers:{'content-type':'application/json'},signal:c.signal,body:JSON.stringify({operation,request,...(operation==='ATTACH'?{expectedFingerprint:result?.fingerprint}:{})})});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(notices[payload.error]||'No se pudo consultar Pandillas. Tu expediente conserva la información guardada.');
   if(n!==generation.current||currentProject.current!==id||currentActor.current!==actorScope)return;
   if(payload.schema!=='PERFILADOR_PANDILLAS_CROSS_V1'||payload.projectId!==id)throw Error('No se pudo verificar el resultado de la consulta.');
   setResult(payload);setSaved(operation==='ATTACH');
   if(operation==='ATTACH'){setMessage('Resultado incorporado al expediente y disponible para el informe.');await onUpdateProject();window.dispatchEvent(new CustomEvent("perfilador:ordered-source-ready",{detail:{projectId:id,stage:"gangs"}}));}
   else setMessage(payload.status==='EMPTY'?'Consulta completada sin coincidencias.':'Consulta completada. Revisa e incorpora el resultado.');
  }catch(error){if(n===generation.current&&currentProject.current===id&&currentActor.current===actorScope)setMessage(error instanceof Error&&error.name==='AbortError'?'La consulta tardó demasiado. Puedes volver a intentarlo.':error instanceof Error?error.message:'No se pudo completar la consulta.');}
  finally{clearTimeout(timeout);if(n===generation.current)setBusy(null);}
 }
 function reset(){generation.current++;controller.current?.abort();setBusy(null);setResult(null);setSaved(false);setMessage('');}
 const action=(number:number,label:string,explanation:string,click:()=>void,disabled=false)=><div className="flex items-center gap-2">
  <button type="button" disabled={disabled||!!busy} onClick={click} className="flex min-h-12 w-full items-center gap-3 rounded-full border border-sky-400 bg-sky-950 px-5 py-3 text-left text-sm font-semibold text-sky-100 disabled:opacity-50 hover:bg-sky-900">
   <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-700">{number}</span>{label}
  </button><button type="button" aria-label={'Ayuda: '+label} onClick={()=>setHelp(explanation)} className="h-9 w-9 shrink-0 rounded-full border border-slate-500 text-slate-200">?</button>
 </div>;
 const rectorArea=perfiladorAnalysisArea(project);
 const queryArea=result?.queryArea??rectorArea;
 const refs=result?.matches.flatMap(m=>m.references.map(r=>({...r,gangName:m.name})))??[];
 const first=refs[0]?.geometry;
 const firstPoint=(g:CanonicalGeometry):[number,number]=>g.type==='Point'?g.coordinates:g.type==='LineString'?g.coordinates[0]:g.type==='Polygon'?g.coordinates[0][0]:g.coordinates[0][0][0];
 const center=queryArea?.center??(first?{lng:firstPoint(first)[0],lat:firstPoint(first)[1]}:result?.contextAreas[0]?{lng:firstPoint(result.contextAreas[0].geometry)[0],lat:firstPoint(result.contextAreas[0].geometry)[1]}:null);
 function layer(key:string,geometry:CanonicalGeometry,label:string,radiusMeters=0,context=false):React.ReactNode{
  const style={strokeColor:context?'#8b5cf6':'#0284c7',fillColor:context?'#8b5cf6':'#0ea5e9',fillOpacity:context?0.06:0.12,strokeWeight:2};
  if(geometry.type==='Point'){const position={lng:geometry.coordinates[0],lat:geometry.coordinates[1]};return <React.Fragment key={key}><Marker position={position} title={label}/>{radiusMeters>0&&<Circle center={position} radius={radiusMeters} options={style}/>}</React.Fragment>;}
  if(geometry.type==='LineString')return <Polyline key={key} path={geometry.coordinates.map(p=>({lng:p[0],lat:p[1]}))} options={style}/>;
  if(geometry.type==='Polygon')return <Polygon key={key} paths={geometry.coordinates.map(r=>r.map(p=>({lng:p[0],lat:p[1]})))} options={style}/>;
  return geometry.coordinates.map((c,i)=>layer(key+'-'+i,{type:'Polygon',coordinates:c},label,0,context));
 }
 return <section className="space-y-5 rounded-2xl border border-slate-700 bg-slate-950/70 p-5 text-slate-100" aria-label="Cruce con Pandillas">
  <h3 className="text-lg font-semibold">Cruzar información con Pandillas</h3>
  <label className="block space-y-2"><span>¿Qué deseas buscar?</span><textarea aria-label="Qué buscar en Pandillas" value={query} maxLength={4000} onChange={e=>{setQuery(e.target.value);setResult(null);setSaved(false);}} disabled={!!busy} rows={4} placeholder="Escribe nombres, alias o zonas de interés." className="w-full rounded-xl border border-slate-600 bg-slate-900 p-3"/></label>
  <p className="text-sm text-slate-300">Radio rector automático: {rectorArea?.radiusMeters.toLocaleString('es-MX')??'sin geografía válida'} metros. El círculo celeste muestra el área utilizada en la consulta.</p>
  <div className="max-w-xl space-y-3">
   {action(1,'Consultar y cruzar información','Consulta los registros de Pandillas por nombre, alias y zona; compara sus referencias geográficas con el área guardada del expediente. No requiere fotos con GPS.',()=>void run('QUERY'),query.trim().length<3)}
   {result&&action(2,saved?'Resultado incorporado':'Incorporar al expediente y al informe','Al pulsar confirmas la incorporación del resultado revisado. Se guardan la consulta, sus coincidencias, fuentes y fecha. El informe usará ese resultado documental.',()=>void run('ATTACH'),saved||isReadOnly)}
   {result&&action(3,'Nueva consulta','Permite preparar otro cruce sin borrar los resultados ya incorporados al expediente.',reset)}
  </div>
  {busy&&<p role="status" className="flex items-center gap-3 text-sky-200"><span className="animate-spin text-2xl" aria-hidden="true">◷</span>{busy==='QUERY'?'Consultando y cruzando información…':'Guardando el resultado…'}</p>}
  {message&&<p role="status" className="text-sm text-sky-200">{message}</p>}
  {result&&!busy&&<div className="space-y-4">
   <p>{result.summary}</p>
   {!result.queryArea&&rectorArea&&<p role="status" className="text-sm text-amber-200">El círculo muestra el área rectora actual. Este resultado se guardó con una consulta anterior; realice una nueva consulta para actualizarlo.</p>}
   {result.matches.map(m=><article key={m.gangId} className="rounded-xl border border-slate-700 p-4"><h4 className="font-semibold">{m.name}</h4>{m.zone&&<p className="text-sm text-slate-300">{m.zone}</p>}<p className="text-sm">{m.reasons.join(' · ')}</p>{m.memberMatches>0&&<p className="text-sm">{m.memberMatches} coincidencias en nombres o alias de integrantes.</p>}</article>)}
   {isLoaded&&center&&<div><GoogleMap mapContainerStyle={{width:'100%',height:'450px',borderRadius:'16px'}} center={center} zoom={13} onLoad={map=>{if(queryArea){const bounds=new google.maps.Circle({center:queryArea.center,radius:queryArea.radiusMeters}).getBounds();if(bounds)map.fitBounds(bounds);}}} options={{streetViewControl:false,mapTypeControl:true}}>
    {queryArea&&<Circle center={queryArea.center} radius={queryArea.radiusMeters} options={{strokeColor:'#0891b2',strokeWeight:3,fillColor:'#06b6d4',fillOpacity:.04,clickable:false}}/>}
    {refs.map((r:CrossReference&{gangName:string})=>layer(r.key,r.geometry,r.label+' · '+r.gangName,r.radiusMeters))}
    {result.contextAreas.map((a,i)=>layer('context-'+i,a.geometry,a.label,0,true))}
   </GoogleMap><p className="mt-2 text-sm text-slate-300">Referencias registradas en Pandillas. El círculo celeste delimita la consulta; las áreas violetas muestran cartografía de referencia.</p></div>}
   {result.limitations.length>0&&<details className="text-sm text-slate-300"><summary>Alcance de la consulta</summary>{result.limitations.map((l,i)=><p key={i} className="mt-2">{l}</p>)}</details>}
  </div>}
  <OrderedFlowAnalysisPanel projectId={projectId} stage="gangs" actorId={String(user?.id||"")} readOnly={isReadOnly} revision={JSON.stringify(project)}/>
  {help&&<div role="dialog" aria-modal="true" aria-label="Ayuda del cruce" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"><div className="relative max-w-lg rounded-2xl bg-slate-900 p-6 pt-12"><button type="button" aria-label="Cerrar ayuda" onClick={()=>setHelp(null)} className="absolute right-4 top-3 text-2xl">×</button><p>{help}</p></div></div>}
 </section>;
}
