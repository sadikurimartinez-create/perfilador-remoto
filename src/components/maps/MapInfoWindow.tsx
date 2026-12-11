"use client";
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useGoogleMap,type InfoWindowProps} from '@react-google-maps/api';
const activeWindows=new WeakMap<google.maps.Map,()=>void>();
/** One native window per map; React cleanup closes the native object, including Strict Mode remounts. */
export function MapInfoWindow({position,options,anchor,children,onCloseClick,onLoad,onUnmount}:InfoWindowProps){
 const map=useGoogleMap(),native=useRef<google.maps.InfoWindow|null>(null),callbacks=useRef({onCloseClick,onLoad,onUnmount});callbacks.current={onCloseClick,onLoad,onUnmount};
 const [content]=useState(()=>typeof document==='undefined'?null:document.createElement('div'));
 const close=useRef(()=>{});
 useEffect(()=>{if(!map||!content)return;activeWindows.get(map)?.();
  const popup=new google.maps.InfoWindow({...options,position,content});native.current=popup;
  const dismiss=()=>{popup.close();callbacks.current.onCloseClick?.();};close.current=dismiss;activeWindows.set(map,dismiss);
  const listener=popup.addListener('closeclick',()=>callbacks.current.onCloseClick?.());
  popup.open({map,...(anchor?{anchor}:{}),shouldFocus:false});callbacks.current.onLoad?.(popup);
  return()=>{listener.remove();popup.close();callbacks.current.onUnmount?.(popup);if(native.current===popup)native.current=null;if(activeWindows.get(map)===dismiss)activeWindows.delete(map);};
 },[map,content]);
 useEffect(()=>{native.current?.setOptions(options||{});if(position)native.current?.setPosition(position);},[position,options]);
 if(!content)return null;
 return createPortal(<div onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close.current();}}} className="max-w-[75vw] text-slate-900">
  <div className="sticky top-0 z-10 flex justify-end bg-white p-1"><button type="button" aria-label="Cerrar ventana del mapa" onClick={e=>{e.stopPropagation();close.current();}} className="min-h-10 rounded border border-slate-400 bg-white px-3 text-sm text-slate-900">Cerrar ×</button></div>{children}
 </div>,content);
}
