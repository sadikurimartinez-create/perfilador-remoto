'use client';
export function PandillasReportNavigation({onShowMap}:{onShowMap?:()=>void}) {
  return <header className="rounded-xl border border-slate-700 bg-slate-950 p-4 text-slate-200">
    <h2 className="text-xl font-bold">Informe Georreferenciado</h2>
    <p className="mt-1 text-sm text-slate-400">Defina el objetivo, seleccione pandillas y colonias, y configure los insumos y mapas que integrarán el informe.</p>
    <nav aria-label="Secciones del Informe Georreferenciado" className="mt-3 flex flex-wrap gap-2 text-xs">
      {[
        ['report-create','Crear / abrir'],['report-territory','1. Pandillas y áreas'],['report-objective','2. Objetivo e hipótesis'],['report-context','4. Contexto socioeconómico'],
        ['report-sources','5. Fuentes'],['report-maps','6. Mapas'],['report-planned-content','Contenido del informe'],
        ['report-territory-map','Ver mapa']
      ].map(([id,label])=><a key={id} href={`#${id}`} onClick={()=>{
        if(id==='report-territory-map')onShowMap?.();
        const section=document.getElementById(id);if(section instanceof HTMLDetailsElement)section.open=true;
      }} className="rounded border border-slate-600 px-3 py-2 hover:bg-slate-800">{label}</a>)}
    </nav>
  </header>;
}
