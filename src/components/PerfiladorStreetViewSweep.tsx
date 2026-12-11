"use client";
import React,{useEffect} from 'react';
import {PERFILADOR_STREET_VIEW_SUSPENSION_MESSAGE} from '@/utils/perfiladorStreetViewPolicy';

export function PerfiladorStreetViewSweep({onBusy}:{onBusy:(busy:boolean)=>void}){
 useEffect(()=>{onBusy(false);},[onBusy]);
 return <section className="space-y-2 rounded-xl border border-slate-700 p-4" aria-label="Barrido vial Street View">
  <h4 className="font-semibold text-slate-200">Barrido vial Street View</h4>
  <p id="perfilador-vial-suspension" role="status" className="text-sm text-amber-200">{PERFILADOR_STREET_VIEW_SUSPENSION_MESSAGE}</p>
  <button type="button" disabled aria-describedby="perfilador-vial-suspension" className="rounded bg-slate-700 px-3 py-2 text-sm text-slate-300 disabled:cursor-not-allowed disabled:opacity-60">Barrido Vial suspendido</button>
  <p className="text-xs text-slate-400">Los resultados históricos se conservan y requieren revisión si se utilizan como soporte del informe.</p>
 </section>;
}
