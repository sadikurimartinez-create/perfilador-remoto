"use client";
import {projectMapEvidencePins,pointInPerfiladorCircle,validMapPoint,denueMapSymbol,evidenceMapSymbol,perfiladorMapIcon} from '@/utils/perfiladorMapProjection';
import {scopeDenueCirclePois} from '@/utils/denueCircleScope';
import {cumulativeSourceReview} from '@/utils/perfiladorCumulativeGovernance';

import {perfiladorMapImages} from "@/utils/perfiladorMapImages";
import {MapInfoWindow as InfoWindow} from "@/components/maps/MapInfoWindow";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { geographicEvidenceRole, geographicRoleLabels, geographicEvidenceCoordinates } from "@/utils/geographicEvidencePresentation";
import { perfiladorAnalysisArea } from "@/utils/perfiladorAnalysisArea";
import { GoogleMap, Marker, Polyline, Polygon, Circle, useJsApiLoader} from "@react-google-maps/api";
import { extractSweepCoordinates } from "@/utils/sweepCoordinatesExtractor";
import {
  getCanonicalGeographyCoordinates,
  getCanonicalMapViewport,
  type CanonicalProjectGeography,
} from "@/utils/canonicalProjectGeography";

interface ProjectMapProps {
  geometryType: "individual" | "lineal" | "poligono" | string;
  coordinates: { lat: number; lng: number }[];
  onUpdateCoordinates?: (newCoords: { lat: number; lng: number }[]) => void;
  onAddPoint?: (lat: number, lng: number, details: { name: string; isIndependentPoi: boolean; isVertex: boolean }) => Promise<void>;
  onMoveMarker?: (id: string, lat: number, lng: number) => Promise<void>;
  onCandidateCapture?: (lat: number, lng: number, context: { geometryType: "POLYGON" | "LINE"; captureContext: "vertex_add" | "vertex_edit"; previousPhotoId?: string }) => void;
  onPoiSelect?: (poi: any) => void;
  album: any[];
  readOnly?:boolean;
  canonicalGeography?: CanonicalProjectGeography | null;
  interestRadiusMeters?: number;
  project: {
    id: string;
    latitude?: number | null;
    longitude?: number | null;
    radius?: number | null;
    locationName?: string;
    sweeps?: any[];
    denuePois?:any[];
    denueContextStatus?:string;
  };
}

const mapContainerStyle = {
  width: "100%",
  height: "550px",
  borderRadius: "0.75rem",
};

// Dark mode maps styling for matching CEIPOL styling aesthetics
const darkMapStyles = [
  { elementType: "geometry", stylers: [{ color: "#0f172a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0f172a" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#475569" }] },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#94a3b8" }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#38bdf8" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#334155" }],
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [{ color: "#64748b" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#334155" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#475569" }],
  },
  {
    featureType: "road.highway",
    elementType: "labels.text.fill",
    stylers: [{ color: "#e2e8f0" }],
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [{ color: "#1e293b" }],
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [{ color: "#38bdf8" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#020617" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#475569" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.stroke",
    stylers: [{ color: "#0f172a" }],
  },
];

const GOOGLE_MAPS_LIBRARIES: any = ["places", "visualization", "drawing"];
const CANONICAL_VIEWPORT_PADDING_PX = 48;

export function ProjectMap({geometryType,coordinates,onAddPoint,onMoveMarker,onCandidateCapture,onPoiSelect,album=[],canonicalGeography,project,readOnly=false}:ProjectMapProps){
 const apiKey=typeof process!=='undefined'?(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY??''):'';
 const {isLoaded}=useJsApiLoader({id:'google-map-script',googleMapsApiKey:apiKey,libraries:GOOGLE_MAPS_LIBRARIES});
 const [subMode,setSubMode]=useState<'vertex'|'poi'>('poi'),[mapInstance,setMapInstance]=useState<google.maps.Map|null>(null),mapRef=useRef<google.maps.Map|null>(null);
 const [selectedEvidence,setSelectedEvidence]=useState<{projectId:string;key:string;index:number}|null>(null),[selectedDenue,setSelectedDenue]=useState<{projectId:string;id:string}|null>(null),[selectedSweep,setSelectedSweep]=useState<{projectId:string;id:string}|null>(null),[denueAnalysis,setDenueAnalysis]=useState<any>(null);
 const projection=useMemo(()=>projectMapEvidencePins(album,canonicalGeography,project.id),[album,canonicalGeography,project.id]),area=projection.area;
 const denueRows=useMemo(()=>project.denueContextStatus==='CURRENT'&&area?scopeDenueCirclePois(project.denuePois??[],area).pois:[],[project.denuePois,project.denueContextStatus,area]);
 const sweeps=useMemo(()=>(project.sweeps??[]).filter(s=>!s.deleted&&!s.lifecycleDeletionPending&&(!s.projectId||s.projectId===project.id)&&['Integrado','Completado'].includes(s.status)).map((s,index)=>({...s,mapKey:String(s.id??s.sweepId??index),coordsInfo:extractSweepCoordinates(s)})),[project.sweeps,project.id]);
 const locatedSweeps=useMemo(()=>sweeps.filter(s=>s.coordsInfo.hasCoordinates&&pointInPerfiladorCircle({lat:s.coordsInfo.lat,lng:s.coordsInfo.lng},canonicalGeography)),[sweeps,canonicalGeography]);
 const unlocatedSweeps=sweeps.filter(s=>!s.coordsInfo.hasCoordinates).length;
 const shape=useMemo(()=>{const canonical=getCanonicalGeographyCoordinates(canonicalGeography);return canonical.length?canonical:canonicalGeography?[]:coordinates.filter(validMapPoint);},[canonicalGeography,coordinates]);
 const center=area?.center??shape[0]??(validMapPoint({lat:project.latitude,lng:project.longitude})?{lat:project.latitude!,lng:project.longitude!}:{lat:21.8853,lng:-102.2916});
 const hasLocation=!!area||shape.length>0||validMapPoint({lat:project.latitude,lng:project.longitude});
 useEffect(()=>{setSelectedEvidence(null);setSelectedDenue(null);setSelectedSweep(null);setDenueAnalysis(null);},[project.id,canonicalGeography]);
 useEffect(()=>{let active=true,pending:AbortController|null=null;const refresh=()=>{pending?.abort();const abort=new AbortController();pending=abort;fetch('/api/expedientes/'+encodeURIComponent(project.id)+'/ordered-analysis?stage=denue',{cache:'no-store',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(55000)])}).then(async response=>{if(!response.ok)throw Error('DENUE_MAP_UNAVAILABLE');return response.json();}).then(value=>{if(active&&!abort.signal.aborted)setDenueAnalysis(value.projectId===project.id&&!value.stale?value:null);}).catch(()=>{if(active&&!abort.signal.aborted)setDenueAnalysis(null);});};if(project.denueContextStatus==='CURRENT')refresh();const changed=(event:Event)=>{const d=(event as CustomEvent).detail;if(d?.projectId===project.id&&['clock','scince','denue'].includes(d.stage))refresh();};window.addEventListener('perfilador:ordered-analysis-ready',changed);window.addEventListener('perfilador:ordered-source-ready',changed);return()=>{active=false;pending?.abort();window.removeEventListener('perfilador:ordered-analysis-ready',changed);window.removeEventListener('perfilador:ordered-source-ready',changed);};},[project.id,project.denueContextStatus,project.denuePois,canonicalGeography]);
 useEffect(()=>{if(!isLoaded||!mapInstance||mapRef.current!==mapInstance)return;if(area){const bounds=new google.maps.Circle({center:area.center,radius:area.radiusMeters}).getBounds();if(bounds)mapInstance.fitBounds(bounds,CANONICAL_VIEWPORT_PADDING_PX);}else if(shape.length){const bounds=new google.maps.LatLngBounds();shape.forEach(p=>bounds.extend(p));mapInstance.fitBounds(bounds,CANONICAL_VIEWPORT_PADDING_PX);}},[isLoaded,mapInstance,area,shape]);
 const selectedPin=selectedEvidence?.projectId===project.id?projection.pins.find(p=>p.key===selectedEvidence.key):null;
 const selectedPhoto=selectedPin?.photos[selectedEvidence?.index??0]??selectedPin?.photos[0];
 const business=selectedDenue?.projectId===project.id?denueRows.find(p=>p.sourceEvidenceId===selectedDenue.id):null;
 const businessPairs=(denueAnalysis?.spatialPairs??[]).filter((p:any)=>business&&(p.barId===business.sourceEvidenceId||p.schoolId===business.sourceEvidenceId)&&denueRows.some(r=>r.sourceEvidenceId===p.barId)&&denueRows.some(r=>r.sourceEvidenceId===p.schoolId));
 const sweep=selectedSweep?.projectId===project.id?locatedSweeps.find(s=>s.mapKey===selectedSweep.id):null;
 const selectEvidence=(key:string,index=0)=>{setSelectedEvidence({projectId:project.id,key,index});setSelectedDenue(null);setSelectedSweep(null);};
 const mapClick=async(e:google.maps.MapMouseEvent)=>{if(readOnly||!e.latLng)return;const lat=e.latLng.lat(),lng=e.latLng.lng();if(geometryType!=='individual'&&subMode==='vertex'){if(!onAddPoint)return;onCandidateCapture?.(lat,lng,{geometryType:geometryType==='poligono'?'POLYGON':'LINE',captureContext:'vertex_add'});await onAddPoint(lat,lng,{name:'Vértice de trazado',isIndependentPoi:false,isVertex:true});return;}if(onPoiSelect){onPoiSelect({id:'poi-map-'+lat.toFixed(6)+'-'+lng.toFixed(6),name:geometryType==='individual'?'Punto individual':'Punto de Interés',lat,lng,comentario:'Punto seleccionado expresamente en el mapa',category:geometryType==='individual'?'GEOGRAFIA_INDIVIDUAL':'POI'});return;}if(onAddPoint){const name=window.prompt('Ingrese el comentario para esta evidencia / POI:','Evidencia de Campo');if(name!==null)await onAddPoint(lat,lng,{name,isIndependentPoi:true,isVertex:false});}};
 const move=async(pin:typeof projection.pins[number],e:google.maps.MapMouseEvent)=>{if(readOnly||!onMoveMarker||!e.latLng||!pin.photos.length)return;const photo=pin.photos[0],lat=e.latLng.lat(),lng=e.latLng.lng();if(!pin.nodeOrder){if(window.confirm('¿Desea mover esta evidencia/POI a la nueva ubicación?'))await onMoveMarker(photo.id,lat,lng);return;}const choice=window.prompt('Ha desplazado un nodo del trazado. Seleccione una opción:\n1 - Mover el nodo existente\n2 - Agregar un nodo y conservar el original','1');if(choice!=='1'&&choice!=='2')return;onCandidateCapture?.(lat,lng,{geometryType:geometryType==='poligono'?'POLYGON':'LINE',captureContext:'vertex_edit',previousPhotoId:photo.id});if(choice==='1')await onMoveMarker(photo.id,lat,lng);else if(onAddPoint)await onAddPoint(lat,lng,{name:'Nuevo vértice de trazado',isIndependentPoi:false,isVertex:true});};
 const icon=(symbol:Parameters<typeof perfiladorMapIcon>[0],label=false)=>({url:perfiladorMapIcon(symbol,label),scaledSize:new google.maps.Size(28,38),anchor:new google.maps.Point(14,37),labelOrigin:new google.maps.Point(14,15)});
 if(!isLoaded)return <div className="flex h-[550px] items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400">Cargando mapa del expediente…</div>;
 return <div className="relative w-full space-y-2" data-perfilador-map="scoped-evidence">
  <div className="space-y-1 rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-slate-200"><p><strong>Círculo de interés:</strong> {area?area.radiusMeters+' m':'geografía pendiente de confirmar'}. Hallazgos automáticos dentro del radio. Evidencia colocada por el usuario fuera del círculo: {projection.manualOutside}.</p><p>Fotografías y documentos: icono de cámara o archivo. Comercios: icono del giro registrado · INEGI DENUE · contexto económico ({denueRows.length}). Búsqueda: hallazgos con coordenadas de fuente.</p><p>V1, V2… y NI, NM, NF: nodos de la geografía rectora. Un pin reúne sus imágenes vigentes. Línea amarilla discontinua: proximidad cantina/escuela del negocio seleccionado; contexto espacial. Los giros no acreditan delitos o peligrosidad.</p>{(projection.unlocated>0||unlocatedSweeps>0)&&<p>Sin pin por carecer de coordenadas: {projection.unlocated} evidencias y {unlocatedSweeps} barridos. Se conservan sus datos; no se les asigna el centro del expediente.</p>}</div>
  {!hasLocation?<p role="status" className="rounded border border-amber-600 p-4 text-sm">Sin ubicación geográfica disponible. Confirma la geografía para visualizar su círculo de análisis.</p>:<>
   {!readOnly&&(onAddPoint||onPoiSelect)&&geometryType!=='individual'&&<div className="flex flex-wrap gap-2 text-xs"><button type="button" onClick={()=>setSubMode('vertex')} aria-pressed={subMode==='vertex'} className="rounded border border-slate-600 px-3 py-2">Ampliar trazado</button><button type="button" onClick={()=>setSubMode('poi')} aria-pressed={subMode==='poi'} className="rounded border border-slate-600 px-3 py-2">Colocar evidencia / POI</button></div>}
   <GoogleMap mapContainerStyle={mapContainerStyle} center={center} zoom={15} options={{styles:darkMapStyles,mapTypeControl:false,zoomControl:true,scaleControl:true,streetViewControl:true,fullscreenControl:true,gestureHandling:'cooperative'}} onClick={mapClick} onLoad={map=>{mapRef.current=map;setMapInstance(map);}} onUnmount={()=>{mapRef.current=null;setMapInstance(null);}}>
    {area&&<Circle center={area.center} radius={area.radiusMeters} options={{fillColor:'#22d3ee',fillOpacity:0.04,strokeColor:'#22d3ee',strokeWeight:2,clickable:false}}/>}
    {(geometryType==='lineal'||geometryType==='corredor')&&shape.length>1&&<Polyline path={shape} options={{strokeColor:'#f43f5e',strokeOpacity:0.95,strokeWeight:4,zIndex:20,clickable:false}}/>}
    {geometryType==='poligono'&&shape.length>2&&<Polygon paths={shape} options={{strokeColor:'#10b981',strokeOpacity:0.8,strokeWeight:3,fillColor:'#10b981',fillOpacity:0.12,zIndex:20,clickable:false}}/>}
    {projection.pins.map(pin=><Marker key={pin.key} position={pin.position} title={(pin.nodeOrder?pin.label+' · Nodo rector':'Evidencia del expediente')+' · '+pin.photos.length+' imagen(es) vigentes'+(pin.outsideCircle?' · Evidencia del usuario fuera del círculo':'')} icon={icon(pin.nodeOrder?'place':evidenceMapSymbol(pin.photos[0]),!!pin.nodeOrder)} label={pin.nodeOrder?{text:pin.label,color:'#fff',fontSize:'10px',fontWeight:'700'}:undefined} zIndex={pin.nodeOrder?220:200} onClick={()=>selectEvidence(pin.key)} draggable={!readOnly&&!!onMoveMarker&&pin.photos.length>0&&(!!pin.nodeOrder||pin.photos[0]?.isIndependentPoi===true)} onDragEnd={e=>void move(pin,e)}/>)}
    {denueRows.map(p=><Marker key={'denue-'+p.sourceEvidenceId} position={{lat:p.lat,lng:p.lng}} title={p.name+' · INEGI DENUE · contexto económico'} icon={icon(denueMapSymbol(p.activityCode))} onClick={()=>{setSelectedDenue({projectId:project.id,id:p.sourceEvidenceId});setSelectedEvidence(null);setSelectedSweep(null);}}/>)}
    {businessPairs.map((p:any)=>{const a=denueRows.find(r=>r.sourceEvidenceId===p.barId)!,b=denueRows.find(r=>r.sourceEvidenceId===p.schoolId)!;return <Polyline key={p.barId+'|'+p.schoolId} path={[{lat:a.lat,lng:a.lng},{lat:b.lat,lng:b.lng}]} options={{strokeColor:'#facc15',strokeWeight:2,strokeOpacity:0,icons:[{icon:{path:'M 0,-1 0,1',strokeOpacity:1,scale:3},offset:'0',repeat:'12px'}]}}/>;})}
    {locatedSweeps.map(s=><Marker key={'sweep-'+s.mapKey} position={{lat:s.coordsInfo.lat!,lng:s.coordsInfo.lng!}} title={String(s.engine??s.source??'Hallazgo guardado')} icon={icon('search')} onClick={()=>{setSelectedSweep({projectId:project.id,id:s.mapKey});setSelectedEvidence(null);setSelectedDenue(null);}}/>)}
    {business&&<InfoWindow position={{lat:business.lat,lng:business.lng}} onCloseClick={()=>setSelectedDenue(null)}><div className="max-w-xs space-y-1 text-sm text-slate-950"><strong>{business.name}</strong><p>Actividad de fuente: {business.activityCode}</p><p>INEGI DENUE · catálogo económico observado.</p>{denueAnalysis?.status==='COMPLETED'&&denueAnalysis.top10?.filter((r:any)=>r.businessId===business.sourceEvidenceId).map((r:any)=><p key={r.businessId}>Pertinencia para el objetivo: {r.percent}% · {r.reason} · {denueAnalysis.reviewStatus==='HUMAN_REVIEWED'?'Revisado por el analista':'Propuesta IA pendiente de revisión'}</p>)}{businessPairs.map((p:any)=><p key={p.barId+'|'+p.schoolId}>{p.barName} / {p.schoolName}: {p.distanceMeters} m en línea recta, dentro del mismo círculo. No acredita infracción.</p>)}<p>Referencia: {business.sourceEvidenceId}</p></div></InfoWindow>}
    {sweep&&<InfoWindow position={{lat:sweep.coordsInfo.lat!,lng:sweep.coordsInfo.lng!}} onCloseClick={()=>setSelectedSweep(null)}><div className="max-w-xs text-sm text-slate-950"><strong>{sweep.engine??'Hallazgo guardado'}</strong><p>{sweep.description??sweep.comentario??'Sin descripción guardada.'}</p><p>Estado de fuente: {sweep.status}. Ubicación indicada por el registro; requiere interpretación junto con su procedencia.</p></div></InfoWindow>}
    {selectedPin&&<InfoWindow position={selectedPin.position} onCloseClick={()=>setSelectedEvidence(null)}><div className="max-w-xs space-y-2 text-sm text-slate-950"><strong>{selectedPin.nodeOrder?selectedPin.label+' · Nodo rector':'Evidencia del expediente'}</strong>{selectedPhoto?<>
      {(selectedPhoto.previewUrl||selectedPhoto.url)&&<img src={selectedPhoto.previewUrl||selectedPhoto.url} alt={selectedPhoto.tipo||'Evidencia guardada'} className="h-48 w-full rounded object-contain"/>}<p>Referencia: {selectedPhoto.evidenceId||selectedPhoto.id}</p><p>Revisión de fuente: {cumulativeSourceReview(selectedPhoto).status}</p><p className="whitespace-pre-wrap">{selectedPhoto.comentario||selectedPhoto.context||'Contextualización pendiente en el álbum.'}</p><p>Posición del pin: {selectedPin.position.lat.toFixed(6)}, {selectedPin.position.lng.toFixed(6)}.</p>{selectedPin.nodeOrder&&<p>La posición representa el nodo canónico; los metadatos y coordenadas originales del archivo se conservan.</p>}{selectedPin.outsideCircle&&<p>Evidencia colocada por el usuario fuera del círculo de interés.</p>}
      {selectedPin.photos.length>1&&<div className="flex flex-wrap gap-2">{selectedPin.photos.map((p,index)=><button type="button" key={p.id} aria-pressed={selectedPhoto.id===p.id} onClick={()=>selectEvidence(selectedPin.key,index)} className="rounded border border-slate-400 px-2 py-1">Imagen {index+1}</button>)}</div>}
      {!readOnly&&onPoiSelect&&<button type="button" onClick={()=>{onPoiSelect({id:selectedPhoto.id,name:selectedPhoto.tipo||'Evidencia',lat:selectedPin.position.lat,lng:selectedPin.position.lng,comentario:selectedPhoto.comentario||selectedPhoto.context||'',category:'Google Street View'});setSelectedEvidence(null);}} className="rounded border border-slate-500 px-3 py-2">Abrir vista remota manual</button>}
     </>:<p>No hay fotografía vigente vinculada a este nodo. La geometría se conserva; puedes cargar su imagen en «Imágenes de la geografía».</p>}<button type="button" onClick={()=>setSelectedEvidence(null)} className="rounded border border-slate-400 px-3 py-2">Cerrar evidencia</button></div></InfoWindow>}
   </GoogleMap></>}
 </div>;
}
