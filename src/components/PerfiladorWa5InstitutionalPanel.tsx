'use client';
import { useCallback, useState } from 'react';
import Image from 'next/image';

type QueueRow = {reportId:string;canonicalReportId:string;groupId:string;sourceClass:string;evaluationState:string;sourceReliability:string;handlingCode:number;summary:string;eventDate:string;sharedChain:boolean};
type Queue = {status:string;rows:QueueRow[];distinctCanonicalReports?:number;forwardedOrDuplicateCount?:number;sourceGroups?:number;independentCorroborations?:number;confidenceHighPermitted?:boolean;audience?:string;classification?:string;documentRequestId?:string};
type Analysis = {status:string;analysisRef?:string;waEvidenceCount?:number;output?:{dictamen_ejecutivo:string;nivel_confianza:{level:string}};code?:string;message?:string};
type EditionPreview={analysisRef:string;editionDigest:string;classification:string;audience:string;pageCount:number;warning:string;
  pages:{title:string;lines:string[];visuals:{kind:string;caption:string;png?:string}[]}[]};
type Generated={status:string;manifest?:{packageId:string;pdfPages:number;layoutValidation:string;editionDigest:string;backingDigest:string;artifacts:Record<string,{sha256:string}>}};

function wa5PanelError(code:string):string {
  const messages:Record<string,string>={
    TASKING_CONFIRMED_CURRENT_REQUIRED:'Confirma el encargo institucional y su alcance vigente antes de consultar WhatsApp. Revisa objetivo, geografía y audiencia del expediente.',
    TASKING_NOT_CONFIRMED:'El encargo aún no está confirmado. Confírmalo antes de consultar WhatsApp.',
    TASKING_ACCESS_DENIED:'Tu sesión no tiene permiso para leer el encargo de este expediente.',
    WA5_REVIEW_DENIED:'Tu sesión no tiene permiso de lectura o revisión para este expediente. Actualiza la sesión o solicita la asignación correspondiente.',
    WA5_REVIEW_STALE:'Cambió el encargo o la geografía durante la revisión. Actualiza el panel y revisa de nuevo el reporte.',
    WA5_REVIEW_RECORD_NOT_FOUND:'El reporte ya no pertenece a la selección vigente. Actualiza el panel.',
    WA5_REVIEW_SOURCE_UNAVAILABLE:'El colector WA no respondió. Conserva el expediente y vuelve a consultar más tarde.',
    WA5_REVIEW_RESPONSE_INVALID:'La respuesta del colector no pasó la validación. No se incorporó ningún reporte; revisa el servicio WA5.',
    WA5_REVIEW_ALREADY_DECIDED:'Este reporte ya tiene una evaluación local distinta. Actualiza el panel para ver la decisión vigente.',
    WA5_REVIEW_INVALID:'Revisa la justificación y los criterios de la evaluación antes de guardarla.',
    WA5_V1_ACCEPTANCE_REQUIRED:'Acepta el análisis V1 y revisa la edición antes de generar los productos A/B.',
    WA5_V1_EDITION_ACCEPTANCE_REQUIRED:'Revisa y acepta la edición A/B antes de generar el paquete.',
    WA5_V1_TASKING_CHANGED:'Cambió el encargo confirmado. Vuelve a analizar WA5 con la versión vigente.',
    WA5_V1_ANALYSIS_STALE:'El análisis ya no corresponde al encargo o la geografía vigentes. Vuelve a analizar.',
    WA5_V1_CUSTODY_DENIED:'No tienes autorización de custodia para este respaldo técnico.',
    WA5_V1_EDITORIAL_INSUFFICIENCY:'La evidencia admitida no sostiene la extensión editorial requerida. Revisa el encargo y las brechas antes de emitir.',
    REPORT_BOUNDARY_DENIED:'No se completó la consulta institucional. Revisa la sesión y el encargo confirmado; si persiste, consulta el diagnóstico del servidor.',
  };
  return messages[code]??'No se completó la operación institucional. Actualiza la sesión y verifica el encargo; si persiste, consulta el diagnóstico del servidor.';
}

async function post(operation:string,input:Record<string,unknown>,url='/api/institutional/reports') {
  const result=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,input}),credentials:'same-origin',cache:'no-store'});
  const body=await result.json();if(!result.ok)throw Error(wa5PanelError(String(body.error??body.code??'WA5_OPERATION_FAILED')));return body;
}

/** Separate governed review from the legacy local WhatsApp sweep. */
export function PerfiladorWa5InstitutionalPanel({projectId}:{projectId:string}) {
  const [queue,setQueue]=useState<Queue|null>(null);
  const [analysis,setAnalysis]=useState<Analysis|null>(null);
  const [accepted,setAccepted]=useState(false);
  const [preview,setPreview]=useState<EditionPreview|null>(null);
  const [editionAccepted,setEditionAccepted]=useState(false);
  const [generated,setGenerated]=useState<Generated|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [choice,setChoice]=useState<Record<string,{informationValidity:2|4;spatial:'IN_SCOPE'|'OUT_OF_SCOPE'|'UNKNOWN';thematic:'IN_SCOPE'|'OUT_OF_SCOPE'|'UNKNOWN';rationale:string}>>({});
  const refresh=useCallback(async()=>{setBusy(true);setError('');try{setQueue(await post('WA5_REVIEW_QUEUE',{projectId}));}catch(e){setError(e instanceof Error?e.message:'WA5_OPERATION_FAILED');}finally{setBusy(false);}},[projectId]);
  async function evaluate(row:QueueRow){const item=choice[row.reportId];if(!item)return;setBusy(true);setError('');try{await post('WA5_EVALUATE',{projectId,choice:{reportId:row.reportId,...item}});await refresh();}catch(e){setError(e instanceof Error?e.message:'WA5_OPERATION_FAILED');}finally{setBusy(false);}}
  async function analyze(){setBusy(true);setError('');setAccepted(false);setPreview(null);setEditionAccepted(false);setGenerated(null);try{const response=await fetch('/api/generate-profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,wa5InstitutionalV1:true}),credentials:'same-origin',cache:'no-store'});const value=await response.json();setAnalysis(value);if(!response.ok)setError(wa5PanelError(String(value.code??value.error??value.message??'WA5_ANALYSIS_FAILED')));}catch(e){setError(e instanceof Error?e.message:'WA5_ANALYSIS_FAILED');}finally{setBusy(false);}}
  async function accept(){if(!analysis?.analysisRef||!queue?.audience||!queue.classification)return;setBusy(true);setError('');try{await post('ACCEPT_V1_ANALYSIS',{projectId,analysisRef:analysis.analysisRef,classification:queue.classification,audience:queue.audience,confirm:true});setAccepted(true);}catch(e){setError(e instanceof Error?e.message:'WA5_ACCEPTANCE_FAILED');}finally{setBusy(false);}}
  async function previewEdition(){if(!analysis?.analysisRef||!queue?.audience||!queue.classification)return;setBusy(true);setError('');try{setPreview(await post('PREVIEW_V1_EDITION',{projectId,analysisRef:analysis.analysisRef,classification:queue.classification,audience:queue.audience}));}catch(e){setError(e instanceof Error?e.message:'WA5_EDITION_NOT_READY');}finally{setBusy(false);}}
  async function acceptEdition(){if(!analysis?.analysisRef||!queue?.audience||!queue.classification||!preview)return;setBusy(true);setError('');try{await post('ACCEPT_V1_EDITION',{projectId,analysisRef:analysis.analysisRef,classification:queue.classification,audience:queue.audience,confirm:true,expectedEditionDigest:preview.editionDigest});setEditionAccepted(true);}catch(e){setError(e instanceof Error?e.message:'WA5_EDITION_ACCEPTANCE_FAILED');}finally{setBusy(false);}}
  async function prepareProducts(){if(!analysis?.analysisRef||!queue?.audience||!queue.classification||!queue.documentRequestId)return;setBusy(true);setError('');try{setGenerated(await post('GENERATE',{projectId,analysisV1Ref:analysis.analysisRef,classification:queue.classification,audience:queue.audience,documentRequestId:queue.documentRequestId}));}catch(e){setError(e instanceof Error?e.message:'WA5_PRODUCT_NOT_READY');}finally{setBusy(false);}}
  const download=(product:'EXECUTIVE'|'TECHNICAL',format:'PDF'|'WORD')=>generated?.manifest?.packageId?`/api/institutional/reports/download?projectId=${encodeURIComponent(projectId)}&packageId=${encodeURIComponent(generated.manifest.packageId)}&format=${format}&product=${product}`:'#';
  return <section id="perfilador-wa5-v1" className="rounded-xl border border-sky-500 bg-slate-950 p-4 text-slate-100" aria-label="Curación institucional de Grupos WhatsApp">
    <h3 className="font-semibold">Grupos WhatsApp · curación institucional V1</h3>
    <p className="mt-1 text-sm">Los reportes conservan la clase REPORTE_OPERATIVO_WA_NO_VALIDADO. La evaluación local y la aceptación del análisis son decisiones humanas distintas.</p>
    <button type="button" disabled={busy} onClick={refresh} className="mt-3 rounded border px-3 py-2 disabled:opacity-50">Consultar reportes del encargo</button>
      {queue&&<div className="mt-3 text-sm" role="status"><p>Estado de fuente: {queue.status}. Grupos: {queue.sourceGroups??0}. Familias canónicas: {queue.distinctCanonicalReports??0}. Reenvíos/duplicados excluidos: {queue.forwardedOrDuplicateCount??0}. Corroboraciones independientes acreditadas: {queue.independentCorroborations??0}. Confianza ALTO: {queue.confidenceHighPermitted?'permitida':'restringida'}.</p>
      {queue.rows.length===0&&<p className="mt-2 text-amber-300">No hay reportes WA admitidos para el encargo y la ventana consultados. Comprueba la sincronización, fechas y ámbito; esto no demuestra ausencia de hechos.</p>}
      {(!queue.classification||!queue.documentRequestId)&&<p className="mt-2 text-amber-300">Para aceptar y emitir A/B, confirma la clasificación y la solicitud documental del expediente.</p>}
      {queue.rows.map(row=>{const value=choice[row.reportId]??{informationValidity:4 as const,spatial:'UNKNOWN' as const,thematic:'UNKNOWN' as const,rationale:''};return <div key={row.reportId} className="mt-3 rounded border border-slate-600 p-3">
        <p className="font-semibold">{row.eventDate||'Fecha por verificar'} · {row.sourceClass} · {row.evaluationState}</p>
        <p>Fuente {row.sourceReliability}; manejo {row.handlingCode}; {row.sharedChain?'reenviado o duplicado, sin nueva corroboración':'familia canónica única'}</p><p>{row.summary||'Sin síntesis visible; original bajo custodia.'}</p>
        {row.evaluationState!=='REVIEWED'&&<div className="mt-2 space-y-2">
          <label className="block">Validez de la información <select value={value.informationValidity} onChange={e=>setChoice({...choice,[row.reportId]:{...value,informationValidity:Number(e.target.value) as 2|4}})} className="ml-2 text-slate-950"><option value={4}>4 · no evaluable</option><option value={2}>2 · probable, por contrastar</option></select></label>
          <label className="block">Ámbito espacial <select value={value.spatial} onChange={e=>setChoice({...choice,[row.reportId]:{...value,spatial:e.target.value as typeof value.spatial}})} className="ml-2 text-slate-950"><option value="UNKNOWN">Por verificar</option><option value="IN_SCOPE">Dentro del ámbito</option><option value="OUT_OF_SCOPE">Fuera del ámbito</option></select></label>
          <label className="block">Pertinencia temática <select value={value.thematic} onChange={e=>setChoice({...choice,[row.reportId]:{...value,thematic:e.target.value as typeof value.thematic}})} className="ml-2 text-slate-950"><option value="UNKNOWN">Por verificar</option><option value="IN_SCOPE">Pertinente</option><option value="OUT_OF_SCOPE">No pertinente</option></select></label>
          <label className="block">Motivo de revisión <textarea value={value.rationale} onChange={e=>setChoice({...choice,[row.reportId]:{...value,rationale:e.target.value}})} maxLength={1500} className="mt-1 block w-full rounded p-2 text-slate-950" /></label>
          <button type="button" disabled={busy||value.rationale.trim().length<12} onClick={()=>evaluate(row)} className="rounded border px-3 py-2 disabled:opacity-50">Registrar evaluación local</button>
        </div>}
      </div>;})}</div>}
    <div className="mt-4 border-t border-slate-700 pt-3"><button type="button" disabled={busy} onClick={analyze} className="rounded border px-3 py-2 disabled:opacity-50">Analizar WA5 con tasking confirmado</button>
      {analysis&&<p className="mt-2 text-sm">{analysis.status} · {analysis.message??''} {analysis.waEvidenceCount!==undefined?`${analysis.waEvidenceCount} reportes admitidos.`:''} {analysis.output?.dictamen_ejecutivo??''}</p>}
      {analysis?.status==='PENDING_HUMAN_ACCEPTANCE'&&<div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={busy||accepted} onClick={accept} className="rounded border px-3 py-2 disabled:opacity-50">Aceptar análisis V1</button><button type="button" disabled={busy||!accepted} onClick={previewEdition} className="rounded border px-3 py-2 disabled:opacity-50">Revisar edición A/B</button></div>}
      {preview&&<div className="mt-3 rounded border border-sky-600 p-3"><p>Edición propuesta: {preview.pageCount} páginas. Clasificación {preview.classification}; audiencia {preview.audience}.</p><p className="break-all text-xs">Digest de edición: {preview.editionDigest}</p><p>{preview.warning}</p><details className="mt-2"><summary>Leer la edición antes de aceptarla</summary>{preview.pages.map((page,i)=><section key={i} className="mt-2 border-t p-2"><strong>{i+1}. {page.title}</strong>{page.lines.map((line,j)=><p key={j}>{line}</p>)}{page.visuals.map((visual,j)=><figure key={j}><figcaption>{visual.caption}</figcaption>{visual.png&&<Image alt={visual.caption} src={`data:image/png;base64,${visual.png}`} width={900} height={620} unoptimized className="max-w-full" />}</figure>)}</section>)}</details><button type="button" disabled={busy||editionAccepted} onClick={acceptEdition} className="mt-2 rounded border px-3 py-2 disabled:opacity-50">Aceptar esta edición A/B</button></div>}
      {editionAccepted&&<button type="button" disabled={busy} onClick={prepareProducts} className="mt-3 rounded border px-3 py-2 disabled:opacity-50">Generar paquete A/B</button>}
      {generated?.manifest&&<div className="mt-3 rounded border border-emerald-600 p-3"><p>Paquete generado. A: {generated.manifest.pdfPages} páginas PDF. Estado: {generated.manifest.layoutValidation}. La certificación, emisión y difusión son actos separados.</p><p className="break-all text-xs">Digest de edición: {generated.manifest.editionDigest}</p><p className="break-all text-xs">Digest de respaldo: {generated.manifest.backingDigest}</p><div className="mt-2 flex flex-wrap gap-3">{(['PDF','WORD'] as const).map(format=><a key={`A-${format}`} href={download('EXECUTIVE',format)} className="underline">Descargar A {format}</a>)}{(['PDF','WORD'] as const).map(format=><a key={`B-${format}`} href={download('TECHNICAL',format)} className="underline">Descargar B {format} · custodia</a>)}</div></div>}
    </div>{error&&<p role="alert" className="mt-3 text-amber-300">{error}</p>}
  </section>;
}
