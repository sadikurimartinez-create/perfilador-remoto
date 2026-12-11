'use client';
import React,{useEffect,useState} from 'react';
import {GoogleMap,Marker,Circle,Polygon,useJsApiLoader} from '@react-google-maps/api';
import {readExecutiveColonyMap,readExecutiveCaptureColony} from '@/lib/institutionalPandillasReadActions';
import type {GangEntity} from '../pandillas.mapper';
import type {InfluenceChoice} from '../pandillasInfluenceSelection';
import {executivePin,setExecutivePin,pinInsideColony,type ExecutivePinKind} from '../executivePins';
const libraries:any=['places','visualization','drawing'];
export function ExecutivePinEditor({gang,choice,disabled,onChange}:{gang:GangEntity;choice?:InfluenceChoice|null;disabled:boolean;onChange:(g:GangEntity)=>void}){
 const [colony,setColony]=useState<any>(null),[mode,setMode]=useState<ExecutivePinKind|'both'>('both'),[error,setError]=useState('');
 const saved=choice??gang.inegiInfluenceSelection,cvegeo=saved?.cvegeo,municipalityCode=saved?.municipalityCode;
 const {isLoaded,loadError}=useJsApiLoader({id:'google-map-script',googleMapsApiKey:process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY??'',libraries});
 useEffect(()=>{let alive=true;setColony(null);setError('');if(cvegeo&&municipalityCode)void (gang.id?readExecutiveColonyMap(gang.id,{cvegeo,municipalityCode}):readExecutiveCaptureColony(gang.projectId!,{cvegeo,municipalityCode})).then(c=>{if(alive)setColony(c);}).catch(()=>{if(alive)setError('No se pudo verificar el límite de la colonia. Vuelva a abrir esta sección.');});return()=>{alive=false;};},[gang.id,cvegeo,municipalityCode]);
 const meeting=executivePin(gang,'meeting'),influence=executivePin(gang,'influence'),same=!!meeting&&!!influence&&Math.abs(meeting.lat-influence.lat)<1e-8&&Math.abs(meeting.lng-influence.lng)<1e-8;
 const place=(p:{lat:number;lng:number})=>{if(disabled||!colony)return;if(!pinInsideColony(p,colony.geometry)){setError('El pin debe quedar dentro de la colonia de influencia seleccionada.');return;}setError('');onChange(mode==='both'?setExecutivePin(setExecutivePin(gang,'meeting',p,cvegeo!),'influence',p,cvegeo!):setExecutivePin(gang,mode,p,cvegeo!));};
 const polygons=colony?(colony.geometry.type==='Polygon'?[colony.geometry.coordinates]:colony.geometry.coordinates):[];
 return <section className="my-4 space-y-3 rounded border border-cyan-800 p-3" aria-label="Pines de la ficha ejecutiva"><h3 className="font-bold">Colonia, zona de influencia y lugar de reunión</h3><p className="text-sm">Colonia de influencia: {colony?.label??'seleccione y guarde una colonia del catálogo INEGI'}. Azul: límite de colonia. R: centro de reunión. Z: centro de influencia. Cada uno tiene radio fijo de 250 m y ambos pueden coincidir. Pulse el mapa para colocar ambos pines, o seleccione R/Z para mover uno por separado. Ambos pines deben estar dentro de la colonia; el círculo puede rebasar el límite.</p>
 <div className="flex flex-wrap gap-2">{(['meeting','influence'] as const).map(kind=><React.Fragment key={kind}><button type="button" disabled={disabled||!colony} aria-pressed={mode===kind} onClick={()=>setMode(kind)} className="rounded border px-3 py-2">{kind==='meeting'?'Colocar pin R · reunión (250 m)':'Colocar pin Z · zona de influencia (250 m)'}</button><button type="button" disabled={disabled||!executivePin(gang,kind)} onClick={()=>onChange(setExecutivePin(gang,kind,null,cvegeo??''))} className="text-xs underline">Quitar {kind==='meeting'?'R':'Z'}</button></React.Fragment>)}<button type="button" disabled={disabled||!colony} aria-pressed={mode==='both'} onClick={()=>setMode('both')} className="rounded border px-3 py-2">Colocar ambos en el mismo punto</button></div>
 {error&&<p role="alert" className="text-amber-300">{error}</p>}{loadError&&<p role="alert">No se pudo cargar Google Maps.</p>}
 {isLoaded&&colony&&<GoogleMap mapContainerStyle={{height:'360px',width:'100%'}} center={influence??meeting??gang.coordenadas??{lat:21.8853,lng:-102.2916}} zoom={15} onLoad={map=>{const bounds=new google.maps.LatLngBounds();polygons.forEach((rings:number[][][])=>rings[0].forEach(p=>bounds.extend({lat:p[1],lng:p[0]})));map.fitBounds(bounds);}} onClick={e=>{if(e.latLng)place(e.latLng.toJSON());}} options={{streetViewControl:false,mapTypeControl:true}}>
 {polygons.map((rings:number[][][],i:number)=><Polygon key={i} paths={rings.map(r=>r.map(p=>({lat:p[1],lng:p[0]})))} options={{clickable:false,strokeColor:'#0891b2',fillColor:'#0891b2',fillOpacity:.08}}/>)}
 {meeting&&<><Marker options={{clickable:false}} position={meeting} label={same?"R/Z":"R"}/><Circle center={meeting} radius={250} options={{clickable:false,strokeColor:'#7c3aed',strokeWeight:6,fillColor:'#7c3aed',fillOpacity:.07}}/></>}{influence&&<>{!same&&<Marker options={{clickable:false}} position={influence} label="Z"/>}<Circle center={influence} radius={250} options={{clickable:false,strokeColor:'#b45309',strokeWeight:3,fillColor:'#f59e0b',fillOpacity:.15}}/></>}
 </GoogleMap>}
 </section>;
}
