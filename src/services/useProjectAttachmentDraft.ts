"use client";
import {useEffect,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {listQueuedEvidence,queueEvidence,removeQueuedEvidence,newEvidenceCaptureId,type QueuedEvidence} from './projectEvidenceQueue';
type Input={actorId:string|null;projectId:string|null;files:File[];context:string;setFiles:Dispatch<SetStateAction<File[]>>;setContext:Dispatch<SetStateAction<string>>;setError:(message:string)=>void;onRestore:()=>void};
export function useProjectAttachmentDraft(input:Input){
 const {actorId,projectId,files,context,setFiles,setContext,setError}=input,scope=(actorId||'')+':'+(projectId||'');
 const currentScope=useRef(scope);currentScope.current=scope;
 const rows=useRef(new Map<File,QueuedEvidence>()),loaded=useRef(false),[ready,setReady]=useState(false);
 useEffect(()=>{
  let cancelled=false;loaded.current=false;setReady(false);rows.current.clear();setFiles([]);setContext('');
  if(!actorId||!projectId)return;
  void listQueuedEvidence(actorId,projectId).then(items=>{
   if(cancelled)return;const relevant=items.filter(item=>item.kind==='DOCUMENT'&&item.metadata?.inputSurface==='PHOTO_ALBUM_ADDITIONAL');
   rows.current=new Map(relevant.map(item=>[item.file,item]));setFiles(relevant.map(item=>item.file));
   const contexts=[...new Set(relevant.map(item=>item.context||''))];setContext(contexts.length===1?contexts[0]:'');
   if(relevant.length)input.onRestore();loaded.current=true;setReady(true);
  }).catch(()=>{if(!cancelled)setError('No se pudo recuperar la carga de anexos de este dispositivo.');});
  return()=>{cancelled=true;};
 // The owner of a draft changes only when actor or project changes.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[actorId,projectId]);
 useEffect(()=>{
  if(!loaded.current||!actorId||!projectId)return;
  for(const file of files){
   let row=rows.current.get(file);
   if(!row){row={id:newEvidenceCaptureId(),actorId,projectId,file,kind:'DOCUMENT',live:false,createdAt:Date.now(),metadata:{inputSurface:'PHOTO_ALBUM_ADDITIONAL'}};rows.current.set(file,row);}
   row.context=context;
   void queueEvidence({...row}).catch(()=>setError('No se pudo conservar una copia local del anexo; mantén abierta esta pantalla.'));
  }
 },[actorId,projectId,files,context,setError]);
 const upload=async(file:File,text:string,uploadDocument:(file:File,context:string,options?:{captureId:string})=>Promise<void>)=>{
  if(!actorId||!projectId||!loaded.current||currentScope.current!==scope)throw Error('La carga no está preparada en este expediente.');
  let row=rows.current.get(file);
  if(!row){row={id:newEvidenceCaptureId(),actorId,projectId,file,kind:'DOCUMENT',live:false,createdAt:Date.now(),metadata:{inputSurface:'PHOTO_ALBUM_ADDITIONAL'}};rows.current.set(file,row);}
  row.context=text;await queueEvidence({...row});if(currentScope.current!==scope)throw Error('La carga se conserva en su expediente de origen.');
  await uploadDocument(file,text,{captureId:row.id});await removeQueuedEvidence(row.id);
  if(currentScope.current===scope)rows.current.delete(file);
 };
 const clear=async()=>{
  if(currentScope.current!==scope)return;
  const removing=[...rows.current.values()];for(const row of removing)await removeQueuedEvidence(row.id);
  if(currentScope.current!==scope)return;for(const row of removing)rows.current.delete(row.file);setFiles(previous=>previous.filter(file=>!removing.some(row=>row.file===file)));if(rows.current.size===0)setContext('');
 };
 return {ready,upload,clear,isCurrent:()=>currentScope.current===scope,appendFiles:(selected:File[])=>setFiles(previous=>[...previous,...selected])};
}
