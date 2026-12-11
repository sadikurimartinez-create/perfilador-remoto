import {MapInfoWindow as InfoWindow} from '@/components/maps/MapInfoWindow';
import {groupMapImages,type PhotoMapGeography} from '@/utils/perfiladorMapImages';
import {intermediateNodeLabel} from '@/utils/linearSpatialPath';
import * as React from 'react';
import {useState} from 'react';
import {Marker} from '@react-google-maps/api';
import {geographicEvidenceTrace,geographicRoleLabels} from '@/utils/geographicEvidencePresentation';
interface PhotoEvidenceLayerProps {visible:boolean;photographs?:any[];geografiaRectora?:PhotoMapGeography}
export const PhotoEvidenceLayer:React.FC<PhotoEvidenceLayerProps>=({visible,photographs=[],geografiaRectora})=>{
 const [active,setActive]=useState<string|null>(null),[failed,setFailed]=useState<string[]>([]);
 if(!visible)return null;
 return <>{groupMapImages(photographs,geografiaRectora).map(group=>{const first=geographicEvidenceTrace(group.photos[0]),label=group.vertexOrder?'V'+group.vertexOrder:first.role==='VERTEX'?(!geografiaRectora&&first.order?'V'+first.order:'IMG'):group.photos.length>1?String(group.photos.length):first.label;return <React.Fragment key={group.key}>
  <Marker position={group.position} title={group.vertexOrder?`Vértice ${group.vertexOrder} · ${group.photos.length} fotografía(s)`:group.photos.length>1?`${group.photos.length} imágenes en esta ubicación`:label+' · '+first.resourceId}
   label={{text:label,color:'#ffffff',fontSize:'12px',fontWeight:'700'}}
   icon={{path:0,scale:16,fillColor:first.role==='NONE'?'#86198f':'#0369a1',fillOpacity:1,strokeColor:'#ffffff',strokeWeight:2}} onClick={()=>setActive(group.key)}/>
  {active===group.key&&<InfoWindow position={group.position} options={{maxWidth:340}} onCloseClick={()=>setActive(null)}><div className="w-72 max-w-[70vw] p-2 space-y-3 text-slate-900">
   {group.photos.length>1&&<p className="font-semibold">{group.photos.length} imágenes en esta ubicación</p>}
   {group.photos.map(photo=>{const trace=geographicEvidenceTrace(photo),node=trace.role==='INTERMEDIATE'?intermediateNodeLabel(photo.territorialRef?.nodeId||photo.id):trace.role==='START'?'NI':trace.role==='END'?'NF':null;
    const image=[photo.previewUrl,photo.url].find(url=>typeof url==='string'&&url&&!failed.includes(photo.id+':'+url));return <article key={photo.id} data-resource-id={trace.resourceId} className="space-y-2 border-b border-slate-300 pb-3">
     <h4 className="font-bold">{group.vertexOrder?'V'+group.vertexOrder:node||label} · {group.vertexOrder?'Vértice '+group.vertexOrder:geographicRoleLabels[trace.role][1]}</h4>
     {image?<a href={image} target="_blank" rel="noopener noreferrer"><img src={image} alt={geographicRoleLabels[trace.role][1]} className="h-44 w-full object-contain" onError={()=>setFailed(previous=>[...previous,photo.id+':'+image])}/></a>:<p>SIN VISTA PREVIA</p>}
     <p className="text-xs break-all">Recurso: {trace.resourceId} · Expediente: {trace.projectId||'No acreditado'}</p>
     {group.vertexOrder&&<p className="text-xs">Vértice del polígono: {group.position.lat}, {group.position.lng}</p>}
     <p className="text-xs">{group.vertexOrder?'Ubicación de captura: ':''}{photo.lat}, {photo.lng} · {photo.fuente||photo.sourceProvider||'Origen no acreditado'}</p>
     <p className="text-sm whitespace-pre-wrap">{photo.comentario||photo.context||'Sin contextualización'}</p>
    </article>;})}
  </div></InfoWindow>}
 </React.Fragment>;})}</>;
};
export default PhotoEvidenceLayer;
