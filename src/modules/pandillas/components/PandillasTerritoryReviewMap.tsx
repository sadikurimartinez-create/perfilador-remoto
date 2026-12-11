'use client';
import {useState} from 'react';
import type {TerritoryReviewView} from '../pandillasReportTerritoryReviewClient';
import {territoryReviewDrawing} from '../pandillasTerritoryReviewDrawing';
/** Candidate inspection only; deliberately separate from admitted operational GIS. */
export function PandillasTerritoryReviewMap({view,palette}:{view:TerritoryReviewView;palette:Readonly<Record<string,string>>}){
 const [hidden,setHidden]=useState<string[]>([]),[showRadius,setShowRadius]=useState(true),[showCenters,setShowCenters]=useState(true),[zoom,setZoom]=useState(1);
 const [offset,setOffset]=useState({x:0,y:0});
 const fit=()=>{setZoom(1);setOffset({x:0,y:0});};
 const move=(x:number,y:number)=>setOffset(p=>({x:Math.max(-1600,Math.min(1600,p.x+x)),y:Math.max(-960,Math.min(960,p.y+y))}));
 const available=view.gangs.filter(g=>g.items?.some(r=>r.status==='CANDIDATE_RESOLVED'&&r.value));
 const regions=available.filter(g=>!hidden.includes(g.gangId)).flatMap(g=>(g.items??[]).flatMap((r,i)=>r.status==='CANDIDATE_RESOLVED'&&r.value?[{id:g.gangId+':'+i,gangId:g.gangId,gangName:g.gangName,value:r.value}]:[]));
 const drawing=regions.length?territoryReviewDrawing(regions.map(r=>({id:r.id,geometry:r.value.geometry,envelope:r.value.envelope}))):[];
 const color=(id:string)=>/^#[a-f0-9]{6}$/i.test(palette[id]??'')?palette[id]:'#38bdf8';
 if(!available.length)return <p>No hay polígonos disponibles para esta revisión.</p>;
 return <div className="space-y-2" aria-label="Visor de colonias candidatas">
  <fieldset className="flex flex-wrap gap-3"><legend>Colonias visibles por pandilla</legend>{available.map(g=><label key={g.gangId} className="flex gap-2 items-center">
   <input type="checkbox" aria-label={`Mostrar colonias de ${g.gangName}`} checked={!hidden.includes(g.gangId)} onChange={e=>{setHidden(prior=>e.target.checked?prior.filter(id=>id!==g.gangId):[...prior,g.gangId]);fit();}}/>
   <span aria-hidden="true" style={{backgroundColor:color(g.gangId)}} className="inline-block w-3 h-3"/>{g.gangName}
  </label>)}</fieldset>
  <fieldset className="flex flex-wrap gap-3"><legend>Referencias del visor</legend>
   <label><input type="checkbox" checked={showRadius} onChange={e=>setShowRadius(e.target.checked)}/> Mostrar radios de referencia</label>
   <label><input type="checkbox" checked={showCenters} onChange={e=>setShowCenters(e.target.checked)}/> Mostrar centros y centroides</label>
  </fieldset>
  <div className="flex flex-wrap gap-2 items-center" aria-label="Escala del esquema">
   <button type="button" aria-label="Acercar colonias" disabled={!regions.length||zoom>=6} onClick={()=>setZoom(z=>Math.min(6,z+0.5))}>Acercar</button>
   <button type="button" aria-label="Alejar colonias" disabled={!regions.length||zoom<=1} onClick={()=>setZoom(z=>Math.max(1,z-0.5))}>Alejar</button>
   <button type="button" disabled={!regions.length||zoom===1&&offset.x===0&&offset.y===0} onClick={fit}>Ajustar colonias visibles</button>
   <button type="button" aria-label="Desplazar esquema a la izquierda" disabled={!regions.length||offset.x<=-1600} onClick={()=>move(-80,0)}>←</button>
   <button type="button" aria-label="Desplazar esquema a la derecha" disabled={!regions.length||offset.x>=1600} onClick={()=>move(80,0)}>→</button>
   <button type="button" aria-label="Desplazar esquema hacia arriba" disabled={!regions.length||offset.y<=-960} onClick={()=>move(0,-80)}>↑</button>
   <button type="button" aria-label="Desplazar esquema hacia abajo" disabled={!regions.length||offset.y>=960} onClick={()=>move(0,80)}>↓</button>
   <span aria-live="polite">Ampliación {zoom.toFixed(1)}× · {regions.length} referencias visibles</span>
  </div>
  {regions.length?<svg aria-label="Esquema de polígonos candidatos" role="img" viewBox="0 0 800 480" className="w-full rounded bg-slate-950 border border-slate-700 overflow-hidden">
   <title>Colonias para revisión; no es un mapa operativo</title>
   <g transform={`translate(${400+offset.x} ${240+offset.y}) scale(${zoom}) translate(-400 -240)`}>
    {drawing.map((d,i)=><g key={d.id}>
     {d.paths.map((p,j)=><path key={j} d={p} fill={color(regions[i].gangId)} fillOpacity={0.3} fillRule="evenodd" stroke={color(regions[i].gangId)} strokeWidth={1.5} vectorEffect="non-scaling-stroke"><title>{regions[i].gangName} · {regions[i].value.name} · candidato pendiente</title></path>)}
     {showRadius&&<ellipse cx={d.center.x} cy={d.center.y} rx={d.circle.rx} ry={d.circle.ry} fill="none" stroke={color(regions[i].gangId)} strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>}
     {showCenters&&<><circle cx={d.center.x} cy={d.center.y} r={3} fill={color(regions[i].gangId)}/><path d={`M${d.centroid.x-4} ${d.centroid.y}h8 M${d.centroid.x} ${d.centroid.y-4}v8`} stroke="white" vectorEffect="non-scaling-stroke"/></>}
    </g>)}
   </g>
  </svg>:<p role="status">Todas las colonias están ocultas en el visor. Las referencias guardadas se conservan.</p>}
  <p className="text-xs">Controles solo de visualización. Ocultar una pandilla no cambia la selección del informe ni resuelve sus pendientes. El zoom no modifica coordenadas o radios. Esquema sin mapa base; no mide presencia o influencia.</p>
 </div>;
}
