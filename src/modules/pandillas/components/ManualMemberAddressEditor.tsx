'use client';
import {useEffect,useState} from 'react';
import {GoogleMap,Marker} from '@react-google-maps/api';
import type {GoogleAddressInput} from '@/lib/providers/googleProvider';
import type {MemberDomicile} from '../pandillas.mapper';
import {createManualMemberDomicile,validManualAddressPoint,officialManualMunicipality} from '../manualMemberAddress';
import {INEGI_MUNICIPALITY_OPTIONS} from '../pandillasInfluenceSelection';
import {DossierPinAddressPopup} from './DossierPinAddressPopup';
import {DossierStreetViewPanel} from './DossierStreetViewPanel';

const emptyAddress=():GoogleAddressInput=>({municipality:'',neighborhood:'',street:'',exteriorNumber:''});
export type ManualAddressDraft={address:GoogleAddressInput;point:{lat:number;lng:number}};
export function ManualMemberAddressEditor({initial,initialDraft,onDiscard,onConfirm,onPendingChange,mapsReady,disabled=false}:{initial:MemberDomicile;initialDraft?:ManualAddressDraft;onDiscard?:()=>void;onConfirm:(patch:Partial<MemberDomicile>)=>void;onPendingChange:(pending:boolean)=>void;mapsReady:boolean;disabled?:boolean}) {
 const [address,setAddress]=useState<GoogleAddressInput>(()=>({...initialDraft?.address??initial.capturedAddress??emptyAddress()}));
 const [point,setPoint]=useState<{lat:number;lng:number}|null>(()=>initialDraft?.point??(validManualAddressPoint(initial.georreferencia)?{lat:initial.georreferencia!.lat,lng:initial.georreferencia!.lng}:null));
 const [dirty,setDirty]=useState(!!initialDraft),[dragging,setDragging]=useState(false),[error,setError]=useState('');
 const [center]=useState(()=>point??{lat:21.8853,lng:-102.2916});
 const pending=dirty||dragging;
 useEffect(()=>{onPendingChange(pending);return()=>onPendingChange(false);},[pending,onPendingChange]);
 const move=(event:google.maps.MapMouseEvent)=>{
  if(disabled)return;
  setDragging(false);const next={lat:event.latLng?.lat()??NaN,lng:event.latLng?.lng()??NaN};
  setDirty(true);
  if(!validManualAddressPoint(next)){setPoint(null);setError('Seleccione un punto válido en el mapa.');return;}
  setPoint(next);setError('');
 };
 const discard=()=>{setAddress({...initial.capturedAddress??emptyAddress()});setPoint(validManualAddressPoint(initial.georreferencia)?{lat:initial.georreferencia!.lat,lng:initial.georreferencia!.lng}:null);setDirty(false);setDragging(false);setError('');onDiscard?.();};
 const complete=!!officialManualMunicipality(address.municipality)&&Object.values(address).every(value=>!!value.trim())&&validManualAddressPoint(point);
 return <section aria-label="Captura manual de domicilio" className="space-y-3 rounded-xl border border-slate-700 p-4">
  <h4 className="font-bold text-sky-300">DOMICILIO MANUAL</h4>
  <p className="text-sm">Pulse en el mapa para colocar el pin o arrástrelo hasta el domicilio. Seleccione el municipio de la lista oficial y escriba colonia, calle y número. El pin define las coordenadas; recuperar una dirección automáticamente es opcional.</p>
  <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">
  <div className="min-w-0">{mapsReady?<GoogleMap mapContainerStyle={{width:'100%',height:'420px'}} center={center} zoom={16} options={{mapTypeId:'roadmap',streetViewControl:false,zoomControl:true,tilt:0}} onClick={move}>
   {point&&<Marker position={point} draggable={!disabled} onDragStart={()=>{if(!disabled)setDragging(true);}} onDragEnd={move} title="Domicilio manual: arrastre el pin"/>}
   {point&&<DossierPinAddressPopup point={point} mapsReady={mapsReady} dragging={dragging}/>}
  </GoogleMap>:<p role="status">Cargando mapa para colocar el domicilio…</p>}</div>
  {point&&<DossierStreetViewPanel point={point} mapsReady={mapsReady} dragging={dragging}/>}
  </div>
  {point?<output aria-label="Coordenadas del domicilio manual">Latitud: {point.lat} · Longitud: {point.lng}</output>:<p className="text-sm text-amber-300">Coloque el pin en el domicilio; el centro del mapa no se guarda como ubicación.</p>}
  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
   <label className="min-w-0">Municipio<select aria-label="Municipio manual" value={officialManualMunicipality(address.municipality)?.name??address.municipality} onChange={event=>{const value=event.target.value;setAddress(previous=>({...previous,municipality:value}));setDirty(true);setError('');}} className="block w-full min-w-0 rounded border border-slate-700 bg-slate-950 p-2"><option value="">Seleccione municipio</option>{INEGI_MUNICIPALITY_OPTIONS.map(item=><option key={item.code} value={item.name}>{item.name}</option>)}</select></label>
   {([['neighborhood','Colonia'],['street','Calle'],['exteriorNumber','Número']] as const).map(([key,label])=><label key={key} className="min-w-0">{label}<input aria-label={`${label} manual`} value={address[key]} maxLength={200} onChange={event=>{const value=event.target.value;setAddress(previous=>({...previous,[key]:value}));setDirty(true);setError('');}} className="block w-full min-w-0 rounded border border-slate-700 bg-slate-950 p-2"/></label>)}
  </div>
  <p className="text-xs text-slate-400">Si no tiene número, escriba S/N. La ubicación y los textos se incorporan al mapeo y los barridos como captura del usuario, sin validación de INEGI.</p>
  <button type="button" disabled={disabled||!mapsReady||!complete||dragging||!dirty} onClick={()=>{
   try{const patch=createManualMemberDomicile(address,point);onConfirm(patch);setDirty(false);setError('');}catch{setError('Complete los cuatro campos y coloque un pin válido antes de incorporar el domicilio.');}
  }} className="rounded border border-sky-700 px-4 py-2">Incorporar domicilio manual a la ficha</button>
  {pending&&<button type="button" onClick={discard} className="ml-3 text-sm">Descartar captura manual</button>}
  {error&&<p role="alert" className="text-amber-300">{error}</p>}
  <p className="text-xs text-slate-400">Para guardar en la nube, pulse Guardar cambios en la nube al final del módulo.</p>
 </section>;
}
