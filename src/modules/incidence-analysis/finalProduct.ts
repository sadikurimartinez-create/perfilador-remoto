import type {AnalysisRecord} from './model';
import type {ExecutionSpec,GeneratedArtifact,PreparedAnalysis} from './executionTypes';
import {distribution,filteredSources,forecastMonthly} from './mining';

const escape=(value:unknown)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const table=(headers:string[],rows:unknown[][])=>'<table><thead><tr>'+headers.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+escape(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';

export function buildFinalProduct(record:AnalysisRecord,prepared:PreparedAnalysis,spec:ExecutionSpec,artifacts:GeneratedArtifact[]):GeneratedArtifact{
  const plan=record.plans.at(-1),sources=filteredSources(prepared,spec);
  const sections=sources.map(source=>{
    const monthly=distribution(source.rows,'month');
    const observed=source.rows.map(row=>row.date).sort();
    const located=source.rows.filter(row=>row.lat!==null&&row.lng!==null).length;
    return '<section><h3>'+escape(source.name)+'</h3><p>Fuente: '+escape(source.id)+' · Versión: '+escape(source.version)+'</p>'+
      (source.role==='EVENTS'?'<p>'+source.rows.length+' registros seleccionados; '+located+' con coordenadas. '+(observed.length?'Fechas observadas: '+escape(observed[0])+' a '+escape(observed.at(-1))+'.':'Sin registros coincidentes en la ventana y los filtros seleccionados.')+'</p>'+table(['Mes observado','Registros'],monthly.map(row=>[row.label,row.count]))+table(['Tipo de incidente','Registros'],distribution(source.rows,'offence').map(row=>[row.label,row.count])):'<p>Fuente documental de contexto; no se cuenta como eventos.</p>')+
      '<p>Cobertura declarada: '+(source.coverage?escape(source.coverage.from)+' a '+escape(source.coverage.to):'no acreditada')+'. Los meses sin registros no equivalen por sí solos a ceros.</p>'+
      source.limitations.map(limit=>'<p>'+escape(limit)+'</p>').join('')+'</section>';
  }).join('');
  const figures=artifacts.filter(a=>a.mime.startsWith('image/svg+xml')).map(a=>'<figure><h3>'+escape(a.name)+'</h3><img alt="'+escape(a.name)+'" src="data:image/svg+xml;base64,'+Buffer.from(a.content,'utf8').toString('base64')+'"></figure>').join('');
  const citations=spec.contextSelections.map(c=>'<blockquote><p>'+escape(c.quote)+'</p><p>'+escape(c.interpretation)+'</p><footer>Fuente '+escape(c.sourceId)+' · '+escape(c.locator)+'</footer></blockquote>').join('');
  const forecastSource=spec.forecast?sources.find(s=>s.id===spec.forecast!.sourceId):undefined;
  const forecast=spec.forecast&&forecastSource?forecastMonthly(forecastSource,forecastSource.rows,prepared.from,prepared.to,spec.forecast.start,spec.forecast.months):null;
  const forecastTable=forecast?'<h2>Pronóstico mensual</h2><p>Fuente: '+escape(forecastSource!.name)+' · Modelo: '+escape(forecast.model)+'</p>'+table(['Mes','Estimación','Límite inferior orientativo','Límite superior orientativo'],forecast.rows.map(r=>[r.month,r.estimate,r.lower,r.upper]))+'<p>'+escape(forecast.limitation)+'</p>':'';
  const forecasting=artifacts.filter(a=>['forecast','evaluation'].includes(a.key));
  const content='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Producto final · '+escape(record.registration)+'</title><style>body{font:16px/1.5 system-ui,sans-serif;color:#182539;max-width:1100px;margin:40px auto;padding:0 24px}h1,h2,h3{line-height:1.2}h2{border-bottom:1px solid #b9c4d3;padding-bottom:8px;margin-top:36px}section,figure,blockquote{margin:24px 0;break-inside:avoid}table{border-collapse:collapse;width:100%;margin:16px 0;font-size:14px}th,td{border:1px solid #bbc5d1;padding:8px;text-align:left;overflow-wrap:anywhere}img{max-width:100%;height:auto}pre{white-space:pre-wrap;font:inherit}blockquote{border-left:3px solid #6e829c;padding-left:16px}@media print{body{margin:0;max-width:none}h2{break-after:avoid}}</style></head><body>'+
    '<h1>Producto final del análisis</h1><p>Registro: '+escape(record.registration)+' · Resumen versión '+escape(plan?.version)+' · Validado: '+escape(plan?.validatedAt)+'</p><h2>Objetivo</h2><p>'+escape(record.input.objective)+'</p><p>Ventana de datos: '+escape(prepared.from)+' a '+escape(prepared.to)+'.</p>'+
    '<h2>Resultados descriptivos por fuente</h2><p>Se conservan separadas las fuentes: sus registros pueden referirse a reportes distintos o superpuestos y no se suman como un total único.</p>'+sections+
    '<h2>Mapas y gráficos generados</h2>'+(figures||'<p>El plan validado no solicitó visualizaciones ejecutables.</p>')+
    forecastTable+(citations?'<h2>Contexto documental citado</h2>'+citations:'')+
    '<h2>Alcance del resultado</h2><p>Los conteos describen los registros disponibles, no la totalidad de delitos. Los cruces temporales o territoriales no acreditan causalidad, participación de personas ni identidad de hechos.</p>'+
    (forecasting.length?'<p>Se generaron el pronóstico y su evaluación retrospectiva en los CSV del inventario. Las bandas son orientativas y no probabilidades calibradas.</p>':'<p>No se produjo un pronóstico numérico. Los resultados descriptivos no constituyen predicciones.</p>')+
    '<h2>Anexos no generados y limitaciones</h2>'+(spec.omittedProducts||[]).map(item=>'<p>'+escape(item.kind)+': '+escape(item.reason)+'</p>').join('')+(spec.limitations||[]).map(item=>'<p>'+escape(item)+'</p>').join('')+
    '<h2>Inventario de anexos</h2><p>Los archivos individuales se descargan desde los botones de productos del mismo registro.</p>'+table(['Archivo','Formato'],artifacts.map(a=>[a.name,a.mime]))+
    '<h2>Plan de actuación validado</h2><p>El siguiente texto documenta lo aprobado; los resultados ejecutados se presentan arriba y en los anexos.</p><pre>'+escape(plan?.text)+'</pre></body></html>';
  return {key:'final-product',name:'producto-final.html',mime:'text/html; charset=utf-8',content};
}
