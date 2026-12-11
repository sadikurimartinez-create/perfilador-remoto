'use client';

import {useEffect,useRef,useState} from 'react';
import {publicSourceStatusLabel,publicSourceFailureLabel,type PublicSourceReport} from '@/utils/publicSourceDiagnostic';

export default function PublicSourceDiagnostics(){
  const [report,setReport]=useState<PublicSourceReport|null>(null);
  const [loading,setLoading]=useState(false),[error,setError]=useState('');
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{const pending=controller.current;controller.current=null;pending?.abort();},[]);
  async function run(){
    controller.current?.abort();
    const current=new AbortController();controller.current=current;
    setLoading(true);setError('');
    const timer=setTimeout(()=>current.abort(),55000);
    try{
      const response=await fetch('/api/health-check?scope=osint',{signal:current.signal,cache:'no-store'});
      if(!response.ok)throw Error('No se pudo completar la verificación.');
      const data=await response.json();
      if(current.signal.aborted)return;
      if(data.scope!=='PUBLIC_ACQUISITION_PROBE_AGUASCALIENTES_NOT_DOSSIER_EVIDENCE'||!Array.isArray(data.results))throw Error('La respuesta de diagnóstico no es válida.');
      setReport(data);
    }catch(e){if(controller.current===current)setError(current.signal.aborted?'La verificación excedió el tiempo de espera.':e instanceof Error?e.message:'No se pudo verificar.');}
    finally{clearTimeout(timer);if(controller.current===current)setLoading(false);}
  }
  return <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-4" aria-label="Fuentes públicas de Perfilador">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-bold text-slate-100">Fuentes públicas de Perfilador</h2>
        <p className="text-xs text-slate-400 mt-1">Consulta de prueba en Aguascalientes. RSS requiere coincidencia textual de ubicación y temas de seguridad; no acredita pertenencia al radio. Los resultados no se incorporan a ningún expediente. La comprobación se conserva cinco minutos.</p></div>
      <button type="button" onClick={run} disabled={loading} className="rounded border border-cyan-700 px-3 py-2 text-xs text-cyan-200 disabled:opacity-50">{loading?'Verificando fuentes…':'Verificar fuentes'}</button>
    </div>
    {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
    {report&&<>
      <p className="text-xs text-slate-400">Comprobación: {new Date(report.checkedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})}{loading?' · Actualizando…':''}</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="text-slate-400"><th className="p-2">Fuente</th><th className="p-2">Resultado</th><th className="p-2">Registros obtenidos</th><th className="p-2">Detalle</th></tr></thead><tbody>
        {report.results.map(result=><tr key={result.source} className="border-t border-slate-800"><td className="p-2 font-semibold">{result.source}</td><td className={`p-2 ${result.status==='ACQUIRED'?'text-emerald-300':result.status==='FAILED'?'text-rose-300':'text-amber-200'}`}>{publicSourceStatusLabel(result.status,result.records)}</td><td className="p-2">{result.records}</td><td className="p-2 text-slate-400">{publicSourceFailureLabel(result.code)}{result.httpStatus?` · HTTP ${result.httpStatus}`:''}</td></tr>)}
      </tbody></table></div>
      {report.results.some(r=>r.feeds?.length)&&<details className="text-xs"><summary className="cursor-pointer text-cyan-200">Ver resultados por feed RSS</summary><ul className="mt-2 space-y-2">{report.results.flatMap(r=>r.feeds??[]).map(feed=><li key={feed.id} className="border-t border-slate-800 pt-2"><span className="font-semibold">{feed.name??feed.id}</span> · {publicSourceStatusLabel(feed.status,feed.records)} · {feed.records} registros{feed.code?` · ${publicSourceFailureLabel(feed.code)}`:''}</li>)}</ul></details>}
    </>}
  </section>;
}

