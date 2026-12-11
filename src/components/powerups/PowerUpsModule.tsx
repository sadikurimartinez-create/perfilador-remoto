"use client";
import React,{useEffect,useRef,useState} from 'react';
import {useAuth} from '@/context/AuthContext';
import {useProject} from '@/context/ProjectContext';
import {CONTEXT_FILE_LIMIT,parseContextSuggestion} from '@/utils/fileContextAssistance';
export interface PowerUpsModuleProps {
 onApplyPowerUp:(text:string)=>void;isReadOnly?:boolean;insumoText?:string;insumoType?:string;insumoId?:string;insumoName?:string;
 locationCoords?:{lat:number;lng:number};isContextualized?:boolean;onApplyDetailedAnalysis?:(rows:any[])=>void;
 file?:File|null;fileUrl?:string;mimeType?:string;
}
export function PowerUpsModule({onApplyPowerUp,isReadOnly=false,insumoText='',insumoId='',insumoName='Archivo',file,fileUrl,mimeType}:PowerUpsModuleProps){
 const {user}=useAuth(),{project}=useProject(),[busy,setBusy]=useState(false),[result,setResult]=useState<ReturnType<typeof parseContextSuggestion>|null>(null),[message,setMessage]=useState('');
 const scope=String(project?.id)+':'+String(user?.id),currentScope=useRef(scope);currentScope.current=scope;
 const operation=useRef(0),controller=useRef<AbortController|null>(null);
 useEffect(()=>{operation.current++;controller.current?.abort();setBusy(false);setResult(null);setMessage('');return()=>controller.current?.abort();},[scope,insumoId,insumoText,file,fileUrl]);
 async function suggest(){if(busy||isReadOnly||!project?.id)return;const n=++operation.current,c=new AbortController();controller.current=c;setBusy(true);setMessage('');setResult(null);
 try{
  let blob:Blob;if(file)blob=file;else{if(!fileUrl)throw Error('Selecciona un archivo para recibir una sugerencia.');const r=await fetch(fileUrl,{signal:c.signal});if(!r.ok)throw Error('No se pudo abrir el archivo guardado.');blob=await r.blob();}
  if(blob.type.startsWith('image/')&&blob.size>1000000){const bitmap=await createImageBitmap(blob);try{const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('No se pudo preparar la imagen.')),'image/jpeg',.85));}finally{bitmap.close();}}
  if(blob.size>CONTEXT_FILE_LIMIT)throw Error('El archivo supera los 3 MB admitidos. Usa una copia o fragmento más pequeño.');
  const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('No se pudo leer el archivo.'));reader.readAsDataURL(blob);});
  const name=file?.name||insumoName,mime=(blob.type&&blob.type!=='application/octet-stream'?blob.type:mimeType)||({'pdf':'application/pdf','mp4':'video/mp4','webm':'video/webm','mp3':'audio/mpeg','m4a':'audio/mp4','wav':'audio/wav'} as Record<string,string>)[name.split('.').pop()?.toLowerCase()||'']||'application/octet-stream';
  const response=await fetch('/api/perfilador/context-assistance',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.any([c.signal,AbortSignal.timeout(165000)]),body:JSON.stringify({projectId:project.id,contextStage:file?'capture':'album',context:insumoText,name,mimeType:mime,data})});const value=await response.json();if(!response.ok)throw Error(value.error||'No se pudo obtener una sugerencia.');if(operation.current===n&&currentScope.current===scope){setResult(parseContextSuggestion(value));setMessage(value.basis?.totalRecords?'Se incluyeron '+value.basis.totalRecords+' registros de contexto guardado y el archivo seleccionado.':'Sugerencia lista para tu revisión.');}
 }catch(e){if(operation.current===n&&currentScope.current===scope&&!c.signal.aborted)setMessage(e instanceof Error?e.message:'No se pudo completar la sugerencia.');}finally{if(operation.current===n&&currentScope.current===scope)setBusy(false);}}
 if(!file&&!fileUrl)return null;
 return <section className="rounded-lg border border-slate-600 p-3 space-y-2 text-sm" aria-label="Ayuda para contextualizar archivo">
  <p>Asistente de IA · Revisa tu contexto y este archivo para sugerir un complemento breve.</p>
  <button type="button" disabled={busy||isReadOnly||insumoText.trim().length<5||(!file&&!fileUrl)} onClick={()=>void suggest()} className="rounded bg-indigo-700 px-3 py-2 text-white disabled:opacity-50">{busy?'Leyendo el archivo…':'Sugerir complemento al contexto'}</button>
  {insumoText.trim().length<5&&<p className="text-xs">Escribe primero qué aporta este archivo al expediente.</p>}
  {result&&<div className="space-y-2"><p className="whitespace-pre-wrap">{result.suggestion}</p>{result.limitations.map((s,i)=><p key={i} className="text-xs">{s}</p>)}<div className="flex gap-2"><button type="button" disabled={isReadOnly} onClick={()=>{onApplyPowerUp(result.suggestion);setResult(null);setMessage('Complemento agregado al contexto. Revísalo y ajusta lo que necesites.');}} className="rounded border border-sky-500 p-2">Agregar a mi contexto</button><button type="button" onClick={()=>setResult(null)}>Descartar</button></div></div>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
