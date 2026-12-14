'use client';
import React,{useEffect,useState} from 'react';
import {memberGalleryKey,memberGalleryKinds,type MemberGalleryKind} from '../memberGallery';
import {PandillasGangImageGallery} from './PandillasGangImageGallery';

export function MemberImageGallery({gangId,member,enabled,readOnly=false}:{gangId:string;member:{nombre?:string;alias?:string;curp?:string;memberRecordId?:string;galleryIdentityKey?:string};enabled:boolean;readOnly?:boolean}){
  const [resolved,setResolved]=useState<{scope:string;key:string}|null>(null);
  const scope=JSON.stringify([gangId,member.memberRecordId,member.galleryIdentityKey,member.nombre,member.alias,member.curp]);
  useEffect(()=>{let current=true;void memberGalleryKey(member).then(key=>{if(current)setResolved({scope,key});}).catch(()=>{if(current)setResolved(null);});return()=>{current=false;};},[scope]);
  if(!resolved||resolved.scope!==scope)return <p role="status">Preparando galería del integrante…</p>;
  return <section aria-label="Imágenes del integrante" className="space-y-3">
    <h3 className="font-bold text-sky-300">Fotografías y archivos varios del integrante</h3>
    {!readOnly&&<p className="text-sm text-slate-400">La ficha debe estar guardada antes de cargar archivos. Las fotografías se guardan con Subir imágenes; Archivos varios admite cualquier tipo de archivo y se guarda con Subir archivos, junto con su contexto.</p>}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{(Object.keys(memberGalleryKinds) as MemberGalleryKind[]).map(kind=>
      <PandillasGangImageGallery key={`${scope}:${kind}`} gangId={gangId} kind={kind} memberKey={resolved.key} enabled={enabled} readOnly={readOnly}/>)}</div>
  </section>;
}
