"use client";
import {savedImageContext} from "@/utils/savedImageContext";
import {useEffect,useRef,useState} from 'react';
import {ppcReviewDisplayStatus} from '@/utils/institutionalEvidenceReview';
export function PerfiladorHumanFindingForm({projectId,item,readOnly,onRegistered}:{projectId:string;item:any;readOnly:boolean;onRegistered:(finding:any)=>void|Promise<void>}){
 const existingContext=savedImageContext(item);
 const [observation,setObservation]=useState(existingContext),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>setObservation(existingContext),[existingContext,item.id]);
 const active=useRef(true);useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 if(!item.reviewTarget||item.reviewTarget.source==='STREETVIEW_FINDING')return null;
 const approved=ppcReviewDisplayStatus(item)==='APPROVED';
 async function save(){
  if(readOnly||!approved||saving||observation.trim().length<10)return;
  setSaving(true);setMessage('');
  try{
   const response=await fetch('/api/perfilador/findings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,...item.reviewTarget,observation:observation.trim()}),signal:AbortSignal.timeout(55000)});
   const result=await response.json();if(!response.ok||!result.finding)throw Error(result.error||'No se pudo registrar la observación.');
   if(active.current){await onRegistered(result.finding);setMessage('Observación validada y vinculada a esta imagen para el informe.');}
  }catch(error){if(active.current)setMessage(error instanceof Error?error.message:'No se pudo registrar la observación.');}
  finally{if(active.current)setSaving(false);}
 }
 return <div className="rounded-lg border border-cyan-700 p-3 space-y-2">
  <h4 className="font-semibold">Observación para el informe</h4>
  <p className="text-sm">{approved?'Se usará el contexto ya guardado para vincular esta imagen al informe, sin pedir una segunda contextualización.':'Primero valida la imagen. Se conservará su contexto guardado.'}</p>
  {existingContext&&existingContext.length<10&&<p>El contexto guardado necesita al menos 10 caracteres para vincularlo al informe. Complétalo en el álbum; no hace falta escribirlo nuevamente aquí.</p>}
  {!existingContext&&<p>Esta imagen aún no tiene contexto guardado. Complétalo en el álbum de imágenes.</p>}
  <button type="button" disabled={readOnly||!approved||saving||observation.trim().length<10} onClick={()=>void save()} className="rounded bg-cyan-700 px-4 py-2 disabled:opacity-50">{saving?'Vinculando contexto…':'Usar contexto guardado para el informe'}</button>
  {message&&<p role="status" className="text-sm">{message}</p>}
 </div>;
}
