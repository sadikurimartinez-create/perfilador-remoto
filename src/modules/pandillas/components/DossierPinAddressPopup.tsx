"use client";
import {MapInfoWindow as InfoWindow} from "@/components/maps/MapInfoWindow";

import React,{useEffect,useState} from 'react';
import {} from '@react-google-maps/api';
import {dossierPinAddress,type DossierMapPoint,type DossierPinAddress} from '../dossierPinReference';
type Lookup={key:string;status:'LOADING'|'READY'|'ABSENT'|'UNAVAILABLE';address?:DossierPinAddress};
export function DossierPinAddressPopup({point,mapsReady,dragging=false}:{point:DossierMapPoint;mapsReady:boolean;dragging?:boolean}){
 const key=`${point.lat},${point.lng}`;
 const [lookup,setLookup]=useState<Lookup>({key:'',status:'LOADING'}),[closed,setClosed]=useState<string|null>(null),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!mapsReady||dragging)return;
  let current=true;setLookup({key,status:'LOADING'});
  const timer=setTimeout(()=>{
   try{
    if(typeof google==='undefined'||!google.maps.Geocoder){setLookup({key,status:'UNAVAILABLE'});return;}
    const pending=new google.maps.Geocoder().geocode({location:{lat:point.lat,lng:point.lng},language:'es'},(results,status)=>{
     if(!current)return;
     const address=status==='OK'?dossierPinAddress(results):null;
     setLookup({key,status:address?'READY':status==='ZERO_RESULTS'||status==='OK'?'ABSENT':'UNAVAILABLE',...(address?{address}:{})});
    });
    pending?.catch(()=>{}); // The callback reports provider failures; avoid an unhandled SDK promise.
   }catch{if(current)setLookup({key,status:'UNAVAILABLE'});}
  },600);
  return()=>{current=false;clearTimeout(timer);};
 },[key,mapsReady,dragging,retry]);
 if(!mapsReady||dragging)return null;
 const active=lookup.key===key?lookup:{key,status:'LOADING' as const};
 if(closed===key)return <InfoWindow position={point}><button type="button" onClick={()=>setClosed(null)} className="text-xs text-sky-800">Ver dirección del pin</button></InfoWindow>;
 return <InfoWindow position={point} onCloseClick={()=>setClosed(key)} options={{maxWidth:300}}><div aria-label="Dirección de referencia del pin" className="max-w-xs space-y-1 text-xs text-slate-950">
  <p className="font-semibold">Dirección de referencia · Google Maps</p>
  {active.status==='READY'&&active.address?<><p>Colonia: {active.address.neighborhood||'No disponible'}</p><p>Calle: {active.address.street||'No disponible'}</p><p>Número: {active.address.exteriorNumber||'No disponible'}</p><p>Referencia aproximada; revise el inmueble y confirme los datos capturados.</p></>:<p role="status">{active.status==='LOADING'?'Consultando colonia, calle y número del pin…':active.status==='ABSENT'?'No hay dirección disponible para este punto. Puede capturar los datos manualmente.':'No se pudo consultar la dirección del pin. Puede continuar con la captura.'}</p>}
  {(active.status==='ABSENT'||active.status==='UNAVAILABLE')&&<button type="button" onClick={()=>setRetry(value=>value+1)} className="text-sky-800">Reintentar dirección del pin</button>}
 </div></InfoWindow>;
}
