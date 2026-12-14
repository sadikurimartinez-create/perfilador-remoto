'use client';
import React,{useEffect,useRef,useState} from 'react';
import type {GangMember} from '../pandillas.mapper';
import {normalizedMemberName,type MemberNameMatch,type ExistingMemberLink} from '../pandillasMemberNameMatch';
async function requestMatch(body:unknown,signal?:AbortSignal){const response=await fetch('/api/pandillas/member-matches',{method:'POST',credentials:'same-origin',cache:'no-store',signal:signal??AbortSignal.timeout(20000),headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Error(result.error??'MEMBER_MATCH_UNAVAILABLE');return result;}
function MatchPhoto({match}:{match:MemberNameMatch}){
 const [url,setUrl]=useState<string|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{const controller=new AbortController();void requestMatch({action:'PHOTO',source:match.source},controller.signal).then(result=>{if(!controller.signal.aborted)setUrl(result.url);}).catch(()=>{});return()=>controller.abort();},[match.key,match.source.memberFingerprint]);
 return url&&!failed?<img src={url} referrerPolicy="no-referrer" alt={`Fotografía de ${match.nombre}`} onError={()=>setFailed(true)} className="h-28 w-24 rounded border object-contain"/>:<span className="text-xs text-slate-400 w-24">Sin fotografía disponible</span>;
}
export function MemberNameMatchPicker({name,gangId,selected,disabled,onSelect,onClearSelection,onPendingChange}:{name:string;gangId:string;selected?:ExistingMemberLink;disabled:boolean;onSelect:(member:GangMember,source:ExistingMemberLink,match:MemberNameMatch)=>void;onClearSelection?:()=>void;onPendingChange:(pending:boolean)=>void}){
 const [state,setState]=useState<{query:string;matches:MemberNameMatch[];loading:boolean;error:string}>({query:'',matches:[],loading:false,error:''}),[distinct,setDistinct]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0);
 const sequence=useRef(0),query=normalizedMemberName(name);
 useEffect(()=>{
  const epoch=++sequence.current,controller=new AbortController();
  if(selected||query.length<3){setState({query,matches:[],loading:false,error:''});onPendingChange(false);return()=>controller.abort();}
  onPendingChange(distinct!==query);setState({query,matches:[],loading:true,error:''});
  const timer=setTimeout(()=>{void requestMatch({action:'SEARCH',name:name.slice(0,120),currentGangId:gangId},controller.signal).then(result=>{if(epoch!==sequence.current||controller.signal.aborted)return;setState({query,matches:result.matches,loading:false,error:''});onPendingChange(result.matches.length>0&&distinct!==query);}).catch(()=>{if(epoch!==sequence.current||controller.signal.aborted)return;setState({query,matches:[],loading:false,error:'No se pudo comprobar si el integrante ya está registrado.'});onPendingChange(distinct!==query);});},450);
  return()=>{controller.abort();clearTimeout(timer);};
 },[name,gangId,selected,query,retry,onPendingChange]);
 useEffect(()=>()=>{sequence.current++;onPendingChange(false);},[onPendingChange]);
 if(selected)return <div className="space-y-2"><p role="status" className="rounded border border-sky-700 p-3 text-sm">Ficha existente seleccionada. Capture el rol en esta pandilla; al guardar se vinculará la misma ficha y sus ediciones se compartirán.</p>{onClearSelection&&<button type="button" disabled={disabled} onClick={onClearSelection} className="text-sm underline">Cambiar selección y volver a buscar</button>}</div>;
 if(query.length<3)return <p className="text-xs text-slate-400">Al capturar al menos tres caracteres del nombre se buscarán posibles registros previos.</p>;
 const current=state.query===query;
 const choose=async(match:MemberNameMatch)=>{if(busy||disabled)return;const epoch=sequence.current;setDistinct('');onPendingChange(true);setBusy(true);try{const result=await requestMatch({action:'SOURCE',source:match.source});if(epoch!==sequence.current)return;onSelect(result.member,result.source,match);onPendingChange(false);}catch{if(epoch===sequence.current)setState(previous=>({...previous,error:'La ficha cambió o no está disponible. Repita la búsqueda antes de seleccionarla.'}));}finally{setBusy(false);}};
 return <section aria-label="Posibles homónimos" className="rounded border border-amber-700 p-3 space-y-3">
  <h4 className="font-bold text-sm">Posibles registros del integrante</h4>
  <p className="text-xs">La similitud del nombre no confirma identidad. Compare los datos y elija una ficha existente o indique que se trata de otra persona.</p>
  {(!current||state.loading)&&<p role="status">Buscando nombres similares…</p>}
  {current&&!state.loading&&!state.error&&!state.matches.length&&<p role="status">No se encontraron coincidencias aproximadas.</p>}
  {current&&state.matches.length===15&&<p className="text-xs">Se muestran las primeras 15 coincidencias. Complete el nombre y los apellidos para precisar la búsqueda.</p>}
  {current&&state.matches.map(match=><article key={match.key} className="flex gap-3 rounded border border-slate-700 p-3">
   <MatchPhoto match={match}/><div className="space-y-2 flex-1"><strong className="block">{match.nombre||match.alias}</strong>{match.alias&&<p className="text-xs">Alias: {match.alias}</p>}{match.memberships.map(row=><p key={row.gangId} className="text-xs">Pandilla: {row.gangName} · Rol: {row.rol}</p>)}{match.alreadyInCurrentGang?<p className="text-sm text-amber-300">Ya tiene registro en esta pandilla. Cancele esta alta y edite su ficha existente.</p>:<button type="button" disabled={disabled||busy} onClick={()=>void choose(match)} className="rounded bg-sky-700 px-3 py-2 text-sm disabled:opacity-40">Es este integrante; vincular su ficha</button>}</div>
  </article>)}
  {current&&state.error&&<p role="alert">{state.error} <button type="button" disabled={disabled||busy} onClick={()=>setRetry(value=>value+1)} className="underline">Reintentar búsqueda</button></p>}
  {current&&(state.matches.length>0||state.error)&&<button type="button" disabled={disabled||busy||distinct===query} onClick={()=>{setDistinct(query);onPendingChange(false);}} className="rounded border border-slate-500 px-3 py-2 text-sm disabled:opacity-40">{distinct===query?'Se registrará como un integrante distinto':'Se trata de un integrante distinto; continuar captura'}</button>}
 </section>;
}
