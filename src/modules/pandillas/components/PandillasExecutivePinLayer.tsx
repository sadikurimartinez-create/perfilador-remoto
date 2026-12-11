'use client';
import React,{useEffect} from 'react';
import {Marker,Circle,useGoogleMap} from '@react-google-maps/api';
import type {GangEntity} from '../pandillas.mapper';
import {executivePin,influenceCircle} from '../executivePins';
export function PandillasExecutivePinLayer({gangs}:{gangs:GangEntity[]}){
 const map=useGoogleMap(),centers=JSON.stringify(gangs.flatMap(g=>[executivePin(g,'meeting'),executivePin(g,'influence')].filter((p):p is {lat:number;lng:number}=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng))));
 useEffect(()=>{const points=JSON.parse(centers) as {lat:number;lng:number}[];if(!map||!points.length)return;const bounds=new google.maps.LatLngBounds();for(const p of points)for(const [lng,lat] of influenceCircle(p).geometry.coordinates[0])bounds.extend({lat,lng});map.fitBounds(bounds,32);},[map,centers]);
 return <>{gangs.map(g=>{const r=executivePin(g,'meeting'),z=executivePin(g,'influence'),same=!!r&&!!z&&Math.abs(r.lat-z.lat)<1e-8&&Math.abs(r.lng-z.lng)<1e-8;return <React.Fragment key={g.id??g.nombre}>
 {r&&<><Circle center={r} radius={250} options={{clickable:false,strokeColor:'#7c3aed',strokeWeight:6,fillColor:'#7c3aed',fillOpacity:.06}}/><Marker position={r} label={same?'R/Z':'R'} title={`${g.nombre} · ${same?'Reunión e influencia':'Reunión'} · radio 250 m`}/></>}
 {z&&<><Circle center={z} radius={250} options={{clickable:false,strokeColor:'#b45309',strokeWeight:3,fillColor:'#f59e0b',fillOpacity:.08}}/>{!same&&<Marker position={z} label="Z" title={`${g.nombre} · Influencia · radio 250 m`}/>}</>}
 </React.Fragment>;})}</>;}
