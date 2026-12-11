'use client';
import {useEffect,useState} from 'react';
export function MemberPhotoInput({savedUrl,pending,onSelect,disabled=false}:{savedUrl?:string;pending?:File;onSelect:(file:File|undefined)=>void;disabled?:boolean}){
 const [preview,setPreview]=useState<{file:File;url:string}|null>(null),[error,setError]=useState('');
 useEffect(()=>{setError('');if(!pending){setPreview(null);return;}const url=URL.createObjectURL(pending);setPreview({file:pending,url});return()=>URL.revokeObjectURL(url);},[pending]);
 const source=pending&&preview?.file===pending?preview.url:savedUrl;
 return <section aria-label="Fotografía del integrante" className="flex w-full flex-col items-center gap-2 border-b border-slate-800 pb-4">
  <span className="text-xs font-bold">Fotografía del integrante</span>
  <div className="flex h-40 w-32 items-center justify-center overflow-hidden rounded-xl border border-slate-600 bg-slate-900">{source?<img src={source} alt={pending?'Fotografía seleccionada para guardar':'Fotografía del integrante guardada'} className="h-full w-full object-contain"/>:<span role="img" aria-label="Sin fotografía" className="text-4xl">👤</span>}</div>
  <label className="rounded border border-sky-500 px-3 py-2 text-sm">{savedUrl?'Cambiar fotografía':'Agregar fotografía'}
   <input type="file" accept="image/jpeg,image/png" aria-label="Seleccionar fotografía del integrante" disabled={disabled} className="mt-2 block w-full text-xs" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(!file)return;if(file.size<1||file.size>4194304||!['image/jpeg','image/png'].includes(file.type)&&!(file.type===''&&/\.(jpe?g|png)$/i.test(file.name))){setError('Seleccione una fotografía JPG o PNG de hasta 4 MiB.');return;}setError('');onSelect(file);}}/>
  </label>
  <p role="status" className="w-full text-center text-xs">{pending?'Fotografía pendiente. Se cargará al pulsar Guardar cambios en la nube.':savedUrl?'Fotografía guardada en el dossier.':'Seleccione una fotografía JPG o PNG de hasta 4 MiB.'}</p>
  {pending&&<button type="button" disabled={disabled} onClick={()=>onSelect(undefined)} className="text-sm underline">Cancelar cambio de fotografía</button>}
  {error&&<p role="alert" className="text-sm text-amber-300">{error}</p>}
 </section>;
}
