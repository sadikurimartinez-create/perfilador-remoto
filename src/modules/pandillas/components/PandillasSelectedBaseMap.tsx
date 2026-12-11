'use client';
import {useEffect,useState} from 'react';
import {Polygon,Circle,Marker,useGoogleMap} from '@react-google-maps/api';
import {parseReportGangIds} from '../pandillasReportDraftContract';
import {parseSelectedBaseMap,type SelectedBaseMapView} from '../pandillasSelectedBaseMapContract';
import {readBoundedReportJson} from '../pandillasReportFinalGenerationClient';
import {territoryPaths} from './PandillasTerritoryLayer';
export type SelectedBaseMapState={status:'IDLE'|'LOADING'|'READY'|'FAILED';view?:SelectedBaseMapView;message?:string};
export function usePandillasSelectedBaseMap(gangIds:string[],enabled:boolean,sessionKey:string):SelectedBaseMapState{
 const key=JSON.stringify([gangIds,enabled,sessionKey]),[state,setState]=useState<{key:string;result:SelectedBaseMapState}|null>(null);
 useEffect(()=>{
  if(!enabled||!gangIds.length)return;
  const controller=new AbortController();let cancelled=false;
  setState({key,result:{status:'LOADING'}});const timer=setTimeout(()=>controller.abort(),45000);
  void(async()=>{try{
   const ids=parseReportGangIds(gangIds);
   const response=await fetch('/api/pandillas/selected-base-map',{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({gangIds:ids})});
   const body=await readBoundedReportJson(response,4*1024*1024);
   if(!response.ok)throw Error(response.status===413?'La selección supera el límite de 20 pandillas o referencias cartográficas; reduzca la selección.':response.status===403?'No tiene lectura de todas las custodias seleccionadas.':'No fue posible verificar la cartografía seleccionada.');
   if(!body||Object.keys(body).join()!=='map')throw Error('Respuesta cartográfica no verificable.');
   const view=parseSelectedBaseMap(body.map,ids);
   if(!cancelled&&!controller.signal.aborted)setState({key,result:{status:'READY',view}});
  }catch(error){if(!cancelled)setState({key,result:{status:'FAILED',message:controller.signal.aborted?'La lectura cartográfica no terminó a tiempo.':error instanceof Error?error.message:'Cartografía no disponible.'}});}
  finally{clearTimeout(timer);}})();
  return()=>{cancelled=true;controller.abort();clearTimeout(timer);};
 },[key]);
 return !enabled||!gangIds.length?{status:'IDLE'}:state?.key===key?state.result:{status:'LOADING'};
}
export function selectedBaseMapRegions(view:SelectedBaseMapView){
 const seen=new Set<string>();return view.gangs.flatMap(g=>(g.items??[]).flatMap(item=>{
  if(!item.value||item.value.visualizationEligibility!=='BASE_CARTOGRAPHY_ONLY')return [];
  const key=g.gangId+':'+item.value.cvegeo;if(seen.has(key))return [];seen.add(key);
  return [{key,gangId:g.gangId,value:item.value}];
 }));
}
export function PandillasSelectedBaseMapLayer({state,palette,previewRadii=false}:{state:SelectedBaseMapState;palette:Readonly<Record<string,string>>;previewRadii?:boolean}){
 const map=useGoogleMap(),view=state.status==='READY'?state.view:undefined;
 useEffect(()=>{
  if(!map||!view)return;const regions=selectedBaseMapRegions(view);if(!regions.length)return;
  const bounds=new google.maps.LatLngBounds();for(const r of regions){const b=r.value.envelope.bounds;bounds.extend({lat:b.south,lng:b.west});bounds.extend({lat:b.north,lng:b.east});
   // Camera padding only; never used to calculate or approve a sweep boundary.
   if(previewRadii){const e=r.value.envelope,dy=e.radiusMeters/110000,dx=dy/Math.cos(e.center.lat*Math.PI/180);bounds.extend({lat:e.center.lat-dy,lng:e.center.lng-dx});bounds.extend({lat:e.center.lat+dy,lng:e.center.lng+dx});}}
  map.fitBounds(bounds,40);
 },[map,view,previewRadii]);
 if(!view)return null;
 return <>{selectedBaseMapRegions(view).flatMap(region=>{
  const color=/^#[a-f0-9]{6}$/i.test(palette[region.gangId]??'')?palette[region.gangId]:'#64748b';
  return [...territoryPaths(region.value.geometry).map((paths,index)=><Polygon key={region.key+':'+index} paths={paths}
   options={{fillColor:color,fillOpacity:0.22,strokeColor:color,strokeOpacity:0.9,strokeWeight:2,clickable:false,zIndex:2}}/>),
   ...(previewRadii?[<Circle key={region.key+':radius'} center={region.value.envelope.center} radius={region.value.envelope.radiusMeters}
    options={{fillColor:color,fillOpacity:0.03,strokeColor:color,strokeOpacity:0.7,strokeWeight:1,clickable:false,editable:false,draggable:false,zIndex:1}}/>,
    <Marker key={region.key+':center'} position={region.value.envelope.center} label={{text:'C',color:'#ffffff',fontSize:'9px'}}
     icon={{path:'M 0,-7 a 7,7 0 1,0 0,14 a 7,7 0 1,0 0,-14',fillColor:color,fillOpacity:1,strokeColor:'#ffffff',strokeWeight:1,scale:1}}
     title={`${region.value.name} · centro propuesto, radio ${region.value.envelope.radiusMeters} m`}/>]:[])];
 })}</>;
}
export function PandillasSelectedBaseMapNotice({state,previewRadii=false,onPreviewRadiiChange}:{state:SelectedBaseMapState;previewRadii?:boolean;onPreviewRadiiChange?:(enabled:boolean)=>void}){
 if(state.status==='IDLE')return null;
 return <aside role="status" aria-label="Cartografía de pandillas seleccionadas" className="rounded border border-slate-700 p-3 text-xs text-slate-300">
  {state.status==='LOADING'&&<p>Cargando límites cartográficos de la selección…</p>}
  {state.status==='FAILED'&&<p>{state.message}</p>}
  {state.status==='READY'&&state.view&&<><p>Base cartográfica DCAH autorizada. El color identifica la pandilla y su colonia guardada. El área y su cobertura se verifican en el servidor al solicitar un barrido; mostrar el mapa no ejecuta consultas ni acredita control territorial.</p>
   <ul>{state.view.gangs.map(g=><li key={g.gangId}>{g.gangName}: {g.items?.some(i=>i.value)?'límites de referencias guardadas visibles.':!g.items?.length?'falta una referencia de colonia verificable; el nombre por sí solo no define un polígono.':'no fue posible verificar los límites de las referencias guardadas.'}</li>)}</ul>
   {!!selectedBaseMapRegions(state.view).length&&onPreviewRadiiChange&&<div className="mt-3 space-y-2">
    <label className="flex gap-2"><input type="checkbox" checked={previewRadii} onChange={e=>onPreviewRadiiChange(e.target.checked)}/>Ver centros y radios de cobertura</label>
    {previewRadii&&<><p>El círculo cubre la colonia de forma conservadora y puede abarcar zonas vecinas. Esta vista no guarda radios ni inicia barridos.</p>
     <ul>{selectedBaseMapRegions(state.view).map(r=>{const e=r.value.envelope,g=state.view!.gangs.find(g=>g.gangId===r.gangId);return <li key={r.key}>{g?.gangName} · {r.value.name}: {e.radiusMeters.toLocaleString('es-MX')} m; centro {e.center.lat.toFixed(6)}, {e.center.lng.toFixed(6)}. {e.centerMethod==='INTERIOR_REFERENCE'?'Referencia interior: el centroide geométrico cae fuera del polígono.':'Centroide geométrico.'}</li>;})}</ul></>}
   </div>}</>}
 </aside>;
}
