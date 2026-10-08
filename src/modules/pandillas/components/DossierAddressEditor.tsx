'use client';
import React, {useEffect,useRef,useState} from 'react';
import type {GoogleAddressInput,GoogleAddressCandidate,GoogleAddressResult} from '@/lib/providers/googleProvider';
import {convertDossierAddress,loadDossierAddress,saveDossierAddress} from '@/lib/pandillasDossierAddressActions';

import type { DossierPrivateAddress } from '../dossierPrivateAddress';

interface AddressSnapshot {
  address:GoogleAddressInput; confirmed:GoogleAddressCandidate|null;
  history:{address:GoogleAddressInput;candidate:GoogleAddressCandidate}[]; status:'CONFIRMED_SYNTHETIC'|'UNCONFIRMED';
}
const emptyAddress=():GoogleAddressInput=>({municipality:'',neighborhood:'',street:'',exteriorNumber:''});
const validCandidate=(candidate:GoogleAddressCandidate|null|undefined):candidate is GoogleAddressCandidate=>!!candidate
  && typeof candidate.latitude==='number' && Number.isFinite(candidate.latitude) && Math.abs(candidate.latitude)<=90
  && typeof candidate.longitude==='number' && Number.isFinite(candidate.longitude) && Math.abs(candidate.longitude)<=180
  && ['ROOFTOP','RANGE_INTERPOLATED','GEOMETRIC_CENTER','APPROXIMATE','UNKNOWN'].includes(candidate.precision)
  && typeof candidate.placeId==='string' && !!candidate.placeId.trim();

/** Independent synthetic editor. Never copies values into legacy or MASTER payloads. */
export function DossierAddressEditor({scope,privateAddress,onSyntheticChange}:{scope:string;privateAddress?:DossierPrivateAddress;onSyntheticChange?:(address:GoogleAddressInput,candidate:GoogleAddressCandidate|null)=>void}) {
  const [snapshot,setSnapshot]=useState<AddressSnapshot>({address:emptyAddress(),confirmed:null,history:[],status:'UNCONFIRMED'});
  const [result,setResult]=useState<GoogleAddressResult|null>(null),[selection,setSelection]=useState('');
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const sequence=useRef(0);
  const synthetic=process.env.NODE_ENV==='test';
  useEffect(()=>{
    const token=++sequence.current;setSnapshot({address:emptyAddress(),confirmed:null,history:[],status:'UNCONFIRMED'});
    setResult(null);setSelection('');setOpen(false);setBusy(false);setError('');
    if(privateAddress) {
      const location=privateAddress.location;
      const confirmed=location?.validity==='CURRENT'?{placeId:location.providerPlaceId,latitude:location.latitude,longitude:location.longitude,precision:location.precision,formattedAddress:'',partialMatch:true,matchType:'APPROXIMATE' as const,types:[],addressComponents:[]}:null;
      setSnapshot({address:{...privateAddress.address},confirmed,history:[],status:confirmed?'CONFIRMED_SYNTHETIC':'UNCONFIRMED'});
    }
    if(synthetic && scope && !privateAddress)void loadDossierAddress(scope).then(value=>{
      if(token!==sequence.current||!value)return;
      const saved=value as AddressSnapshot;
      if(saved.status!=='CONFIRMED_SYNTHETIC'||!validCandidate(saved.confirmed)
        ||!saved.address||Object.values(saved.address).some(v=>typeof v!=='string'||!v.trim())||!Array.isArray(saved.history)) {
        setError('No se pudo validar el registro sintético recuperado.');return;
      }
      setSnapshot(saved);
    }).catch(()=>{if(token===sequence.current)setError('No se pudo recuperar la demostración.');});
    return()=>{++sequence.current;};
  },[scope,synthetic]);
  useEffect(()=>{if(!open)return;const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
    document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[open]);
  const change=(key:keyof GoogleAddressInput,value:string)=>{
    ++sequence.current;setBusy(false);setResult(null);setSelection('');setOpen(false);setError('');
    if(synthetic && scope) onSyntheticChange?.({...snapshot.address,[key]:value},null);
    setSnapshot(previous=>({...previous,address:{...previous.address,[key]:value},confirmed:null,status:'UNCONFIRMED',
      history:previous.confirmed?[...previous.history,{address:{...previous.address},candidate:previous.confirmed}]:previous.history}));
  };
  const candidates=result&&result.status!=='ERROR'?result.candidates:[];
  const candidate=/^(0|[1-9]\d*)$/.test(selection)?candidates[Number(selection)]:undefined;
  const convert=async()=>{
    if(Object.values(snapshot.address).some(value=>!value.trim())){setError('Complete los cuatro campos de domicilio.');return;}
    const token=++sequence.current;setBusy(true);setError('');setResult(null);setSelection('');
    try {
      const response=await convertDossierAddress({...snapshot.address});
      if(token!==sequence.current)return;
      if(response.status==='ERROR'){setError('Conversión no autorizada o proveedor no disponible. No se guardó una ubicación.');return;}
      if(response.candidates.some(c=>!validCandidate(c))){setError('El proveedor devolvió coordenadas no verificables.');return;}
      setResult(response);
    }catch{if(token===sequence.current)setError('No se pudo convertir la dirección. No se guardó una ubicación.');}
    finally{if(token===sequence.current)setBusy(false);}
  };
  const accept=async()=>{
    if(!synthetic||!scope||!validCandidate(candidate))return;
    const token=++sequence.current;setBusy(true);setError('');
    const confirmed:AddressSnapshot={...snapshot,confirmed:structuredClone(candidate),status:'CONFIRMED_SYNTHETIC'};
    try{await saveDossierAddress(scope,confirmed);if(token!==sequence.current)return;setSnapshot(confirmed);onSyntheticChange?.(confirmed.address,confirmed.confirmed);setOpen(false);}
    catch{if(token===sequence.current)setError('Guardado sintético rechazado. La ubicación no está confirmada.');}
    finally{if(token===sequence.current)setBusy(false);}
  };
  return <section aria-label="DOMICILIO — demostración" className="rounded-xl border border-slate-700 p-4 space-y-3">
    <h4 className="font-bold text-sky-300">DOMICILIO</h4>
    <p>{!scope && "Identidad estable del integrante pendiente de vinculación; almacenamiento bloqueado. "}Demostración con direcciones ficticias. Conversión y guardado institucionales no activados.</p>
    <div className="grid grid-cols-2 gap-3">{([
      ['municipality','Municipio'],['neighborhood','Colonia'],['street','Calle'],['exteriorNumber','Número de casa'],
    ] as const).map(([key,label])=><label key={key}>{label}<input aria-label={label} value={snapshot.address[key]}
      onChange={e=>change(key,e.target.value)} className="block w-full border border-slate-700 bg-slate-950 p-2" /></label>)}</div>
    <button type="button" disabled={busy} onClick={convert}>CONVERTIR A COORDENADAS</button>
    {result&&result.status!=='ERROR'&&<p role="status">{result.status==='NOT_FOUND'?'Sin resultados.':result.status==='AMBIGUOUS'?'Varias coincidencias: seleccione una explícitamente.':result.status==='APPROXIMATE'?'Coincidencia aproximada; no acredita domicilio exacto.':'Propuesta de coincidencia exacta; requiere revisión humana.'}</p>}
    {candidates.length>0&&<label>Propuesta<select aria-label="Candidato" value={selection} onChange={e=>setSelection(e.target.value)}>
      <option value="">Seleccione una propuesta</option>{candidates.map((c,i)=><option key={`${c.placeId}:${i}`} value={String(i)}>Propuesta {i+1} — {c.precision}</option>)}
    </select></label>}
    <button type="button" disabled={!synthetic||!validCandidate(candidate)||busy} onClick={()=>setOpen(true)}>VISUALIZAR</button>
    {snapshot.confirmed&&<output aria-label="Ubicación confirmada">Latitud: {snapshot.confirmed.latitude} · Longitud: {snapshot.confirmed.longitude} · {snapshot.confirmed.precision} · CONFIRMADA SÓLO EN PRUEBA</output>}
    {!snapshot.confirmed&&snapshot.history.length>0&&<p>Ubicación anterior invalidada; conservada en historial sintético, sin posición vigente.</p>}
    {error&&<p role="alert">{error}</p>}
    {open&&validCandidate(candidate)&&<div role="dialog" aria-modal="true" aria-label="Confirmar ubicación ficticia" className="fixed inset-4 z-[1100] bg-slate-950 border border-slate-500 p-6 overflow-auto">
      <h4>MAPA DE PRUEBA — PUNTO FICTICIO</h4><p>{candidate.precision} · {candidate.matchType}. No representa un domicilio real.</p>
      <svg role="img" aria-label="Pin ficticio de la propuesta" viewBox="0 0 360 160" width="360" height="160">
        <rect width="360" height="160" fill="#dbeafe"/><path d="M0 80H360 M180 0V160" stroke="#94a3b8"/>
        <circle cx={(candidate.longitude+180)} cy={(90-candidate.latitude)*160/180} r="7" fill="#b91c1c"/>
      </svg><p>Esquema cartográfico sintético, sin mapa base: latitud {candidate.latitude}, longitud {candidate.longitude}.</p>
      <button type="button" disabled={busy} onClick={accept}>ACEPTAR UBICACIÓN</button>
      <button type="button" onClick={()=>setOpen(false)}>CANCELAR</button>
    </div>}
  </section>;
}
