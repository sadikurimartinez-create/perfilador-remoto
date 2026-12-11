"use client";
import { useProject } from '@/context/ProjectContext';
import { perfiladorAnalysisArea } from '@/utils/perfiladorAnalysisArea';
import {planPerfiladorSweepCoverage,PERFILADOR_MAX_PROVIDER_SECTORS} from '@/utils/perfiladorSweepCoverage';
export function GeographyInterestSettings() {
  const {project}=useProject();
  const area=perfiladorAnalysisArea(project);
  if(!area)return null;
  let queries:number|null=null;try{queries=planPerfiladorSweepCoverage(area.geography).length;}catch{/* Unsupported automatic extent is disclosed without altering geometry. */}
  return <div className="rounded-xl border border-slate-700 bg-slate-900 p-4 space-y-2">
    <h3 className="text-sm font-semibold">Radio rector automático: {area.radiusMeters.toLocaleString('es-MX')} metros</h3>
    <p className="text-xs text-slate-300">{area.geography.type==='INDIVIDUAL'
      ?'Individual: círculo de 500 metros centrado en la ubicación seleccionada.'
      :area.geography.type==='CORRIDOR'
      ?'Lineal: centroide de la geografía y radio mínimo para cubrir todos sus nodos y el trazado, sin ampliación adicional.'
      :'Polígono: centroide de la geografía y radio mínimo para cubrir el contorno de todas sus partes, sin ampliación adicional.'}</p>
    {queries!==null?<p className="text-xs text-slate-300">Cobertura automática: {queries} consulta(s) territoriales por proveedor.</p>:<p role="alert" className="text-sm text-amber-300">Por su tamaño, esta geografía supera el límite automático de {PERFILADOR_MAX_PROVIDER_SECTORS} consultas territoriales por proveedor. Sus datos se conservan; no se iniciará un barrido parcial ni se ampliará el consumo automáticamente.</p>}
    <p className="text-xs text-slate-300">El área se calcula a partir de la geografía del expediente y se comparte entre los mapas y consultas de Perfilador.</p>
  </div>;
}
