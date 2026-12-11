import React from 'react';

export function ReplacedPhotoHistory({photos}: {photos: readonly {id:string; previewUrl?:string; url?:string; tipo?:string; replacedByInitialPhotoId?:string}[]}) {
  if (!photos.length) return null;
  return <details className="mb-6 rounded border border-slate-600 bg-slate-900 p-4" data-photo-history>
    <summary className="cursor-pointer text-sm text-sky-200">Historial: {photos.length} fotografías sustituidas</summary>
    <p className="my-3 text-sm text-slate-300">Estas imágenes se conservan como antecedentes. Las fotografías vigentes aparecen abajo; el historial no se selecciona para generar informes.</p>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{photos.map(photo=><figure key={photo.id} className="rounded border border-slate-700 p-3" data-history-photo={photo.id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.previewUrl||photo.url||'/no-image.png'} alt={`Antecedente sustituido: ${photo.tipo||'fotografía'}`} loading="lazy" className="w-full h-72 object-contain bg-black"/>
      <figcaption className="mt-2 break-all text-xs text-slate-300">{photo.tipo||'Fotografía'} · Sustituida · {photo.id}<br/>Captura que la sustituyó: {photo.replacedByInitialPhotoId}</figcaption>
    </figure>)}</div>
  </details>;
}
