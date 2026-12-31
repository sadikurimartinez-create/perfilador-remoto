'use client';
import React,{useEffect,useRef,useState} from 'react';
import {WA_MEMBER_PHOTO_KINDS,type WaMemberPhotoFile,type WaMemberPhotoKind} from '../whatsappReviewPhotos';
import type {WaPhotoContext,WaPhotoCandidate} from '../whatsappReviewPhotoContext';
import {waTime} from '../whatsappReview';

function PhotoLabelDialog({image,kind,disabled,onCancel,onSave}:{image:WaPhotoCandidate;kind?:WaMemberPhotoKind;disabled:boolean;onCancel:()=>void;onSave:(kind:WaMemberPhotoKind)=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null),[label,setLabel]=useState<WaMemberPhotoKind|''>(kind??''),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current?.showModal();},[]);
 return <dialog ref={dialog} aria-labelledby="wa-photo-label-title" onCancel={event=>{event.preventDefault();if(!disabled)onCancel();}} className="max-w-lg rounded-xl border border-slate-400 bg-white p-5 text-slate-900 backdrop:bg-black/50 dark:bg-slate-900 dark:text-slate-100">
  <h3 id="wa-photo-label-title" className="font-bold">Etiqueta de la imagen</h3>
  <p className="mt-2 text-sm">{image.groupName} · {waTime(image.sourceSentAt)}</p><p className="mt-2 whitespace-pre-wrap text-sm">{image.messageText||'Mensaje de imagen sin texto.'}{image.messageTextTruncated?' · Texto abreviado; el mensaje original se conserva.':''}</p>
  <label className="mt-3 block text-sm">Etiqueta del dossier<select autoFocus value={label} disabled={disabled} aria-invalid={!!error&&!label} className="mt-1 w-full rounded border bg-transparent p-2" onChange={event=>{setLabel(event.target.value as WaMemberPhotoKind);setError('');}}><option value="">Selecciona una etiqueta</option>{Object.entries(WA_MEMBER_PHOTO_KINDS).map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>
  <label className="mt-3 block text-sm"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={event=>setConfirmed(event.target.checked)}/> Confirmo que esta imagen corresponde al integrante o a sus objetos y contexto; la cercanía del mensaje por sí sola no lo demuestra.</label>
  {error&&<p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
  <div className="mt-4 flex gap-2"><button type="button" disabled={disabled} className="rounded border px-3 py-2" onClick={onCancel}>Cancelar etiqueta</button><button type="button" disabled={disabled||!label||!confirmed} className="rounded border px-3 py-2" onClick={async()=>{if(!label||!confirmed)return;try{await onSave(label);}catch(e){setError(e instanceof Error?e.message:'No se pudo seleccionar esta imagen.');}}}>Confirmar imagen y etiqueta</button></div>
 </dialog>;
}
export function WaMemberPhotoSelection({context,findingId,photos,disabled,onSelect,onRemove,onRefresh}:{context:WaPhotoContext|null;findingId:string;photos:WaMemberPhotoFile[];disabled:boolean;onSelect:(image:WaPhotoCandidate,kind:WaMemberPhotoKind)=>Promise<void>;onRemove:(id:string)=>void;onRefresh:()=>void}){
 const [selected,setSelected]=useState<WaPhotoCandidate|null>(null);
 useEffect(()=>{setSelected(null);},[findingId]);
 return <section aria-label="Imágenes de WhatsApp para el integrante" className="space-y-3 rounded-lg border p-3"><h3 className="font-bold">Imágenes relacionadas con el posible integrante</h3>
  <p className="text-xs">Revisa el mismo mensaje y hasta seis mensajes consecutivos de imagen a cada lado, dentro de cinco minutos y del mismo grupo. La relación es candidata; elige todas las imágenes pertinentes y confirma su etiqueta. Se conservan las fotos anteriores del dossier.</p>
  <button type="button" className="rounded border px-3 py-2 text-sm" disabled={disabled} onClick={onRefresh}>Actualizar imágenes relacionadas</button>
  {!context?<p role="status">Consulta las imágenes relacionadas para seleccionarlas.</p>:<>{context.notice&&<p role="status" className="text-xs">{context.notice}</p>}{!context.candidates.length&&<p className="text-sm">No hay imágenes disponibles en el contexto consultado.</p>}
  <div className="grid gap-3 sm:grid-cols-2">{context.candidates.map(image=>{const photo=photos.find(p=>p.assetId===image.assetId);return <figure key={image.assetId} className="rounded border p-2"><img loading="lazy" alt="Imagen candidata; confirmar su relación con el integrante" className="max-h-56 w-full object-contain" src={'/api/pandillas/whatsapp-review/media?'+new URLSearchParams({findingId,assetId:image.assetId,contextId:context.contextId})}/><figcaption className="mt-1 text-xs">{image.relation==='SAME'?'Mismo mensaje':image.relation==='BEFORE'?'Mensaje anterior':image.relation==='SIMULTANEOUS'?'Misma hora de origen; orden por confirmar':'Mensaje posterior'} · {image.groupName}<br/>Origen: {waTime(image.sourceSentAt)} · Recibida: {waTime(image.receivedAt)}<p className="mt-1 whitespace-pre-wrap">{image.messageText||'Sin texto.'}{image.messageTextTruncated?' · Texto abreviado; el mensaje original se conserva.':''}</p></figcaption>
   <button type="button" disabled={disabled} aria-pressed={!!photo} className="mt-2 rounded border px-3 py-2 text-sm" onClick={()=>setSelected(image)}>{photo?'Cambiar etiqueta: '+WA_MEMBER_PHOTO_KINDS[photo.kind]:'Seleccionar imagen y etiqueta'}</button>{photo&&<button type="button" disabled={disabled} className="ml-2 text-sm underline" onClick={()=>onRemove(photo.id)}>Quitar selección</button>}
  </figure>;})}</div></>}
  {photos.length>0&&<p className="text-xs">{photos.length} imagen(es) seleccionada(s). La última de frente será la principal; las anteriores se conservan.</p>}
  {photos.filter(photo=>!context?.candidates.some(image=>image.assetId===photo.assetId&&image.sourceMessageId===photo.sourceMessageId)).map(photo=><p key={photo.id} className="text-sm text-red-600">La imagen seleccionada {photo.file.name} ya no está en este contexto. <button type="button" disabled={disabled} className="underline" onClick={()=>onRemove(photo.id)}>Quitar selección no disponible</button></p>)}
  {selected&&<PhotoLabelDialog key={selected.assetId} image={selected} kind={photos.find(p=>p.assetId===selected.assetId)?.kind} disabled={disabled} onCancel={()=>setSelected(null)} onSave={async kind=>{await onSelect(selected,kind);setSelected(null);}}/>}
 </section>;
}
