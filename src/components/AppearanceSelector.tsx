"use client";
import {useEffect,useState} from 'react';
export const APPEARANCE_STORAGE_KEY='perfilador-appearance';
type Appearance='light'|'dark';
export function AppearanceSelector(){
 const [appearance,setAppearance]=useState<Appearance>('dark');
 useEffect(()=>{
  const sync=()=>setAppearance(document.documentElement.dataset.appearance==='light'?'light':'dark');
  sync();const observer=new MutationObserver(sync);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-appearance']});
  const storage=(event:StorageEvent)=>{
   if(event.key!==APPEARANCE_STORAGE_KEY&&event.key!==null)return;
   const next=event.newValue==='light'?'light':'dark';
   document.documentElement.dataset.appearance=next;document.documentElement.classList.toggle('dark',next==='dark');sync();
  };
  window.addEventListener('storage',storage);return()=>{observer.disconnect();window.removeEventListener('storage',storage);};
 },[]);
 return <button className="eigo-appearance-switch" type="button" role="switch" aria-checked={appearance==='dark'} aria-label="Modo oscuro" title={appearance==='dark'?'Cambiar a modo claro':'Cambiar a modo oscuro'} onClick={()=>{
  const next=appearance==='dark'?'light':'dark';
  document.documentElement.dataset.appearance=next;document.documentElement.classList.toggle('dark',next==='dark');setAppearance(next);
  try{localStorage.setItem(APPEARANCE_STORAGE_KEY,next);}catch{/* Apariencia disponible sin almacenamiento. */}
 }}><span aria-hidden="true">{appearance==='dark'?'☾':'☀'}</span><span>{appearance==='dark'?'Modo oscuro':'Modo claro'}</span><span className="eigo-switch-track" aria-hidden="true"><span/></span></button>;
}
