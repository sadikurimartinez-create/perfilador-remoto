'use client';
import React,{useEffect,useRef,useState} from 'react';
import {readInstitutionalExecutiveGang,readExecutiveColonyMap} from '@/lib/institutionalPandillasReadActions';
import {getExecutiveProgramSuggestions,verifyExecutiveProgramSuggestions} from '@/lib/pandillasExecutiveProgramActions';
import type {ExecutiveProgramSuggestions} from '../executivePrograms';
import settlementIndex from '@/data/dcah/settlement-index-2025-01.json';
import {executivePin} from '../executivePins';
import {executiveMapData} from '../executiveSheetMap';
import {executiveColonyChoice} from '../executiveColonyChoice';
import {loadMasterDossierPhotos,MasterPhotoReadFailure} from './useMasterDossierPhotos';
import {executiveRaster,loadExecutiveMapData,renderExecutiveMap} from '../executiveSheetAssets';
import type {GangEntity} from '../pandillas.mapper';
import type {jsPDF} from 'jspdf';
export function PandillasExecutiveSheet({gangId,onClose}:{gangId:string;onClose:()=>void}){
 const [mapColony,setMapColony]=useState('');
 const [programRetry,setProgramRetry]=useState(0);
 const [recommendations,setRecommendations]=useState<ExecutiveProgramSuggestions|null>(null);
 const programCache=useRef<{key:string;value:ExecutiveProgramSuggestions}|null>(null);
 const dialog=useRef<HTMLDialogElement>(null),snapshot=useRef<GangEntity|null>(null),pdf=useRef<jsPDF|null>(null);
 const preparedDownload=useRef<{blob:Blob;filename:string}|null>(null);
 const [url,setUrl]=useState(''),[message,setMessage]=useState('Consultando el registro guardado…'),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 useEffect(()=>{dialog.current?.showModal();setUrl('');setError('');setRecommendations(null);setMessage('Consultando el registro guardado…');const controller=new AbortController();let blobUrl='';
  void(async()=>{try{
   const gang=await readInstitutionalExecutiveGang(gangId);if(!gang)throw Error('EXECUTIVE_SHEET_DENIED');if(controller.signal.aborted)return;snapshot.current=gang;
   if(!gang.inegiInfluenceSelection||!executivePin(gang,'meeting')||!executivePin(gang,'influence'))throw Error('EXECUTIVE_PINS_REQUIRED');
   setMessage('Preparando fotografías y mapa de la pandilla…');
   const explicitColony=mapColony&&!gang.inegiInfluenceSelection?settlementIndex.items.find(row=>row.cvegeo===mapColony):executiveColonyChoice(gang,settlementIndex.items);
   const mapRead=explicitColony?readExecutiveColonyMap(gangId,{cvegeo:explicitColony.cvegeo,municipalityCode:explicitColony.municipalityCode}).then(colony=>({...executiveMapData(gang,[colony]),roads:colony.roads})):loadExecutiveMapData(gang,controller.signal);
   const key=JSON.stringify(gang),cached=programCache.current;
   const programRead=cached?.key===key&&await verifyExecutiveProgramSuggestions(gangId,cached.value.catalogFingerprint)?Promise.resolve(cached.value):getExecutiveProgramSuggestions(gangId).then(result=>{if(result.status==='BLOCKED')throw Error(result.code+(result.available===undefined?'':':'+result.available));return result.value;});
   const results=await Promise.allSettled([loadMasterDossierPhotos(gang.id!,gang.integrantes,true),mapRead,executiveRaster('/logos/logo-ssp.png',controller.signal),executiveRaster('/logos/logo-ceipol.png',controller.signal),programRead]);
   if(controller.signal.aborted)return;
   const photoResult=results[0],mapResult=results[1];
   if(photoResult.status==='rejected'&&photoResult.reason instanceof MasterPhotoReadFailure&&['AUTH_REQUIRED','READ_DENIED'].includes(photoResult.reason.status))throw Error('EXECUTIVE_SHEET_DENIED');
   if(mapResult.status==='rejected')throw mapResult.reason;
   if(photoResult.status==='rejected')throw Error('EXECUTIVE_PHOTOS_UNAVAILABLE');
   if(results[4].status==='rejected')throw results[4].reason;
   const programs=results[4].value;if(programs.programs.length!==5)throw Error('EXECUTIVE_PROGRAMS_INVALID');programCache.current={key,value:programs};setRecommendations(programs);
   const evidence=photoResult.value;
   const photos=Array.from({length:gang.integrantes.length},()=>null) as Awaited<ReturnType<typeof executiveRaster>>[];
   // A bounded pool keeps large gangs from opening hundreds of image requests at once.
   let next=0;await Promise.all(Array.from({length:Math.min(4,gang.integrantes.length)},async()=>{while(next<gang.integrantes.length){const index=next++,row=evidence[index],member=gang.integrantes[index],sources=[row?.frontUrl,row?.primary?.derivedUrl,member.fotografiaUrl].filter((src):src is string=>!!src);for(const src of sources){const raster=await executiveRaster(src,controller.signal);if(raster){photos[index]=raster;break;}}if(sources.length&&!photos[index])throw Error('EXECUTIVE_PHOTOS_UNAVAILABLE');}}));
   const map=await renderExecutiveMap(mapResult.value,controller.signal,280);if(controller.signal.aborted)return;
   setMessage('Comprobando vigencia del registro y preparando el PDF…');
   const fresh=await readInstitutionalExecutiveGang(gangId);if(JSON.stringify(fresh)!==JSON.stringify(gang))throw Error('EXECUTIVE_SHEET_CHANGED');
   const {createExecutiveSheetPdf}=await import('../executiveSheetPdf');if(controller.signal.aborted)return;
   const {prepareGovernedDocument}=await import('@/utils/documentGovernanceClient'),governance=await prepareGovernedDocument(gang.projectId||'','Pan');if(controller.signal.aborted)return;
   pdf.current=createExecutiveSheetPdf(gang,{programs:programs.programs,photos,map:map.map,mapNotes:map.notes,ssp:results[2].status==='fulfilled'?results[2].value:null,ceipol:results[3].status==='fulfilled'?results[3].value:null});
   const {governBrowserReport}=await import('@/utils/governBrowserReport'),governed=await governBrowserReport(pdf.current.output('blob'),gang.projectId||'','Ficha ejecutiva de Pandillas','Pan',governance);if(controller.signal.aborted)return;preparedDownload.current=governed;
   blobUrl=URL.createObjectURL(governed.blob);setUrl(blobUrl);setMessage('Ficha carta horizontal con páginas de detalle cuando el contenido lo requiere · clasificación y marca de agua en todas las páginas.');
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error&&e.message==='EXECUTIVE_PINS_REQUIRED'?'Falta capturar la colonia de influencia y los dos pines: R (reunión) y Z (centro de zona de 250 m). Abra Editar pandilla, coloque ambos dentro de la colonia y guarde los cambios en la nube.':e instanceof Error&&e.message==='EXECUTIVE_PROGRAMS_CATALOG_INVALID'?'El catálogo contiene registros incompatibles. Revise nombre, autoridad, acciones y fechas de los programas antes de preparar la ficha.':e instanceof Error&&e.message.startsWith('EXECUTIVE_PROGRAMS_INSUFFICIENT:')?'Se requieren al menos cinco programas vigentes registrados en los catálogos a los que tiene acceso. Disponibles: '+e.message.split(':')[1]+'. Complete el catálogo de Instituciones y programas antes de preparar la ficha.':e instanceof Error&&e.message==='EXECUTIVE_PIN_OUTSIDE_COLONY'?'El lugar de reunión y el centro de la zona deben estar dentro de la colonia de influencia guardada. Reubique los pines desde Editar pandilla.':e instanceof Error&&e.message==='EXECUTIVE_PROGRAMS_LAYOUT_CAPACITY'?'Los nombres de programas y autoridades exceden el espacio legible de una hoja. Revise los nombres registrados en el catálogo.':e instanceof Error&&/EXECUTIVE_PROGRAMS|POLYGON_NARRATIVE/.test(e.message)?'No se completó la selección de los cinco programas con IA. La ficha no se descargará sin sus programas; puede reintentar la preparación.':e instanceof Error&&e.message==='EXECUTIVE_PHOTOS_UNAVAILABLE'?'Hay fotografías registradas que no pudieron recuperarse. Cierre y vuelva a preparar la ficha; no se descargará con fotografías omitidas por un fallo de carga.':e instanceof Error&&e.message==='EXECUTIVE_SHEET_CAPACITY'?'La cantidad de integrantes supera el espacio legible de una hoja carta. No se omitieron integrantes ni se generaron hojas adicionales.':e instanceof Error&&e.message==='EXECUTIVE_SHEET_CHANGED'?'El registro cambió durante la preparación. Cierre y vuelva a abrir la ficha para utilizar sus datos vigentes.':e instanceof Error&&e.message==='EXECUTIVE_SHEET_DENIED'?'No se pudo confirmar el permiso de consulta de la pandilla o sus fotografías.':'No se pudo preparar la ficha. Cierre y vuelva a intentarlo; el registro no se modificó.');}})();
  return()=>{controller.abort();if(blobUrl)URL.revokeObjectURL(blobUrl);pdf.current=null;snapshot.current=null;preparedDownload.current=null;};
 },[gangId,mapColony,programRetry]);
 const download=async()=>{if(!pdf.current||!snapshot.current||saving)return;setSaving(true);setError('');try{
  const fresh=await readInstitutionalExecutiveGang(gangId);if(!fresh||JSON.stringify(fresh)!==JSON.stringify(snapshot.current))throw Error('CHANGED');
  if(!recommendations||!await verifyExecutiveProgramSuggestions(gangId,recommendations.catalogFingerprint))throw Error('CHANGED');
  if(!preparedDownload.current)throw Error('DOCUMENT_NOT_PREPARED');const {downloadGovernedReport}=await import('@/utils/governBrowserReport');downloadGovernedReport(preparedDownload.current);
 }catch{setError('No se confirmó la vigencia o el permiso de lectura. Cierre y vuelva a abrir la ficha antes de descargarla.');}finally{setSaving(false);}};
 return <dialog ref={dialog} aria-label="Ficha Ejecutiva de pandilla" onCancel={e=>{e.preventDefault();onClose();}} className="h-[94vh] w-[min(1400px,96vw)] max-w-none rounded-xl border border-slate-600 bg-slate-950 p-4 text-slate-100 backdrop:bg-black/75">
  <div className="flex h-full min-h-0 flex-col gap-3"><header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Ficha Ejecutiva</h2><p role="status" className="mt-1 text-xs text-slate-400">{message}</p></div><div className="flex gap-2"><button type="button" disabled={!url||saving||!!error} aria-busy={saving} onClick={()=>void download()} className="rounded border border-cyan-500 bg-cyan-800 px-4 py-2 text-sm font-semibold disabled:opacity-40">{saving?'Verificando…':'Descargar PDF'}</button><button type="button" onClick={onClose} className="rounded border border-slate-500 px-4 py-2 text-sm">Cerrar</button></div></header>
   <label className="text-sm">Colonia de influencia (límite de referencia)<select aria-label="Colonia del mapa ejecutivo" disabled={!!snapshot.current?.inegiInfluenceSelection} value={mapColony} onChange={e=>setMapColony(e.target.value)} className="ml-2 rounded border border-slate-600 bg-slate-950 p-2"><option value="">Usar referencias guardadas</option>{settlementIndex.items.map(row=><option key={row.cvegeo} value={row.cvegeo}>{row.name} · {row.municipalityCode} · {row.cvegeo}</option>)}</select></label>
   {recommendations&&<details className="rounded border border-slate-700 p-2 text-sm"><summary>Programas Sugeridos · cinco opciones para valoración</summary><ol className="mt-2 space-y-2">{recommendations.programs.map(p=><li key={p.id}><strong>{p.name}</strong> · {p.institution}<p className="text-slate-300">{p.reason}</p></li>)}</ol></details>}
   
  {error&&<div role="alert" className="rounded border border-amber-700 p-3 text-sm text-amber-200"><p>{error}</p><button type="button" onClick={()=>setProgramRetry(value=>value+1)} className="mt-2 rounded border border-amber-600 px-3 py-2">Reintentar preparación de la ficha</button></div>}
   {url?<iframe title="Vista previa de Ficha Ejecutiva en PDF tamaño carta" src={url+'#toolbar=0'} className="min-h-0 w-full flex-1 rounded border border-slate-600 bg-slate-200"/>:!error&&<div className="flex flex-1 items-center justify-center text-sm text-slate-300">Preparando Ficha Ejecutiva…</div>}
  </div>
 </dialog>;
}
