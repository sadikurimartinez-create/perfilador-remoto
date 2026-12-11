"use client";
import {useEffect,useState} from 'react';
import type {GangMember,MemberDomicile} from '../pandillas.mapper';
import {memberDomiciles} from '../memberDomiciles';
import {DossierAddressEditor} from './DossierAddressEditor';
import {ManualMemberAddressEditor,type ManualAddressDraft} from './ManualMemberAddressEditor';
import {INEGI_MUNICIPALITY_OPTIONS} from '@/modules/pandillas/pandillasInfluenceSelection';
export function MemberAddressesEditor({member,onChange,onValidityChange,gangId,projectId,mapsReady,disabled=false}:{member:Partial<GangMember>;onChange:(patch:Partial<GangMember>)=>void;onValidityChange:(valid:boolean)=>void;gangId:string;projectId?:string;mapsReady:boolean;disabled?:boolean}) {
 const stored=memberDomiciles(member);const rows:MemberDomicile[]=stored.length?stored:[{id:'primary',domicilio:'',principal:true}];
 const [selected,setSelected]=useState(rows[0].id),[addressPending,setAddressPending]=useState(false);
 const current=rows.find(row=>row.id===selected)||rows[0];
 const [modeSelection,setModeSelection]=useState<{id:string;mode:'INEGI'|'MANUAL'}|null>(null);
 const [manualDraft,setManualDraft]=useState<{id:string;draft:ManualAddressDraft}|null>(null);
 const mode=modeSelection?.id===current.id?modeSelection.mode:current.captureMode??(current.domicilio.trim()?'INEGI':'MANUAL');
 const valid=!addressPending&&(!stored.length||stored.every(row=>!!row.domicilio.trim()&&(!row.georreferencia||Number.isFinite(row.georreferencia.lat)&&Number.isFinite(row.georreferencia.lng)&&Math.abs(row.georreferencia.lat)<=90&&Math.abs(row.georreferencia.lng)<=180&&row.georreferencia.lat!==0&&row.georreferencia.lng!==0)));
 useEffect(()=>{onValidityChange(valid);},[valid,onValidityChange]);
 const publish=(next:MemberDomicile[])=>{const primary=next.find(row=>row.principal);onChange({domicilios:next,domicilioConocido:primary?.domicilio||'',georreferencia:primary?.georreferencia});};
 const update=(patch:Partial<MemberDomicile>)=>publish(rows.map(row=>row.id===current.id?{...row,...patch}:row));
 return <fieldset disabled={disabled} className="min-w-0 space-y-3 rounded-xl border border-slate-700 p-4" aria-label="Domicilios del integrante">
  <legend className="text-sm font-bold text-sky-300">Domicilios del integrante</legend>
  <p className="text-xs text-slate-400">La ficha y los barridos consideran todos los domicilios. Los mapas analizan solo el principal. Se guardan con Guardar Cambios al final de la ficha.</p>
  {rows.map((row,index)=><div key={row.id} className="flex flex-wrap items-center gap-2 rounded border border-slate-800 p-2">
   <label className="text-xs"><input type="radio" name={`primary-${gangId}`} checked={row.principal} onChange={()=>publish(rows.map(item=>({...item,principal:item.id===row.id})))}/> Principal</label>
   <button type="button" aria-pressed={row.id===current.id} disabled={addressPending&&row.id!==current.id} onClick={()=>setSelected(row.id)} className="flex-1 text-left text-xs text-sky-200">{index+1}. {row.domicilio||'Domicilio por capturar'}</button>
   {rows.length>1&&<button type="button" disabled={addressPending&&row.id!==current.id} onClick={()=>{const next=rows.filter(item=>item.id!==row.id);if(row.principal)next[0]={...next[0],principal:true};publish(next);setSelected(next[0].id);setAddressPending(false);}} className="text-xs text-red-300">Quitar domicilio</button>}
  </div>)}
  <button type="button" disabled={!valid||!current.domicilio.trim()||rows.length>=100} onClick={()=>{const row={id:globalThis.crypto.randomUUID(),domicilio:'',principal:false};publish([...rows,row]);setSelected(row.id);}} className="rounded bg-sky-800 px-3 py-2 text-xs">Agregar otro domicilio</button>
  <p className="text-xs font-semibold text-sky-200">Editando domicilio {current.principal?'principal':'adicional'}</p>
  <fieldset aria-label="Forma de captura del domicilio" className="flex flex-wrap gap-4">
   <legend className="text-sm">Forma de captura</legend>
   {([['INEGI','Automático (INEGI)'],['MANUAL','Manual']] as const).map(([value,label])=><label key={value} className="text-sm"><input type="radio" name={`address-mode-${gangId}-${current.id}`} value={value} checked={mode===value} disabled={addressPending} onChange={()=>{setAddressPending(false);setModeSelection({id:current.id,mode:value});}}/> {label}</label>)}
  </fieldset>
  {mode==='MANUAL'?<ManualMemberAddressEditor key={`${gangId}:${current.id}:manual`} initial={current} initialDraft={manualDraft?.id===current.id?manualDraft.draft:undefined} onDiscard={()=>setManualDraft(null)} onConfirm={patch=>{update(patch);setManualDraft(null);}} onPendingChange={setAddressPending} mapsReady={mapsReady} disabled={disabled}/>:<DossierAddressEditor key={`${gangId}:${current.id}:inegi`} onManualCapture={(address,point)=>{setManualDraft({id:current.id,draft:{address:{municipality:address.municipality,neighborhood:'',street:'',exteriorNumber:''},point}});setModeSelection({id:current.id,mode:'MANUAL'});}} nominalMunicipalities={INEGI_MUNICIPALITY_OPTIONS} captureOnly mapsReady={mapsReady} gangId={gangId} projectId={projectId} scope="" onPendingChange={setAddressPending} initialCapture={current.capturedAddress&&current.inegiReference?{address:current.capturedAddress,reference:current.inegiReference,point:current.georreferencia}:undefined} onAddressConfirmed={(address,candidate)=>{
   const geo={lat:candidate.latitude,lng:candidate.longitude,confidence:0,status:candidate.positionSource==='OPERATOR_MAP_PIN'?'operator_map_pin':'operator_reviewed_geocode'};
   update({captureMode:'INEGI',domicilio:candidate.addressSource==='REVERSE_GEOCODE'?candidate.formattedAddress:`${address.street} ${address.exteriorNumber}, ${address.neighborhood}, ${address.municipality}`,georreferencia:geo,inegiReference:candidate.inegiReference,capturedAddress:{...address}});
  }}/>}
  {current.domicilio&&<div aria-label="Domicilio incorporado a la ficha" className="rounded border border-slate-700 p-3 text-sm">
    <p className="font-semibold text-sky-200">Domicilio {current.principal?'principal':'adicional'} registrado en la ficha</p>
    <p className="break-words">{current.domicilio}</p>
    {current.georreferencia&&<p>Latitud: {current.georreferencia.lat} · Longitud: {current.georreferencia.lng}</p>}
    <p className="mt-2 text-xs text-slate-400">Captura: {current.captureMode==='MANUAL'?'manual, sin validación INEGI':'automática (INEGI)'}. Puede editarlo con cualquiera de las dos opciones y guardar los cambios al final del módulo.</p>
  </div>}
  {!valid&&<p role="alert" className="text-xs text-amber-300">Complete el domicilio y valide sus coordenadas en el mapa antes de guardar. Puede descartar una captura sin validar.</p>}
 </fieldset>;
}
