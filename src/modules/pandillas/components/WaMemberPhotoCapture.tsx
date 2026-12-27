'use client';
import React,{useEffect,useState} from 'react';
import {WA_MEMBER_PHOTO_KINDS,validateWaMemberPhotoFiles,type WaMemberPhotoFile,type WaMemberPhotoKind} from '../whatsappReviewPhotos';
function Preview({photo}:{photo:WaMemberPhotoFile}){
 const [url,setUrl]=useState('');useEffect(()=>{const value=URL.createObjectURL(photo.file);setUrl(value);return()=>URL.revokeObjectURL(value);},[photo.file]);
 return <figure className="rounded border p-2">{url&&<img src={url} alt={'Fotografía pendiente: '+photo.file.name} className="h-28 w-full object-contain"/>}<figcaption className="break-words text-xs">{WA_MEMBER_PHOTO_KINDS[photo.kind]} · {photo.file.name}</figcaption></figure>;
}
export function WaMemberPhotoCapture({photos,onChange,disabled=false}:{photos:WaMemberPhotoFile[];onChange:(photos:WaMemberPhotoFile[])=>void;disabled?:boolean}){
 const [error,setError]=useState('');
 return <section aria-label="Fotografías del integrante desde el hallazgo" className="space-y-3 rounded-lg border p-3"><h3 className="font-bold">Fotografías del integrante</h3><p className="text-xs">Selecciona fotografías para la ficha confirmada. Se cargarán después de guardar la incorporación, en la galería compartida de sus pandillas. La última fotografía de frente será la principal; las anteriores se conservan. Confirma personalmente la identidad.</p>
 <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(WA_MEMBER_PHOTO_KINDS) as WaMemberPhotoKind[]).map(kind=><label key={kind} className="text-sm">{WA_MEMBER_PHOTO_KINDS[kind]}<input type="file" multiple accept="image/jpeg,image/png" disabled={disabled} aria-label={'Agregar fotografías: '+WA_MEMBER_PHOTO_KINDS[kind]} className="mt-1 block w-full text-xs" onChange={event=>{const additions=Array.from(event.target.files??[]).map(file=>({id:crypto.randomUUID(),kind,file}));try{const next=[...photos,...additions];validateWaMemberPhotoFiles(next);onChange(next);setError('');}catch(e){setError((e as Error).message);}event.target.value='';}}/></label>)}</div>
 {error&&<p role="alert" className="border border-red-500 p-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
 <div className="grid gap-2 sm:grid-cols-3">{photos.map(photo=><div key={photo.id}><Preview photo={photo}/><button type="button" disabled={disabled} className="text-xs underline" onClick={()=>onChange(photos.filter(p=>p.id!==photo.id))}>Quitar {photo.file.name}</button></div>)}</div>
 </section>;
}
