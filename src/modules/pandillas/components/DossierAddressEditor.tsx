'use client';
import React, {useEffect,useRef,useState} from 'react';
import { GoogleMap, Marker } from '@react-google-maps/api';
import type {GoogleAddressInput,GoogleAddressCandidate,GoogleAddressResult} from '@/lib/providers/googleProvider';
import {convertDossierAddress,reverseDossierPoint,loadDossierAddress,saveDossierAddress} from '@/lib/pandillasDossierAddressActions';
import {readDossierStreets} from '../dossierStreetClient';
import type {InegiAddressReference} from '@/types/inegiAddressReference';
import type {DossierLookupResult} from '@/services/pandillasDossierGeocodingService';

import type { DossierPrivateAddress } from '../dossierPrivateAddress';
import {DossierPinAddressPopup} from './DossierPinAddressPopup';
import {DossierStreetViewPanel} from './DossierStreetViewPanel';
import type { PrivateAddressPresentation, PrivatePresentationContext } from '../dossierPrivateAddressPresentation';

/** Optional, caller-validated display input; counters are local, never authentication proof. */
interface PrivatePresentationInput {
  value:PrivateAddressPresentation;
  context:PrivatePresentationContext;
}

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

/** Capture-only integration has no persistence transport or MASTER payload. */
type InitialCapture={address:GoogleAddressInput;reference:InegiAddressReference;point?:{lat:number;lng:number}};
export function DossierAddressEditor({initialCapture,onPendingChange,onManualCapture,scope,privateAddress,onSyntheticChange,onAddressConfirmed,captureOnly=false,mapsReady=false,projectId,gangId,privatePresentation,nominalMunicipalities}:{initialCapture?:InitialCapture;onManualCapture?:(address:GoogleAddressInput,point:{lat:number;lng:number})=>void;onPendingChange?:(pending:boolean)=>void;scope:string;privateAddress?:DossierPrivateAddress;onSyntheticChange?:(address:GoogleAddressInput,candidate:GoogleAddressCandidate|null)=>void;onAddressConfirmed?:(address:GoogleAddressInput,candidate:GoogleAddressCandidate)=>void;captureOnly?:boolean;mapsReady?:boolean;projectId?:string;gangId?:string;privatePresentation?:PrivatePresentationInput;nominalMunicipalities?:readonly {code:string;name:string}[]}) {
  // Render-time checks avoid a stale private frame while effects reset capture state.
  const presentation=(()=>{
    if(!privatePresentation)return null;
    const discarded:PrivateAddressPresentation={status:'DISCARDED',code:'STALE_CONTEXT'};
    try {
      const {value,context:{requested,current,resolvedIdentity,requestedSessionGeneration,currentSessionGeneration}}=privatePresentation;
      if(![requested.generation,current.generation,requestedSessionGeneration,currentSessionGeneration].every(n=>Number.isSafeInteger(n)&&n>=0)
        ||requested.generation!==current.generation||requestedSessionGeneration!==currentSessionGeneration
        ||scope!==current.scope.memberIdentityId||projectId!==current.scope.custodyProjectId
        ||(['custodyProjectId','gangId','memberIdentityId'] as const).some(k=>requested.scope[k]!==current.scope[k])
        ||(['gangId','memberIdentityId','expectedIdentityVersion','expectedMasterUpdatedAt'] as const).some(k=>requested.identity[k]!==current.identity[k]))return discarded;
      if(value.status!=='HYDRATED')return value;
      if(resolvedIdentity.status!=='VERIFIED'
        ||(['custodyProjectId','gangId','memberIdentityId'] as const).some(k=>value.view.scope[k]!==current.scope[k]||resolvedIdentity.scope[k]!==current.scope[k])
        ||current.identity.memberIdentityId!==current.scope.memberIdentityId||current.identity.gangId!==current.scope.gangId
        ||resolvedIdentity.identityVersion!==current.identity.expectedIdentityVersion||resolvedIdentity.masterUpdatedAt!==current.identity.expectedMasterUpdatedAt
        ||!Number.isSafeInteger(value.view.revision)||value.view.revision<1
        ||[requested.minimumRevision,current.minimumRevision].some(n=>n!==null&&(!Number.isSafeInteger(n)||n<1||value.view.revision<n))
        ||value.view.readOnly!==true||value.view.writeEnabled!==false||value.view.residenceAccredited!==false||value.view.institutionalEligibility!=='BLOCKED')return discarded;
      return value;
    }catch{return discarded;}
  })();
  const [snapshot,setSnapshot]=useState<AddressSnapshot>({address:emptyAddress(),confirmed:null,history:[],status:'UNCONFIRMED'});
  const [result,setResult]=useState<DossierLookupResult|null>(null),[selection,setSelection]=useState('');
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const sequence=useRef(0);
  const initialCaptureRef=useRef(initialCapture);
  const [streetId,setStreetId]=useState('');
  const [streetSearch,setStreetSearch]=useState('');
  const streetAbort=useRef<AbortController|null>(null);
  const synthetic=process.env.NODE_ENV==='test';
  const [municipalities,setMunicipalities]=useState<{code:string;name:string}[]>(nominalMunicipalities?[...nominalMunicipalities]:[]);
  const [municipalityError,setMunicipalityError]=useState(''),[municipalitiesBusy,setMunicipalitiesBusy]=useState(false);
  const municipalityController=useRef<AbortController|null>(null);
  const [municipalityCode,setMunicipalityCode]=useState('');
  const [settlementId,setSettlementId]=useState('');
  useEffect(()=>setStreetSearch(''),[settlementId]);
  const [settlements,setSettlements]=useState<{cvegeo:string;name:string;municipalityCode:string;settlementType?:string}[]>([]);
  const [catalogBusy,setCatalogBusy]=useState(false),[catalogError,setCatalogError]=useState(''),[colonySearch,setColonySearch]=useState('');
  const [catalogProgress,setCatalogProgress]=useState<{loaded:number;total:number}|null>(null);
  const catalogAbort=useRef<AbortController|null>(null);
  const catalogSequence=useRef(0);
  const streetSequence=useRef(0);
  const [streets,setStreets]=useState<{placeId:string;name:string;description:string;source:'INEGI'}[]>([]);
  const [streetBusy,setStreetBusy]=useState(false),[streetNotice,setStreetNotice]=useState('');
  const [mapPin,setMapPin]=useState<{key:string;latitude:number;longitude:number}|null>(null),[pinDragging,setPinDragging]=useState(false);
  const [pinError,setPinError]=useState<{key:string;text:string}|null>(null);
  const lookupContext=projectId&&municipalityCode&&settlementId?{projectId,...(gangId?{gangId}:{}),municipalityCode,cvegeo:settlementId,...(streetId?{streetId}:{})}:undefined;
  const lookupStreets=async()=>{
    if(!lookupContext)return;
    streetAbort.current?.abort();const controller=new AbortController();streetAbort.current=controller;
    const token=++streetSequence.current;setStreetBusy(true);setStreets([]);setStreetNotice('');
    try{const response=await readDossierStreets(lookupContext,controller.signal);if(token!==streetSequence.current)return;
      if(response.status==='ERROR'){setStreetNotice(response.code==='SESSION_INVALID'?'Su sesión expiró. Vuelva a iniciar sesión para cargar las calles.':response.code==='ACCESS_DENIED'?'Su sesión no tiene acceso a la pandilla seleccionada.':response.code==='RATE_LIMITED'?'Se realizaron demasiadas consultas. Espere un momento y reintente.':'No se pudieron cargar las calles INEGI de esta colonia. Reintente la consulta.');return;}
      if(streetId&&!response.items.some(item=>item.placeId===streetId)){setStreetId('');setResult(null);setSelection('');setSnapshot(previous=>({...previous,address:{...previous.address,street:'',exteriorNumber:''},confirmed:null}));}
      setStreets(response.items);setStreetNotice(response.items.length?'':'No se encontraron calles para el asentamiento seleccionado. Esto no significa que no existan: revise el nombre y el tipo de asentamiento o reintente.');
    }catch{if(token===streetSequence.current&&!controller.signal.aborted)setStreetNotice('No se pudieron cargar las calles INEGI. Reintente la consulta.');}
    finally{if(token===streetSequence.current)setStreetBusy(false);}
  };
  const loadMunicipalities=()=>{
    municipalityController.current?.abort();const controller=new AbortController();municipalityController.current=controller;
    setMunicipalitiesBusy(true);setMunicipalityError('');
    void fetch('/api/pandillas/territorio/municipios',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error(response.status===401?'SESSION_EXPIRED':response.status===403?'CATALOG_DENIED':'CATALOG_UNAVAILABLE');return response.json();})
      .then(value=>{if(controller.signal.aborted)return;
        if(!Array.isArray(value.items)||value.items.some((item:any)=>! /^(00[1-9]|01[01])$/.test(item.code)||typeof item.name!=='string'))throw new Error('CATALOG_INVALID');
        setMunicipalities(value.items.map((item:any)=>({code:item.code,name:item.name})));
      }).catch(error=>{if(!controller.signal.aborted){setMunicipalities([]);setMunicipalityError(error instanceof Error&&error.message==='SESSION_EXPIRED'?'Su sesión institucional expiró o no es válida. Inicie sesión nuevamente y vuelva a abrir la ficha para cargar los municipios.':error instanceof Error&&error.message==='CATALOG_DENIED'?'Su sesión no tiene permiso para consultar los municipios.':'No se pudo cargar la lista de municipios. Reintente la consulta.');}})
      .finally(()=>{if(!controller.signal.aborted)setMunicipalitiesBusy(false);});
  };
  useEffect(()=>{
    // Production supplies the same public nominal catalogue as the influence
    // selector. Loading eleven public labels must not depend on a SQL session.
    // Settlement queries, geocoding and writes keep their server authorization.
    if(nominalMunicipalities){municipalityController.current?.abort();setMunicipalities([...nominalMunicipalities]);setMunicipalityError('');setMunicipalitiesBusy(false);return;}
    if(!captureOnly)return;setMunicipalities([]);loadMunicipalities();
    return()=>municipalityController.current?.abort();
  },[captureOnly,projectId,gangId,nominalMunicipalities]);
  const loadSettlements=async(code:string)=>{
    catalogAbort.current?.abort();const controller=new AbortController();catalogAbort.current=controller;
    const token=++catalogSequence.current;setCatalogBusy(true);setCatalogError('');setCatalogProgress(null);setSettlements([]);
    try{
      let after:string|null=null,version:string|undefined,total:number|undefined;const collected=new Map<string,{cvegeo:string;name:string;municipalityCode:string}>();const cursors=new Set<string>();
      for(let page=0;page<20;page++){
      const query=new URLSearchParams({municipalityCode:code,limit:'1000'});if(after)query.set('afterCvegeo',after);
      const response=await fetch(`/api/pandillas/dossier/address-catalog?${query}`,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
      if(!response.ok)throw new Error(response.status===401?'SESSION_EXPIRED':response.status===403?'CATALOG_DENIED':'CATALOG_UNAVAILABLE');const value=await response.json();
      if(token!==catalogSequence.current)return;
      if(!Array.isArray(value.items)||value.items.some((item:any)=>typeof item.cvegeo!=='string'||!/^01\d{11}$/.test(item.cvegeo)||item.cvegeo.slice(2,5)!==code||item.municipalityCode!==code||typeof item.name!=='string')
        ||value.nextAfterCvegeo!==null&&(typeof value.nextAfterCvegeo!=='string'||!/^01\d{11}$/.test(value.nextAfterCvegeo)||value.nextAfterCvegeo.slice(2,5)!==code)
        ||!Number.isSafeInteger(value.total)||value.total<0||value.total>20000||typeof value.datasetVersionId!=='string'||!value.datasetVersionId
        ||total!==undefined&&total!==value.total||version!==undefined&&version!==value.datasetVersionId)throw new Error('CATALOG_INVALID');
      total=value.total;version=value.datasetVersionId;
      for(const item of value.items){if(collected.has(item.cvegeo)||after&&item.cvegeo<=after)throw new Error('CATALOG_INVALID');collected.set(item.cvegeo,item);}
      if(collected.size>value.total)throw new Error('CATALOG_INVALID');setCatalogProgress({loaded:collected.size,total:value.total});
      if(value.nextAfterCvegeo===null){if(collected.size!==value.total)throw new Error('CATALOG_INCOMPLETE');setSettlements([...collected.values()].sort((a,b)=>a.name.localeCompare(b.name,'es',{sensitivity:'base',numeric:true})||a.cvegeo.localeCompare(b.cvegeo)));return;}
      if(!value.items.length||cursors.has(value.nextAfterCvegeo)||value.nextAfterCvegeo!==value.items.at(-1).cvegeo)throw new Error('CATALOG_INVALID');cursors.add(value.nextAfterCvegeo);after=value.nextAfterCvegeo;
      }throw new Error('CATALOG_INCOMPLETE');
    }catch(error){if(token===catalogSequence.current)setCatalogError(error instanceof Error&&error.message==='SESSION_EXPIRED'?'Su sesión expiró. Inicie sesión nuevamente para consultar las colonias.':error instanceof Error&&error.message==='CATALOG_DENIED'?'Su sesión no tiene permiso para consultar el catálogo.':'No se pudo cargar el catálogo de colonias INEGI. Reintente la consulta.');}
    finally{if(token===catalogSequence.current)setCatalogBusy(false);}
  };
  useEffect(()=>{
    const token=++sequence.current;setSnapshot({address:emptyAddress(),confirmed:null,history:[],status:'UNCONFIRMED'});
    setResult(null);setSelection('');setOpen(false);setBusy(false);setError('');
    if(privateAddress) {
      const location=privateAddress.location;
      const confirmed=location?.validity==='CURRENT'?{placeId:location.providerPlaceId,latitude:location.latitude,longitude:location.longitude,precision:location.precision,formattedAddress:'',partialMatch:true,matchType:'APPROXIMATE' as const,types:[],addressComponents:[]}:null;
      setSnapshot({address:{...privateAddress.address},confirmed,history:[],status:confirmed?'CONFIRMED_SYNTHETIC':'UNCONFIRMED'});
    }
    setMunicipalityCode('');setSettlementId('');setSettlements([]);setColonySearch('');setCatalogProgress(null);catalogAbort.current?.abort();++catalogSequence.current;
    if(!captureOnly && synthetic && scope && !privateAddress)void loadDossierAddress(scope).then(value=>{
      if(token!==sequence.current||!value)return;
      const saved=value as AddressSnapshot;
      if(saved.status!=='CONFIRMED_SYNTHETIC'||!validCandidate(saved.confirmed)
        ||!saved.address||Object.values(saved.address).some(v=>typeof v!=='string'||!v.trim())||!Array.isArray(saved.history)) {
        setError('No se pudo validar el registro sintético recuperado.');return;
      }
      setSnapshot(saved);
    }).catch(()=>{if(token===sequence.current)setError('No se pudo recuperar la demostración.');});
    setStreetId('');setStreets([]);setStreetNotice('');setStreetBusy(false);++streetSequence.current;streetAbort.current?.abort();
    const saved=initialCaptureRef.current;
    if(captureOnly&&saved){
      setMunicipalityCode(saved.reference.municipalityCode);setSettlementId(saved.reference.colonyCode);setStreetId(`${saved.reference.localityCode}-${saved.reference.streetCode}`);
      const confirmed:GoogleAddressCandidate|null=saved.point?{placeId:`${saved.reference.localityCode}-${saved.reference.streetCode}`,formattedAddress:`${saved.address.street} ${saved.address.exteriorNumber}, ${saved.address.neighborhood}, ${saved.address.municipality}`,latitude:saved.point.lat,longitude:saved.point.lng,precision:'UNKNOWN',partialMatch:true,matchType:'APPROXIMATE',positionSource:'OPERATOR_MAP_PIN',inegiReference:saved.reference,types:['route'],addressComponents:[]}:null;
      setSnapshot({address:{...saved.address},confirmed,history:[],status:'UNCONFIRMED'});
      if(confirmed){setResult({status:'APPROXIMATE',candidates:[confirmed],requiresHumanReview:true});setSelection('0');}
      void loadSettlements(saved.reference.municipalityCode);
    }
    return()=>{streetAbort.current?.abort();++sequence.current;++catalogSequence.current;++streetSequence.current;catalogAbort.current?.abort();};
  },[scope,synthetic,captureOnly,projectId,gangId]);
  useEffect(()=>{if(!open)return;const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){++sequence.current;setBusy(false);setOpen(false);}};
    document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[open]);
  const change=(key:keyof GoogleAddressInput,value:string)=>{
    setMapPin(null);setPinDragging(false);
    if(key==='neighborhood'||key==='municipality'){streetAbort.current?.abort();++streetSequence.current;setStreetBusy(false);setStreets([]);setStreetId('');setStreetNotice('');}
    ++sequence.current;setBusy(false);setResult(null);setSelection('');setOpen(false);setError('');
    if(!captureOnly && synthetic && scope) onSyntheticChange?.({...snapshot.address,[key]:value},null);
    setSnapshot(previous=>({...previous,address:{...previous.address,...(captureOnly&&key==='neighborhood'?{street:'',exteriorNumber:''}:{}),...(captureOnly&&key==='street'?{exteriorNumber:''}:{}),[key]:value},confirmed:null,status:'UNCONFIRMED',
      history:previous.confirmed?[...previous.history,{address:{...previous.address},candidate:previous.confirmed}]:previous.history}));
  };
  useEffect(()=>{if(lookupContext)void lookupStreets();},[projectId,gangId,municipalityCode,settlementId]);
  const candidates=result&&result.status!=='ERROR'?result.candidates:[];
  const candidate=/^(0|[1-9]\d*)$/.test(selection)?candidates[Number(selection)]:undefined;
  const providerExact=validCandidate(candidate)&&result?.status!=='AMBIGUOUS'&&!candidate.partialMatch
    && ['ROOFTOP','RANGE_INTERPOLATED'].includes(candidate.precision)
    && candidate.types.includes('street_address')
    && candidate.addressComponents.some(component=>component.types.includes('country')&&component.shortName==='MX')
    && ([['exteriorNumber',['street_number']],['street',['route']],['neighborhood',['neighborhood','sublocality','sublocality_level_1']],['municipality',['locality','administrative_area_level_2']]] as const)
      .every(([field,types])=>candidate.addressComponents.some(component=>component.types.some(type=>(types as readonly string[]).includes(type))
        && component.longName.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-MX')===snapshot.address[field].normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-MX')));
  const pinKey=JSON.stringify([scope,projectId,gangId,snapshot.address,selection,candidate?.placeId,candidate?.latitude,candidate?.longitude]);
  const adjustedPin=mapPin?.key===pinKey?mapPin:null;
  const displayedPoint=adjustedPin??candidate;
  const pointKey=JSON.stringify([pinKey,displayedPoint?.latitude,displayedPoint?.longitude]);
  const pinContext=useRef(pointKey);pinContext.current=pointKey;
  const mapCenter=useRef<{key:string;point:{lat:number;lng:number}}|null>(null);
  const markerPosition=useRef<{lat:number;lng:number}|null>(null);
  if(candidate&&mapCenter.current?.key!==pinKey)mapCenter.current={key:pinKey,point:{lat:candidate.latitude,lng:candidate.longitude}};
  if(displayedPoint&&(markerPosition.current?.lat!==displayedPoint.latitude||markerPosition.current?.lng!==displayedPoint.longitude))markerPosition.current={lat:displayedPoint.latitude,lng:displayedPoint.longitude};
  const usablePoint=(p:{latitude:number;longitude:number}|null|undefined)=>!!p&&Number.isFinite(p.latitude)&&p.latitude>=21&&p.latitude<=22.8&&Number.isFinite(p.longitude)&&p.longitude>=-103.2&&p.longitude<=-101.5;
  // Visual confirmation is an operator decision, not provider verification.
  const activePinError=pinError?.key===pinKey?pinError.text:'';
  const confirmable=validCandidate(candidate)&&usablePoint(displayedPoint)&&!pinDragging&&!activePinError&&(!captureOnly||mapsReady);
  const movePin=(event:google.maps.MapMouseEvent)=>{
    if(busy)return;
    setPinDragging(false);const latitude=event.latLng?.lat(),longitude=event.latLng?.lng();
    if(typeof latitude!=='number'||typeof longitude!=='number'||!usablePoint({latitude,longitude})){setPinError({key:pinKey,text:'Coloque el pin dentro del área de Aguascalientes.'});return;}
    setPinError(null);setError('');setMapPin({key:pinKey,latitude,longitude});
  };
  const capturePending=captureOnly&&(!!municipalityCode||Object.values(snapshot.address).some(value=>!!value.trim()))&&!snapshot.confirmed;
  useEffect(()=>{onPendingChange?.(capturePending);return()=>onPendingChange?.(false);},[capturePending,onPendingChange]);
  const clearCapture=()=>{streetAbort.current?.abort();catalogAbort.current?.abort();++catalogSequence.current;++streetSequence.current;++sequence.current;setMunicipalityCode('');setSettlementId('');setStreetId('');setSettlements([]);setStreets([]);setCatalogBusy(false);setStreetBusy(false);setCatalogError('');setStreetNotice('');setColonySearch('');setCatalogProgress(null);setResult(null);setSelection('');setOpen(false);setBusy(false);setError('');setSnapshot({address:emptyAddress(),confirmed:null,history:[],status:'UNCONFIRMED'});};
  const convert=async(openMap=false)=>{
    if(captureOnly&&openMap&&validCandidate(snapshot.confirmed)){setResult({status:'APPROXIMATE',candidates:[snapshot.confirmed],requiresHumanReview:true});setSelection('0');setOpen(true);return;}
    setMapPin(null);setPinDragging(false);
    if(Object.values(snapshot.address).some(value=>!value.trim())){setError('Complete los cuatro campos de domicilio.');return;}
    const token=++sequence.current;setBusy(true);setError('');setResult(null);setSelection('');
    setOpen(false);
    if(captureOnly)setSnapshot(previous=>({...previous,confirmed:null,status:'UNCONFIRMED',
      history:previous.confirmed?[...previous.history,{address:{...previous.address},candidate:previous.confirmed}]:previous.history}));
    try {
      const response=await convertDossierAddress({...snapshot.address},captureOnly?lookupContext:undefined);
      if(token!==sequence.current)return;
      if(response.status==='ERROR'){setError('Conversión no autorizada o proveedor no disponible. No se guardó una ubicación.');return;}
      if(response.candidates.some(c=>!validCandidate(c))){setError('El proveedor devolvió coordenadas no verificables.');return;}
      setResult(response);
      if(captureOnly&&openMap){if(response.candidates.length!==1){setError('No se pudo obtener una referencia única de la calle elegida. Reintente la lista INEGI.');return;}setSelection('0');setOpen(true);}
    }catch{if(token===sequence.current)setError('No se pudo convertir la dirección. No se guardó una ubicación.');}
    finally{if(token===sequence.current)setBusy(false);}
  };
  const [pinAddress,setPinAddress]=useState<{key:string;text:string}|null>(null);
  useEffect(()=>{
    if(!open||!captureOnly||!displayedPoint||!lookupContext)return;
    let current=true;const point={latitude:displayedPoint.latitude,longitude:displayedPoint.longitude},key=pointKey;
    const timer=setTimeout(()=>{void reverseDossierPoint(point,lookupContext).then(value=>{if(current)setPinAddress({key,text:value.status==='RESOLVED'?`Colonia: ${value.address.neighborhood} · Calle: ${value.address.street} · Número capturado: ${snapshot.address.exteriorNumber||'Sin número'}`:'No hay calle INEGI verificada para este punto.'});}).catch(()=>{if(current)setPinAddress({key,text:'Consulta INEGI no disponible para este punto.'});});},700);
    return()=>{current=false;clearTimeout(timer);};
  },[open,captureOnly,pointKey,projectId,gangId,municipalityCode,settlementId]);
  const accept=async()=>{
    if(captureOnly){
      if(!open||!confirmable||!candidate)return;
      const confirmed:GoogleAddressCandidate=adjustedPin||!providerExact?{...structuredClone(candidate),latitude:displayedPoint!.latitude,longitude:displayedPoint!.longitude,precision:'UNKNOWN',partialMatch:true,matchType:'APPROXIMATE',positionSource:'OPERATOR_MAP_PIN'}:structuredClone(candidate);
      let address={...snapshot.address};const ticket=++sequence.current,key=pointKey;setBusy(true);setError('');
      try{
        if(confirmed.positionSource==='OPERATOR_MAP_PIN'){
          if(!lookupContext)throw Error('Seleccione municipio y colonia antes de confirmar el punto.');
          const resolved=await reverseDossierPoint({latitude:confirmed.latitude,longitude:confirmed.longitude},lookupContext);
          if(ticket!==sequence.current||key!==pinContext.current)return;
          if(resolved.status!=='RESOLVED')throw Error(resolved.code==='SESSION_INVALID'?'Su sesión no es válida. Inicie sesión antes de reintentar.':onManualCapture?'No se encontró una calle INEGI para este pin. Use «Capturar este punto manualmente» para conservar sus coordenadas y escribir el domicilio.':'No se pudo recuperar el domicilio del pin. Reintente la validación.');
          address={...resolved.address,exteriorNumber:resolved.address.exteriorNumber||snapshot.address.exteriorNumber};confirmed.formattedAddress=`${address.street} ${address.exteriorNumber}, ${address.neighborhood}, ${address.municipality}`;confirmed.addressSource='REVERSE_GEOCODE';
          confirmed.inegiReference=resolved.inegiReference;
          if(resolved.inegiReference)setStreetId(`${resolved.inegiReference.localityCode}-${resolved.inegiReference.streetCode}`);
          setMunicipalityCode(resolved.municipalityCode);setSettlementId(resolved.cvegeo??'');setColonySearch('');
          if(resolved.municipalityCode!==municipalityCode)void loadSettlements(resolved.municipalityCode);
        }
        if(ticket!==sequence.current||key!==pinContext.current)return;
        setSnapshot(previous=>({...previous,address,confirmed,status:'UNCONFIRMED'}));
        if(confirmed.addressSource==='REVERSE_GEOCODE'){setResult({status:'APPROXIMATE',candidates:[structuredClone(confirmed)],requiresHumanReview:true});setSelection('0');setMapPin(null);setPinError(null);}
        onAddressConfirmed?.({...address},structuredClone(confirmed));setOpen(false);
      }catch(e){if(ticket===sequence.current)setError(e instanceof Error?e.message:'No se pudo confirmar el domicilio del punto.');}finally{if(ticket===sequence.current)setBusy(false);}
      return;
    }
    if(!synthetic||!scope||!validCandidate(candidate))return;
    const token=++sequence.current;setBusy(true);setError('');
    const confirmed:AddressSnapshot={...snapshot,confirmed:structuredClone(candidate),status:'CONFIRMED_SYNTHETIC'};
    try{await saveDossierAddress(scope,confirmed);if(token!==sequence.current)return;setSnapshot(confirmed);onSyntheticChange?.(confirmed.address,confirmed.confirmed);setOpen(false);}
    catch{if(token===sequence.current)setError('Guardado sintético rechazado. La ubicación no está confirmada.');}
    finally{if(token===sequence.current)setBusy(false);}
  };
  return <section aria-label="DOMICILIO — demostración" className="rounded-xl border border-slate-700 p-4 space-y-3">
    <h4 className="font-bold text-sky-300">DOMICILIO</h4>
    {presentation&&<section aria-label="Domicilio privado recuperado — solo lectura" className="border border-slate-600 rounded p-3">
      <h5>DOMICILIO RECUPERADO — SOLO LECTURA</h5>
      <p role="status">{presentation.status}</p>
      {presentation.status==='HYDRATED'?<>
        <dl>{([['municipality','Municipio'],['neighborhood','Colonia'],['street','Calle'],['exteriorNumber','Número exterior']] as const).map(([field,label])=>
          <React.Fragment key={field}><dt>{label}</dt><dd>{presentation.view.address[field]}</dd></React.Fragment>)}</dl>
        <p>Revisión recuperada: {presentation.view.revision} · Estado registrado: {presentation.view.locationStatus}</p>
        {presentation.view.recoveredLocation&&<p>Coordenadas recuperadas: {presentation.view.recoveredLocation.latitude}, {presentation.view.recoveredLocation.longitude} · Precisión: {presentation.view.recoveredLocation.precision}</p>}
        <p>Referencias territoriales: {presentation.view.territoryStatus}</p>
        <p>No acredita residencia. Sin nueva confirmación visual; almacenamiento institucional bloqueado.</p>
      </>:<p>{presentation.status==='ABSENT'?'Sin domicilio recuperado.':presentation.status==='BLOCKED'?'Presentación privada bloqueada.':'Presentación descartada por cambio de contexto.'}</p>}
    </section>}
    <p>{captureOnly?(onAddressConfirmed?'Valide la ubicación para copiar el domicilio y las coordenadas al formulario del integrante. Después guarde los cambios del integrante.':'Búsqueda sujeta a sesión y READ del proyecto custodio. Captura provisional: no se incorpora al integrante ni se guarda en MASTER.'):'Demostración con direcciones ficticias. Conversión y guardado institucionales no activados.'}</p>
    {captureOnly&&<div className="min-w-0 space-y-3" aria-label="Captura de domicilio INEGI">
      {!settlementId?<div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="min-w-0">Municipio<select aria-label="Municipio" value={municipalityCode} className="block w-full min-w-0 max-w-full rounded border border-slate-700 bg-slate-950 p-2" disabled={municipalitiesBusy||!municipalities.length} onChange={event=>{
          const code=event.target.value;setMunicipalityCode(code);setSettlementId('');setColonySearch('');change('municipality',municipalities.find(item=>item.code===code)?.name??'');
          setSnapshot(previous=>({...previous,address:{municipality:municipalities.find(item=>item.code===code)?.name??'',neighborhood:'',street:'',exteriorNumber:''}}));
          if(code)void loadSettlements(code);
        }}><option value="">Seleccione municipio</option>{municipalities.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
        {municipalityCode&&<label className="min-w-0">Colonia / asentamiento<select aria-label="Colonia" className="block w-full min-w-0 max-w-full rounded border border-slate-700 bg-slate-950 p-2" value="" disabled={catalogBusy||!settlements.length} onChange={event=>{setSettlementId(event.target.value);change('neighborhood',settlements.find(item=>item.cvegeo===event.target.value)?.name??'');}}><option value="">{catalogBusy?'Cargando colonias…':'Seleccione colonia'}</option>{settlements.filter(item=>item.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(colonySearch.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim())).map(item=><option key={item.cvegeo} value={item.cvegeo}>{item.name}{item.settlementType?` · ${item.settlementType}`:''}</option>)}</select></label>}
        {municipalityCode&&settlements.length>0&&<label className="min-w-0 sm:col-span-2">Buscar colonia por nombre<input type="search" aria-label="Buscar colonia por nombre" value={colonySearch} onChange={event=>setColonySearch(event.target.value)} className="block w-full min-w-0 rounded border border-slate-700 bg-slate-950 p-2"/></label>}
        {!catalogBusy&&catalogProgress&&<p className="text-xs text-slate-400">Catálogo completo: {catalogProgress.total.toLocaleString('es-MX')} asentamientos del municipio.</p>}
        {catalogBusy&&<p role="status">Cargando catálogo completo de colonias…</p>}
        {catalogError&&<div role="alert">{catalogError}<button type="button" onClick={()=>void loadSettlements(municipalityCode)}>REINTENTAR CATÁLOGO INEGI</button></div>}
        {municipalityError&&<div role="alert">{municipalityError}<button type="button" onClick={loadMunicipalities}>REINTENTAR MUNICIPIOS</button></div>}
      </div>:<>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded border border-slate-700 p-3">
          <p className="min-w-0 break-words"><strong>{snapshot.address.municipality}</strong> · Colonia <strong>{snapshot.address.neighborhood}</strong></p>
          <button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>{setSettlementId('');change('neighborhood','');}}>Cambiar municipio o colonia</button>
        </div>
        <label className="block">Buscar calle por nombre<input type="search" aria-label="Buscar calle por nombre" value={streetSearch} disabled={streetBusy||busy} onChange={event=>setStreetSearch(event.target.value)} className="block w-full rounded border border-slate-700 bg-slate-950 p-2"/></label>
        <label className="block min-w-0">Calle<select aria-label="Calle INEGI" className="block w-full min-w-0 max-w-full rounded border border-slate-700 bg-slate-950 p-2" value={streetId} disabled={streetBusy||busy||!streets.length} onChange={event=>{const item=streets.find(item=>item.placeId===event.target.value);setStreetId(item?.placeId||'');change('street',item?.name||'');}}>
          <option value="">{streetBusy?'Cargando calles INEGI…':'Seleccione calle'}</option>{streets.filter(item=>item.placeId===streetId||(item.description||item.name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(streetSearch.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim())).map(item=><option key={item.placeId} value={item.placeId}>{item.description||item.name}</option>)}
        </select></label>
        {streetBusy&&<p role="status">Cargando calles INEGI de la colonia seleccionada…</p>}
        {streetNotice&&<div role="alert" className="space-y-2 text-sm text-amber-300"><p>{streetNotice}</p><button aria-busy={!!(busy)} type="button" disabled={streetBusy||busy} onClick={()=>void lookupStreets()}>REINTENTAR CALLES INEGI</button></div>}
        {streetId&&<label className="block">Número de casa<input aria-label="Número de casa" value={snapshot.address.exteriorNumber} maxLength={80} disabled={busy} onChange={event=>change('exteriorNumber',event.target.value)} className="block w-full rounded border border-slate-700 bg-slate-950 p-2"/></label>}
        {streetId&&snapshot.address.exteriorNumber.trim()&&<button aria-busy={busy} type="button" disabled={busy||streetBusy||!mapsReady} onClick={()=>void convert(true)} className="rounded border border-sky-700 px-4 py-2">{busy?'Cargando mapa…':'VISUALIZAR EN MAPA'}</button>}
        {!mapsReady&&streetId&&<p role="status">El mapa se habilitará cuando termine de cargar.</p>}
      </>}
      {capturePending&&<div className="flex flex-wrap items-center gap-3"><p className="text-xs text-amber-300">Valide las coordenadas en el mapa antes de guardar este domicilio.</p><button aria-busy={!!(busy)} type="button" disabled={busy} onClick={clearCapture}>Descartar captura de domicilio</button></div>}
    </div>}
    {!captureOnly&&<>
      <div className="grid grid-cols-2 gap-3">{([['municipality','Municipio'],['neighborhood','Colonia'],['street','Calle'],['exteriorNumber','Número de casa']] as const).map(([key,label])=><label key={key}>{label}<input aria-label={label} value={snapshot.address[key]} onChange={event=>change(key,event.target.value)}/></label>)}</div>
      <button aria-busy={!!(busy)} type="button" disabled={busy} onClick={()=>void convert()}>CONVERTIR A COORDENADAS</button>
      {candidates.length>0&&<label>Propuesta<select aria-label="Candidato" value={selection} onChange={event=>{setSelection(event.target.value);setMapPin(null);setPinDragging(false);}}><option value="">Seleccione una propuesta</option>{candidates.map((item,index)=><option key={`${item.placeId}:${index}`} value={String(index)}>Propuesta {index+1} — {item.precision}</option>)}</select></label>}
      <button aria-busy={!!(busy)} type="button" disabled={!synthetic||!validCandidate(candidate)||busy} onClick={()=>{setMapPin(null);setPinError(null);setPinDragging(false);setError('');setOpen(true);}}>VISUALIZAR</button>
    </>}
    {snapshot.confirmed?.addressSource==='REVERSE_GEOCODE'&&<p role="status" aria-label="Domicilio del pin confirmado">Domicilio del punto seleccionado: {snapshot.confirmed.formattedAddress}{!snapshot.address.exteriorNumber?' · El proveedor no confirmó un número de casa; no se reutilizó el anterior.':''}</p>}
    {snapshot.confirmed&&<output aria-label="Ubicación confirmada">Latitud: {snapshot.confirmed.latitude} · Longitud: {snapshot.confirmed.longitude} · {snapshot.confirmed.positionSource==='OPERATOR_MAP_PIN'?'Punto elegido en el mapa':snapshot.confirmed.precision} · {captureOnly?'CONFIRMACIÓN VISUAL PROVISIONAL — NO GUARDADA':'CONFIRMADA SÓLO EN PRUEBA'}</output>}
    {!snapshot.confirmed&&snapshot.history.length>0&&<p>Ubicación anterior invalidada; conservada en historial sintético, sin posición vigente.</p>}
    {error&&<p role="alert">{error}</p>}
    {open&&validCandidate(candidate)&&<div role="dialog" aria-modal="true" aria-label={captureOnly?'Visualizar domicilio del integrante':'Confirmar ubicación ficticia'} className="fixed inset-4 z-[1100] bg-slate-950 border border-slate-500 p-6 overflow-auto">
      <h4>{captureOnly?'PREVISUALIZACIÓN DE DOMICILIO — NO GUARDADO':'MAPA DE PRUEBA — PUNTO FICTICIO'}</h4><p>{candidate.formattedAddress} · {candidate.precision} · {candidate.matchType}. {captureOnly?'Referencia de vialidad INEGI; el número de casa es el capturado por el operador.':'No representa un domicilio real.'}</p>
      {captureOnly&&<p>Arrastre el pin o pulse sobre el mapa para ajustar el punto. Al validar se buscará el domicilio de esa ubicación y se copiará junto con las coordenadas del pin.</p>}
      {captureOnly&&<p className="text-sm text-sky-200">El mapa abre con detalle de calles e inmuebles. Use + para acercarse y consultar la numeración que Google tenga disponible en esta zona. El número capturado aparece en el pin como referencia.</p>}
      <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2"><div className="min-w-0">{captureOnly&&mapsReady?<GoogleMap mapContainerStyle={{width:'100%',height:'420px'}} center={mapCenter.current!.point} zoom={19} options={{mapTypeId:'roadmap',streetViewControl:false,zoomControl:true,tilt:0,styles:[{featureType:'road',elementType:'labels',stylers:[{visibility:'on'}]},{featureType:'administrative.land_parcel',elementType:'labels',stylers:[{visibility:'on'}]},{featureType:'landscape.man_made',elementType:'geometry',stylers:[{visibility:'on'}]}]}} onClick={movePin}>
        <DossierPinAddressPopup point={markerPosition.current!} mapsReady={mapsReady} dragging={pinDragging}/>
        <Marker position={markerPosition.current!} draggable={!busy} onDragStart={()=>setPinDragging(true)} onDragEnd={movePin} title="Arrastre para ubicar el domicilio" />
      </GoogleMap>:<svg role="img" aria-label="Pin ficticio de la propuesta" viewBox="0 0 360 160" width="360" height="160">
        <rect width="360" height="160" fill="#dbeafe"/><path d="M0 80H360 M180 0V160" stroke="#94a3b8"/>
        <circle cx={(candidate.longitude+180)} cy={(90-candidate.latitude)*160/180} r="7" fill="#b91c1c"/>
      </svg>}</div>{captureOnly&&<DossierStreetViewPanel point={markerPosition.current!} mapsReady={mapsReady} dragging={pinDragging}/>}</div>
      {captureOnly&&pinAddress?.key===pointKey&&<p className="text-xs text-sky-200">Referencia INEGI: {pinAddress.text}</p>}
      <p aria-label="Coordenadas del pin">{captureOnly?'Ubicación revisada por el operador; no acredita residencia.':'Esquema cartográfico sintético, sin mapa base:'} latitud {displayedPoint!.latitude}, longitud {displayedPoint!.longitude}.{adjustedPin?' Punto ajustado manualmente; precisión no certificada.':''}</p>
      {captureOnly&&!confirmable&&<p role="alert">{pinDragging?'Termine de mover el pin para validar.':'Seleccione un punto válido en el mapa de Aguascalientes para validar.'}</p>}
      {activePinError&&<p role="alert">{activePinError}</p>}
      {busy&&<p role="status">Recuperando domicilio del pin…</p>}{error&&<p role="alert">{error}</p>}
      {captureOnly&&onManualCapture&&displayedPoint&&<button aria-busy={!!(busy)} type="button" disabled={busy||!confirmable} className="rounded border border-sky-700 px-4 py-2" onClick={()=>{++sequence.current;onManualCapture({...snapshot.address},{lat:displayedPoint.latitude,lng:displayedPoint.longitude});setOpen(false);}}>Capturar este punto manualmente</button>}
      <button aria-busy={!!(busy)} type="button" disabled={busy||captureOnly&&!confirmable} onClick={accept}>{captureOnly?'VALIDAR COORDENADAS':'ACEPTAR UBICACIÓN'}</button>
      <button type="button" onClick={()=>{++sequence.current;setBusy(false);setMapPin(null);setPinDragging(false);setOpen(false);}}>CANCELAR</button>
    </div>}
  </section>;
}
