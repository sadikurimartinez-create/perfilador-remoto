"use client";
import React,{useEffect} from "react";
import {Circle,Marker,Polygon,Polyline} from "@react-google-maps/api";
import type {IncidenceCrossFilters,IncidenceCrossResult} from "../incidenceCross";
import {PandillasTerritorialSweepPanel} from "./PandillasTerritorialSweepPanel";
import {SharedStatisticalContextPanel} from '@/components/SharedStatisticalContextPanel';
export interface IncidenceMapOptions {density:boolean;points:boolean;zones:boolean;domiciles:boolean}
export function PandillasIncidenceCrossPanel({gangIds,scope,gangOptions,mapsReady,value,onChange,result,onResult,options,onOptions}:{gangIds:string[];scope:string;gangOptions?:{id:string;name:string;colonies?:string[]}[];mapsReady?:boolean;value:IncidenceCrossFilters;onChange:(v:IncidenceCrossFilters)=>void;result:IncidenceCrossResult|null;onResult:(v:IncidenceCrossResult|null)=>void;options:IncidenceMapOptions;onOptions:(v:IncidenceMapOptions)=>void}){
 useEffect(()=>{onResult(null);},[scope]);
 return <><PandillasTerritorialSweepPanel gangIds={gangIds} scope={scope} gangOptions={gangOptions} mapsReady={mapsReady}/><SharedStatisticalContextPanel consumer="PANDILLAS"/></>;
}
export function PandillasIncidenceCrossLayer({result,options}:{result:IncidenceCrossResult|null;options:IncidenceMapOptions}){
 if(!result?.statistics)return null;const max=Math.max(1,...result.statistics.grid.map(c=>c.records));
 return <>{options.density&&result.statistics.grid.map(c=><Circle key={'density-'+c.id} center={{lat:c.lat,lng:c.lng}} radius={100} options={{fillColor:'#f97316',fillOpacity:0.12+0.55*Math.sqrt(c.records/max),strokeWeight:0,clickable:false}}/>)}
 {options.points&&result.statistics.points.map(p=><Marker key={'incident-'+p.id} position={{lat:p.lat,lng:p.lng}} title={`${p.offence} · ${p.date}${p.hour===null?'':` · ${p.hour}:00`}`} icon={{path:google.maps.SymbolPath.CIRCLE,scale:4,fillColor:'#facc15',fillOpacity:0.9,strokeColor:'#713f12',strokeWeight:1}}/>)}
 {result.targets.map(t=>{if(t.kind==='DOMICILE'&&!options.domiciles||t.kind!=='DOMICILE'&&!options.zones)return null;const color=t.kind==='DOMICILE'?'#22d3ee':t.kind==='INFERRED_ZONE'?'#94a3b8':'#c084fc',n=result.statistics!.byTarget.find(r=>r.key===t.key)?.records??0;
 if(t.geometry.type==='Polygon')return <Polygon key={t.key} paths={t.geometry.coordinates[0].map((p:number[])=>({lat:p[1],lng:p[0]}))} options={{strokeColor:color,strokeWeight:2,fillColor:color,fillOpacity:0.06,clickable:false}}/>;
 if(t.geometry.type==='LineString')return <Polyline key={t.key} path={t.geometry.coordinates.map((p:number[])=>({lat:p[1],lng:p[0]}))} options={{strokeColor:color,strokeWeight:4,strokeOpacity:0.7,clickable:false}}/>;
 const center={lat:t.geometry.coordinates[1],lng:t.geometry.coordinates[0]};return <React.Fragment key={t.key}><Circle center={center} radius={t.radiusMeters} options={{strokeColor:color,strokeWeight:1,fillColor:color,fillOpacity:0.04,clickable:false}}/><Marker position={center} title={`${t.gangName}: ${t.label} · ${n} registros próximos. No atribuye hechos.`} icon={{path:google.maps.SymbolPath.CIRCLE,scale:5,fillColor:color,fillOpacity:1,strokeWeight:1,strokeColor:'#0f172a'}}/></React.Fragment>;
 })}</>;
}
