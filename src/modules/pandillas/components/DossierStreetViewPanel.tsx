'use client';
import React,{useEffect,useRef,useState} from 'react';
import {dossierPointDistance,dossierPointHeading,type DossierMapPoint} from '../dossierPinReference';
type View={key:string;status:'LOADING'|'READY'|'ABSENT'|'UNAVAILABLE';distance?:number;imageDate?:string};
/** Visual aid only. Camera navigation never emits address or pin mutations. */
export function DossierStreetViewPanel({point,mapsReady,dragging=false}:{point:DossierMapPoint;mapsReady:boolean;dragging?:boolean}){
 const key=`${point.lat},${point.lng}`,container=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(true),[retry,setRetry]=useState(0),[view,setView]=useState<View>({key:'',status:'LOADING'});
 useEffect(()=>{
  if(!open||!mapsReady||dragging||!container.current)return;
  let current=true,panorama:google.maps.StreetViewPanorama|undefined,marker:google.maps.Marker|undefined;const listeners:google.maps.MapsEventListener[]=[];
  const host=container.current;setView({key,status:'LOADING'});
  const timer=setTimeout(()=>{
   try{
    if(typeof google==='undefined'||!google.maps.StreetViewService||!google.maps.StreetViewPanorama){setView({key,status:'UNAVAILABLE'});return;}
    const pending=new google.maps.StreetViewService().getPanorama({location:{lat:point.lat,lng:point.lng},radius:50,preference:google.maps.StreetViewPreference.NEAREST},(data,status)=>{
     if(!current)return;
     if(status!=='OK'||!data?.location?.latLng||!data.location.pano){setView({key,status:status==='ZERO_RESULTS'?'ABSENT':'UNAVAILABLE'});return;}
     const camera={lat:data.location.latLng.lat(),lng:data.location.latLng.lng()},distance=dossierPointDistance(camera,point);
     if(!Number.isFinite(distance)||distance>51){setView({key,status:'ABSENT'});return;}
     try{
      panorama=new google.maps.StreetViewPanorama(host,{pano:data.location.pano,pov:{heading:dossierPointHeading(camera,point),pitch:0},zoom:1,visible:true,addressControl:true,showRoadLabels:true,motionTracking:false,motionTrackingControl:false,enableCloseButton:false});
      marker=new google.maps.Marker({position:{lat:point.lat,lng:point.lng},map:panorama,title:'Pin del domicilio: referencia visual'});
      setView({key,status:'READY',distance,imageDate:data.imageDate});
      const initialPano=data.location.pano;
      listeners.push(panorama.addListener('position_changed',()=>{
       const position=panorama?.getPosition();if(!current||!position)return;
       setView(previous=>previous.key===key?{...previous,distance:dossierPointDistance({lat:position.lat(),lng:position.lng()},point),imageDate:panorama?.getPano()===initialPano?data.imageDate:undefined}:previous);
      }));
     }catch{panorama?.setVisible(false);marker?.setMap(null);setView({key,status:'UNAVAILABLE'});}
    });
    pending?.catch(()=>{}); // Coverage failures are handled by the callback above.
   }catch{if(current)setView({key,status:'UNAVAILABLE'});}
  },600);
  return()=>{current=false;clearTimeout(timer);listeners.forEach(listener=>listener.remove());marker?.setMap(null);panorama?.setVisible(false);host.replaceChildren();};
 },[key,mapsReady,dragging,open,retry]);
 const active=view.key===key&&!dragging?view:{key,status:'LOADING' as const};
 return <section aria-label="Street View del domicilio" className="min-w-0 space-y-2 rounded border border-slate-700 p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h5 className="font-semibold text-sky-300">Street View · ubicación del pin</h5><button type="button" onClick={()=>setOpen(value=>!value)} className="text-xs text-sky-300">{open?'Ocultar Street View':'Abrir Street View'}</button></div>
  {open&&<><div className="relative"><div ref={container} aria-label="Panorama del domicilio" style={{width:'100%',height:420,visibility:active.status==='READY'?'visible':'hidden'}}/>
   {active.status!=='READY'&&<p role="status" className="absolute inset-0 flex items-center text-sm text-slate-300">{dragging?'Termine de mover el pin para actualizar Street View.':!mapsReady?'Esperando el mapa…':active.status==='LOADING'?'Buscando Street View cerca del pin…':active.status==='ABSENT'?'No hay cobertura Street View a 50 metros de este pin. Puede continuar ubicando el domicilio en el mapa.':'Street View no está disponible en este momento. Puede continuar con la captura.'}</p>}</div>
   {active.status==='READY'&&<p className="text-xs text-slate-400">Cámara a aproximadamente {Math.round(active.distance??0)} m del pin.{active.imageDate?` Fecha de imagen: ${active.imageDate}.`:''}</p>}
   {(active.status==='ABSENT'||active.status==='UNAVAILABLE')&&<button type="button" onClick={()=>setRetry(value=>value+1)} className="text-xs text-sky-300">Reintentar Street View</button>}
   <p className="text-xs text-slate-400">Use el giro y el zoom para revisar fachadas y números visibles. Moverse en Street View no mueve el pin; ajústelo en el mapa. Las imágenes pueden ser antiguas y la numeración puede no ser visible.</p>
  </>}
 </section>;
}
