'use client';
import {Marker} from '@react-google-maps/api';
import {STREET_VIEW_COVERAGE_SYMBOLS,type StreetViewCoverage} from '../pandillasStreetViewCoverage';
export function PandillasStreetViewCoverageLayer({coverage,visible}:{coverage:StreetViewCoverage;visible:boolean}){
  if(!visible||coverage.status!=='AVAILABLE')return null;
  return <>{coverage.points.map(point=>{const symbol=STREET_VIEW_COVERAGE_SYMBOLS[point.status];
    return <Marker key={point.id} position={point.position} title={`${symbol.label} · ${point.sampleId}${point.captureDate?' · imagen '+point.captureDate:''}`}
      icon={{path:symbol.path,scale:1.3,fillColor:symbol.color,fillOpacity:point.status==='ANALYZED'?.9:0,
        strokeColor:symbol.color,strokeWeight:2}} zIndex={4}/>;
  })}</>;
}
export function PandillasStreetViewCoverageLegend({coverage,visible,onChange}:{coverage:StreetViewCoverage;visible:boolean;onChange:(v:boolean)=>void}){
  return <aside aria-label="Cobertura de Street View" className="rounded-lg border border-slate-700 p-3 text-xs space-y-2">
    <label className="flex gap-2"><input type="checkbox" checked={visible&&coverage.status==='AVAILABLE'} disabled={coverage.status!=='AVAILABLE'} onChange={e=>onChange(e.target.checked)}/>Mostrar cobertura del último barrido de Street View</label>
    {coverage.status==='AVAILABLE'?<>
      <p>Colonia consultada: {coverage.circle?.colonyName}. {coverage.points.length} de {coverage.eligiblePoints} puntos representables. Omitidos por límite visual: {coverage.omittedPoints}. Registros sin ubicación válida o duplicados: {coverage.rejectedPoints}.</p>
      <p>Los conteos por estado corresponden al conjunto representable antes de aplicar el límite visual.</p>
      <ul className="flex flex-wrap gap-3">{Object.entries(STREET_VIEW_COVERAGE_SYMBOLS).map(([key,symbol])=><li key={key}>
        <span aria-hidden="true" style={{color:symbol.color}}>● </span>{symbol.label}: {coverage.counts[key as keyof typeof coverage.counts]}</li>)}</ul>
    </>:<p>No hay un barrido con círculo y ubicaciones verificables para representar.</p>}
    <p>Los panoramas se ubican donde se observaron; los vacíos, donde se planificó la consulta. Los puntos no representan cobertura visual continua, estado actual ni actividad delictiva. No se exporta automáticamente al informe.</p>
  </aside>;
}
