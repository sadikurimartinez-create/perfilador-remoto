import {scopeLegacyPandillasLimitation,isFalsePandillasAbsence,isRoutine911Notice} from './editorialPolicy';
import type {DocumentGovernance} from '@/utils/documentGovernance';
import {nominalPandillasCross} from './pandillasCross';
import {PRODUCT_OPTIONS,type AnalysisRecord} from './model';
import type {ExecutionSpec,GeneratedArtifact,PreparedAnalysis,SourceSnapshot} from './executionTypes';
import {defaultInstitutionalSettings,MINING_REPORT_SECTIONS} from './configuration';
import {filteredSources,distribution,analysisForecast} from './mining';
import {relationshipSources,temporalRelationships,spatialRelationships} from './relationships';
import {forecastsFor} from './forecastSelection';
export type ReportBlock={kind:'paragraph';text:string;note?:string}|{kind:'table';headers:string[];rows:string[][];note?:string}|{kind:'figure';title:string;svg?:string;png?:string;note:string};
export type ReportSection={title:string;blocks:ReportBlock[]};
export type InstitutionalReport={title:string;registration:string;version:number;validatedAt:string;issuedAt:string;institution:ReturnType<typeof defaultInstitutionalSettings>;sections:ReportSection[];governance?:DocumentGovernance};
const n=(v:number,d=0)=>v.toLocaleString('es-MX',{maximumFractionDigits:d});
export const reportSourceName=(source:SourceSnapshot)=>source.name.trim()||source.id;
const date=(v:string)=>v.slice(0,10).split('-').reverse().join('/');
const month=(v:string)=>{const names=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];return (names[Number(v.slice(5,7))-1]||v)+' de '+v.slice(0,4);};
const p=(text:string,note?:string):ReportBlock=>({kind:'paragraph',text,...(note?{note}:{})});
const table=(headers:string[],rows:string[][],note?:string):ReportBlock=>({kind:'table',headers,rows,...(note?{note}:{})});
export function buildInstitutionalReport(record:AnalysisRecord,prepared:PreparedAnalysis,spec:ExecutionSpec,artifacts:GeneratedArtifact[]):InstitutionalReport{
 const sources=filteredSources(prepared,spec),related=relationshipSources(sources,spec);
 const focus=new Set([...(spec.relationshipSourceIds||[]),...related.map(s=>s.id),...spec.products.flatMap(p=>p.sourceIds),...(spec.mining||[]).map(m=>m.sourceId),...forecastsFor(spec).map(f=>f.sourceId)]);
 const numeric=sources.filter(s=>s.role==='EVENTS'&&!s.duplicateOf&&s.rows.length&&(!focus.size||focus.has(s.id))),context=sources.filter(s=>s.role==='CONTEXT'&&!s.duplicateOf&&s.blocks.length&&spec.contextSelections.some(c=>c.sourceId===s.id));
 const label=(id:string)=>{const s=sources.find(s=>s.id===id);return s?reportSourceName(s):'Fuente del expediente';};
 const findings:ReportBlock[]=[],summary:string[]=[],implications:string[]=[];
 for(const source of numeric){
  const name=reportSourceName(source),months=distribution(source.rows,'month');if(!months.length)continue;
  const peak=months.reduce((a,b)=>b.count>a.count?b:a),last=months.at(-1)!,previous=months.at(-2);
  const contiguous=previous&&Number(last.label.slice(0,4))*12+Number(last.label.slice(5,7))-Number(previous.label.slice(0,4))*12-Number(previous.label.slice(5,7))===1;
  const change=contiguous&&previous.count?(last.count-previous.count)/previous.count*100:null;
  const lead=name+': '+n(source.rows.length)+' registros entre '+month(months[0].label)+' y '+month(last.label)+'. El mayor volumen se observó en '+month(peak.label)+' ('+n(peak.count)+').';
  summary.push(lead);findings.push(p(lead));
  if(change!==null)findings.push(p('En el último mes con información, los registros '+(change>=0?'aumentaron':'disminuyeron')+' '+n(Math.abs(change),1)+' % frente al mes anterior ('+n(previous!.count)+' a '+n(last.count)+'). La comparación corresponde a lo capturado; si el último mes está incompleto, puede cambiar.'));
  const areas=distribution(source.rows.filter(r=>r.area&&r.area!=='Sin área'),'area').sort((a,b)=>b.count-a.count).slice(0,3);
  if(areas.length)findings.push(p('Las áreas con más reportes en esta fuente son '+areas.map(a=>a.label+' ('+n(a.count)+')').join(', ')+'. La ubicación indicada en el mapa permite orientar la revisión territorial.'));
  const substances=new Map<string,number>();for(const row of source.rows)for(const value of row.substances||[])substances.set(value,(substances.get(value)||0)+1);
  if(substances.size){const top=[...substances].sort((a,b)=>b[1]-a[1]).slice(0,3);findings.push(p('Las sustancias más mencionadas son '+top.map(([name,count])=>name+' ('+n(count)+' reportes)').join(', ')+'. Un reporte puede mencionar más de una sustancia; estas menciones no miden el consumo de la población.'));}
  const located=source.rows.filter(r=>r.lat!==null&&r.lng!==null).length;
  if(located<source.rows.length)findings.push(p('El mapa representa '+n(located)+' de '+n(source.rows.length)+' registros. Los '+n(source.rows.length-located)+' restantes se conservan en los conteos, pero no cuentan con una ubicación utilizable.'));
  const outliers=source.rows.filter(r=>r.spatialExclusion).length;
  if(outliers)findings.push(p('En '+name+', '+n(outliers)+' registros conservan sus coordenadas fuera de la agrupación local para cotejo. Esos puntos quedan fuera del mapa.'));
 }
 const relationships=temporalRelationships(related),spatial=spatialRelationships(related,spec.cellMeters||1000);
 for(const pair of relationships.pairs.slice(0,4)){
  const supported=pair.correlation!==null&&pair.lower!==null&&pair.upper!==null&&(pair.lower>0||pair.upper<0);
  const reading=pair.correlation===null?'La información disponible no permite determinar si sus variaciones mensuales están relacionadas.':supported?'En los meses comparables se observa que sus volúmenes tienden a variar '+(pair.correlation!>=0?'en el mismo sentido.':'en sentido contrario.'):'Los datos no muestran una relación temporal suficientemente estable.';
  const text=label(pair.sourceA)+' y '+label(pair.sourceB)+': '+reading+' Se compararon '+pair.months+' meses con información en ambas fuentes. Esta asociación no demuestra que un fenómeno cause el otro.';
  findings.push(p(text));implications.push(text);
 }
 for(const pair of spatial.slice(0,4))findings.push(p(label(pair.sourceA)+' y '+label(pair.sourceB)+' coinciden en '+n(pair.sharedCells)+' zonas de '+n(pair.cellMeters)+' metros. Compartir una zona no significa que se trate del mismo hecho o de las mismas personas.'));
 if(prepared.pandillas){const matches=nominalPandillasCross(prepared.pandillas,numeric),areas=new Set(matches.map(m=>m.area));const text='La consulta a Pandillas permite contrastar '+n(prepared.pandillas.groups.length)+' referencias grupales. La fuente seleccionada incluye '+n(prepared.pandillas.groups.filter(g=>g.point).length)+' referencias con punto geográfico y '+n(prepared.pandillas.groups.reduce((sum,g)=>sum+g.polygons.length,0))+' polígonos; el módulo también contiene información individualizada. '+(areas.size?'Se encontraron coincidencias de nombres de área en '+n(areas.size)+' zonas; deben corroborarse antes de atribuir vínculos o presencia.':'No se encontraron coincidencias de nombres de área. Esto no demuestra ausencia de pandillas.');findings.push(p(text));implications.push(text);}
 for(const selection of spec.contextSelections.slice(0,3))findings.push(p(label(selection.sourceId)+': '+(isFalsePandillasAbsence(selection.interpretation)?'Pandillas contiene información georreferenciada e individualizada; el alcance de esta entrega corresponde a los campos consultados para el expediente.':selection.interpretation)));
 for(const source of sources.filter(s=>s.contextReading)){findings.push(p(reportSourceName(source)+': '+source.contextReading!.summary));findings.push(p('Lectura asistida de los '+n(source.contextReading!.blocks)+' bloques completos, mediante '+n(source.contextReading!.batchCount)+' lotes. Las síntesis por lote y su trazabilidad se entregan en el anexo CSV; su interpretación no corrobora por sí sola la veracidad documental.'));}
 const predictive:ReportBlock[]=[],forecastSummary:string[]=[];
 for(const request of forecastsFor(spec)){
  const source=sources.find(s=>s.id===request.sourceId);if(!source)continue;const f=analysisForecast(prepared,source,request);
  predictive.push(p(reportSourceName(source)+': estimación para los siguientes '+f.rows.length+' meses, si se mantienen condiciones similares a las observadas.'));
  predictive.push(table(['Mes','Registros esperados','Rango orientativo'],f.rows.map(r=>[month(r.month),n(r.estimate),n(r.lower)+' a '+n(r.upper)])));
  if(f.rows.length)forecastSummary.push(reportSourceName(source)+': para '+month(f.rows[0].month)+' se estiman '+n(f.rows[0].estimate)+' registros, con un rango orientativo de '+n(f.rows[0].lower)+' a '+n(f.rows[0].upper)+'.');
  const selected='models'in f?f.models.find(m=>m.model===f.model)?.mae: f.model==='SEASONAL_NAIVE_12'?f.seasonalMae:f.movingMae;
  predictive.push(p(f.holdoutMonths&&selected!==null&&selected!==undefined?'Al contrastar el cálculo con '+f.holdoutMonths+' meses ya observados, el error promedio fue de '+n(selected,1)+' registros por mes. El rango puede ampliarse si cambian las condiciones.':'El histórico permite un escenario exploratorio, pero no comprobar todavía su precisión. El rango no es una garantía de ocurrencia.'));
 }
 if(!predictive.length)predictive.push(p('Esta versión presenta patrones observados. No contiene una estimación numérica del futuro; la información disponible no permite sostenerla con el alcance validado.'));
 const visualProducts=new Map<string,{kind:string;sourceId:string}>();let index=0;for(const product of spec.products)for(const id of product.sourceIds)visualProducts.set('visual-'+(++index),{kind:product.kind,sourceId:id});
 const kindLabel:Record<string,string>={heatmap:'Concentración de reportes',points:'Ubicación de reportes',areas:'Reportes por zona',bars:'Comparación de reportes',trend:'Evolución de reportes',pie:'Distribución de reportes'};
 const images=artifacts.filter(a=>a.mime.startsWith('image/')),ordered=[...images].sort((a,b)=>{const rank:Record<string,number>={heatmap:0,trend:1,points:2,bars:3,areas:4,pie:5};return (rank[visualProducts.get(a.key)?.kind||'']??6)-(rank[visualProducts.get(b.key)?.kind||'']??6);});
 // A concise selection is printed; every generated visual remains downloadable.
 const selected=ordered.slice(0,4);
 const hasGridMaps=images.some(a=>a.mime.startsWith('image/svg+xml')&&['heatmap','points','areas'].includes(visualProducts.get(a.key)?.kind||''));
 if(hasGridMaps)findings.push(p('Algunos mapas usan una cuadrícula de coordenadas porque la base vial de Google Maps no estuvo disponible. Los conteos y ubicaciones analizados se conservan.'));
 for(const [i,a]of selected.entries()){const info=visualProducts.get(a.key),isMap=info&&['heatmap','points','areas'].includes(info.kind);findings.push({kind:'figure',title:'Figura '+(i+1)+'. '+(info?kindLabel[info.kind]+' de '+label(info.sourceId):'Resultado del análisis'),...(a.mime.startsWith('image/png')?{png:a.content}:{svg:a.content}),note:isMap?(a.mime.startsWith('image/svg+xml')?'Cuadrícula de coordenadas sin base vial. ':'')+'Los colores o puntos muestran reportes recibidos. La concentración no acredita control territorial ni identifica responsables.':'Fuente: '+(info?label(info.sourceId):'Expediente del análisis')+'. Los gráficos distinguen los datos observados de las estimaciones.'});}
 const caveats:string[]=['Las valoraciones se sustentan en los registros y en la cobertura disponible. Los rangos y escenarios expresan la incertidumbre de las estimaciones.'];
 if(numeric.some(s=>s.profile.invalidRows||s.profile.spatialOutliers||s.profile.missingCoordinates))caveats.push('Existen datos incompletos o ubicaciones pendientes de revisión. Se conservan para consulta y se indica su efecto donde corresponde.');
 // Source-specific operational limitations remain available, while implementation diagnostics stay in CSV.
 const limitations=(spec.limitations||[]).map(scopeLegacyPandillasLimitation).filter(v=>!isFalsePandillasAbsence(v)&&!isRoutine911Notice(v)).filter(v=>!/schema|sha256|sourceId|snapshot|engine|json|csv|WGS84|jaccard|bootstrap|remuestreo|cuadr[ií]cula fija|24 meses|500 metros/i.test(v));
 const omissions=(spec.omittedProducts||[]).map(item=>p('Anexo no generado ('+PRODUCT_OPTIONS[item.kind]+'): '+item.reason));
 const sections:ReportSection[]=[
 {title:MINING_REPORT_SECTIONS[3],blocks:[...implications.slice(0,1).map(t=>p(t)),...summary.slice(0,2).map(t=>p(t)),...forecastSummary.slice(0,2).map(t=>p(t)),p(caveats[0])]},
 {title:MINING_REPORT_SECTIONS[4],blocks:[p(record.input.objective)]},
 {title:MINING_REPORT_SECTIONS[5],blocks:[p('Periodo solicitado: '+date(prepared.from)+' al '+date(prepared.to)+'. Territorio: '+(record.input.territory||'El señalado en el objetivo')+'. Se utiliza la información disponible dentro de ese periodo, aunque cada fuente cubra solo una parte.'),table(['Fuente','Información utilizada'],[...numeric.map(s=>[reportSourceName(s),n(s.rows.length)+' registros']),...context.map(s=>[reportSourceName(s),'Contexto documental']),...(prepared.pandillas?[['Módulo Pandillas',n(prepared.pandillas.groups.length)+' referencias grupales']]:[])])]},
 {title:MINING_REPORT_SECTIONS[6],blocks:[p((related.length>1?'Se compararon los periodos y las áreas que las fuentes seleccionadas permiten observar.':'Los registros de eventos se analizaron por fuente de acuerdo con el plan validado.')+' Los meses sin información no se trataron como meses sin incidentes. Los datos del 911 se estudian como reportes presuntivos, mediante recurrencia, coincidencias territoriales y evolución temporal. Las inferencias se expresan como relaciones probables y escenarios condicionados a las fuentes. Las probabilidades numéricas requieren un cálculo respaldado y validación; los rangos orientativos no se presentan como porcentajes de certeza. Los mapas muestran ubicaciones reportadas y las estimaciones se contrastan con datos anteriores cuando el histórico lo permite.')]},
 {title:MINING_REPORT_SECTIONS[7],blocks:findings.length?findings:[p('Las fuentes aportan contexto, pero no contienen registros cuantificables para la selección solicitada.')]},
 {title:MINING_REPORT_SECTIONS[8],blocks:predictive},
 {title:MINING_REPORT_SECTIONS[9],blocks:[p('Los patrones descritos permiten orientar qué periodos y áreas revisar. Antes de adoptar medidas, deben contrastarse las coincidencias con información de campo y con el alcance de cada fuente.'),...caveats.slice(1).map(t=>p(t)),...limitations.map(t=>p(t)),...omissions]},
 {title:MINING_REPORT_SECTIONS[10],blocks:[...numeric,...context].map(s=>p(reportSourceName(s)+(s.temporalSelection?.observed?' — información del '+date(s.temporalSelection.observed.from)+' al '+date(s.temporalSelection.observed.to):'')+'.'))},
 {title:MINING_REPORT_SECTIONS[11],blocks:[p('Se conservan por separado las bases de registros, tablas completas, evaluaciones de estimaciones y referencias de origen. Se consultan en «Ver anexos» del mismo expediente.'),p('Disponibles: '+artifacts.filter(a=>a.mime.startsWith('text/csv')).length+' tablas y '+images.length+' mapas o gráficos. '+(images.length>selected.length?'El informe muestra una selección de '+selected.length+' visualizaciones; las demás permanecen disponibles.':'Todos los resultados originales permanecen disponibles para consulta.'))]}
 ];
 const institution={...defaultInstitutionalSettings(),...(record.input.institutionalSettings||{})},plan=record.plans.at(-1)!;
 return {title:institution.title,registration:record.registration,version:plan.version,validatedAt:plan.validatedAt||'',issuedAt:plan.createdAt||record.updatedAt||new Date().toISOString(),institution,sections};
}
