import type {ScinceDocumentContext} from './scinceDocumentContext';
import {scinceReferenceTotals} from './scinceReferenceTotals';
import {summarizeDenueActivities} from './denueEconomicProfile';
import {scinceUrbanEnvironment} from './scinceUrbanEnvironment';
import {assertSharedIncidenceReportSnapshot,isSharedIncidenceReportSchema} from './sharedIncidenceReportSnapshot';
export interface InstitutionalDescriptiveChart {visualId:string;title:string;source:string;unit:string;note:string;reading?:string;scaleMaximum?:number;rows:Array<{label:string;value:number;displayValue:string}>;}
/** Executive views reuse admitted distributions. No source rows are deleted:
 * B retains the full charts; A explicitly groups the remainder and missing time. */
export function executiveDescriptiveCharts(charts:InstitutionalDescriptiveChart[]):InstitutionalDescriptiveChart[]{
 const result:InstitutionalDescriptiveChart[]=[];
 const collect=(id:string)=>charts.filter(c=>c.visualId===id||c.visualId.startsWith(id+'-panel-'));
 const compact=(id:string,title:string,limit:number)=>{
  const parts=collect('profile-chart-'+id);if(!parts.length)return;
  const rows=parts.flatMap(c=>c.rows).sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label,'es'));
  const candidates=id==='denue'?rows.filter(r=>r.label!=='Otras actividades'):rows;
  const top=candidates.slice(0,limit),total=rows.reduce((n,r)=>n+r.value,0),rest=total-top.reduce((n,r)=>n+r.value,0);
  result.push({...parts[0],visualId:'executive-chart-'+id,title,scaleMaximum:undefined,reading:undefined,rows:[...top,...(rest?[{label:'Otros rubros del mismo universo',value:rest,displayValue:rest.toLocaleString('es-MX')}]:[])],note:id==='denue'?`Universo: ${total.toLocaleString('es-MX')} establecimientos registrados. Tres giros principales y resto agrupado; la actividad no acredita afluencia, fricción ni vigilancia natural sin observación y revisión.`:parts[0].note.replace(/ Panel \d+ de \d+;[\s\S]*$/,'')+' Se muestran los principales rubros y el resto agrupado; la distribución completa permanece en el anexo.'});
 };
 const urban=collect('profile-chart-urban')[0];if(urban)result.push({...urban,visualId:'executive-chart-urban',title:'Condiciones de referencia que conviene verificar en campo',rows:urban.rows.slice(0,6),reading:undefined});
 compact('denue','Actividad económica: principales giros y resto',3);
 compact('incidence-offences','Incidencia: cinco tipos principales y resto',5);
 const hours=collect('profile-chart-incidence-hours');
 if(hours.length){
  const grouped=new Map<string,number>();
  for(const r of hours.flatMap(c=>c.rows)){
   const h=/^(\d{1,2})(?::00)?$/.exec(r.label),hour=h?Number(h[1]):NaN;
   const label=r.label==='Sin hora'?'Sin hora':hour===0?'00:00 · valor por verificar':hour>=1&&hour<=5?'01–05 h':hour>=6&&hour<=11?'06–11 h':hour>=12&&hour<=17?'12–17 h':hour>=18&&hour<=23?'18–23 h':'Otros valores de fuente';
   grouped.set(label,(grouped.get(label)??0)+r.value);
  }
  const order=['00:00 · valor por verificar','01–05 h','06–11 h','12–17 h','18–23 h','Sin hora','Otros valores de fuente'];
  result.push({...hours[0],visualId:'executive-chart-incidence-hours',title:'Horario registrado: franjas comparables y datos sin confirmar',scaleMaximum:undefined,reading:undefined,rows:order.filter(label=>grouped.has(label)).map(label=>({label,value:grouped.get(label)!,displayValue:grouped.get(label)!.toLocaleString('es-MX')})),note:hours[0].note.replace(/ Panel \d+ de \d+;[\s\S]*$/,'')+' Agrupación de los valores originales; 00:00 y sin hora permanecen separados. No establece por sí sola un horario de patrullaje.'});
 }
 return result;
}
/** Keep dense distributions readable; every row remains present and every panel
 * of the same distribution uses its original common scale. */
export function paginateInstitutionalDescriptiveCharts(charts:InstitutionalDescriptiveChart[]):InstitutionalDescriptiveChart[]{
 return charts.flatMap(chart=>{if(chart.rows.length<=8)return [chart];const count=Math.ceil(chart.rows.length/8),scaleMaximum=Math.max(1,...chart.rows.map(r=>r.value));return Array.from({length:count},(_,i)=>({...chart,visualId:chart.visualId+'-panel-'+(i+1),title:chart.title+' · '+(i+1)+'/'+count,rows:chart.rows.slice(i*8,(i+1)*8),scaleMaximum,reading:i===0?chart.reading:undefined,note:chart.note+` Panel ${i+1} de ${count}; escala común de la distribución: máximo ${scaleMaximum}. El panel contiene parte de los rubros; los totales y la lectura corresponden al universo completo.`}));});
}
/** Deterministic views of admitted counts. No rates, scores, extrapolation or criminal inference. */
export function buildInstitutionalDescriptiveCharts(context:ScinceDocumentContext|undefined,denue:any[],incidence?:any):InstitutionalDescriptiveChart[]{
 const chartLabels:Record<string,string>={VIVTOT:'Total de viviendas',VIVPAR_HAB:'Viviendas habitadas',VIVPAR_DES:'Viviendas deshabitadas',VPH_C_ELEC:'Con energía eléctrica',VPH_AGUADV:'Agua entubada en vivienda',VPH_DRENAJ:'Con drenaje',VPH_INTER:'Con internet'};
 const totals=new Map(scinceReferenceTotals(context).map(row=>[row.code,row]));
 const groups:Array<[string,string,string[]]>=[['population','Población por sexo',['POBFEM','POBMAS']],['ages','Grupos de edad',['POB0_14','POB15_64','POB65_MAS']],['housing','Viviendas',['VIVTOT','VIVPAR_HAB','VIVPAR_DES']],['services','Servicios de las viviendas habitadas',['VPH_C_ELEC','VPH_AGUADV','VPH_DRENAJ','VPH_INTER']]];
 const charts:InstitutionalDescriptiveChart[]=groups.flatMap(([id,title,codes])=>{const rows=codes.flatMap(code=>{const row=totals.get(code);return row?[{label:chartLabels[code]||row.label,value:row.total,displayValue:(row.missingUnits?'Al menos ':'Aprox. ')+row.total.toLocaleString('es-MX')}]:[];});return rows.length>1?[{visualId:'profile-chart-'+id,title,source:'INEGI · SCINCE · Censo 2020',unit:id==='housing'||id==='services'?'Viviendas · cifras aproximadas':'Personas · cifras aproximadas',note:'Referencia del entorno en 2020. «Al menos» indica datos incompletos. No equivale al total exacto dentro del área ni a una actualización temporal.',rows}]:[];});
 const economic=summarizeDenueActivities(denue);if(economic.total&&economic.activities.length>1){const top=economic.activities.slice(0,5),rest=economic.total-top.reduce((sum,row)=>sum+row.count,0),leaders=top.slice(0,3),leaderTotal=leaders.reduce((s,r)=>s+r.count,0);charts.push({visualId:'profile-chart-denue',title:'Actividad económica del entorno',source:'INEGI · DENUE',unit:'Establecimientos registrados',note:'Total: '+economic.total.toLocaleString('es-MX')+' establecimientos. Las cinco actividades principales y el resto reúnen todos los registros; no expresan riesgo delictivo.',reading:`Lectura económica: ${leaders.map(r=>r.label+' ('+r.count.toLocaleString('es-MX')+')').join('; ')} reúnen ${leaderTotal.toLocaleString('es-MX')} de ${economic.total.toLocaleString('es-MX')} establecimientos (${(100*leaderTotal/economic.total).toLocaleString('es-MX',{maximumFractionDigits:1})} %). Describe la composición por actividad, no una concentración espacial, afluencia ni peligrosidad. Su relación con accesos y movilidad requiere contraste con observaciones fechadas; el registro comercial no acredita por sí mismo condiciones operativas actuales.`,rows:[...top.map(row=>({label:row.label,value:row.count,displayValue:row.count.toLocaleString('es-MX')})),...(rest?[{label:'Otras actividades',value:rest,displayValue:rest.toLocaleString('es-MX')}]:[])]});}
 const urban=scinceUrbanEnvironment(context);
 if(urban){const labels:Record<string,string>={RECUCALL_C:'Recubrimiento de calles',BANQUETA_C:'Banquetas',ALUMPUB_C:'Alumbrado público',PASOPEAT_C:'Pasos peatonales',RAMPAS_C:'Rampas para silla de ruedas',DRENAJEP_C:'Drenaje pluvial'};
  const rows=urban.features.filter(f=>labels[f.code]).map(f=>({label:labels[f.code],value:f.all+f.some,displayValue:'Aprox. '+(f.all+f.some).toLocaleString('es-MX')}));
  if(rows.length>1)charts.push({visualId:'profile-chart-urban',title:'Servicios en las calles del entorno',source:'INEGI · Entorno urbano · Censo 2020',unit:'Manzanas con presencia total o parcial',note:'Cada barra cuenta manzanas con el servicio en todas o algunas de sus calles circundantes. El cuadro distingue ausencia, información no especificada y casos no aplicables. Referencia 2020.',reading:'Lectura del entorno de referencia: '+urban.features.filter(f=>labels[f.code]).map(f=>`${labels[f.code]}: ${f.none} manzanas sin presencia reportada, ${f.notSpecified} sin especificar y ${f.notApplicable} no aplicables`).join('; ')+'. Estas diferencias orientan qué condiciones contrastar en campo; no prueban su estado actual ni un vínculo causal con la incidencia.',rows});
 }
 if(incidence&&isSharedIncidenceReportSchema(incidence.schemaVersion)){
  assertSharedIncidenceReportSnapshot(incidence);
  const channel=incidence.sharedInstitutionalSources.channels[0],temporal=channel.selectedTemporal;
  const period=temporal?.selectedRange?.start?`Periodo de fechas válidas seleccionado: ${temporal.selectedRange.start} a ${temporal.selectedRange.end}.`:'No consta un periodo seleccionado calculado; no se utilizan los extremos del catálogo como periodo del caso.';
  const groups:Array<[string,string,Array<{value:string|null;records:number}>]>=[['offences','Composición de los registros de incidencia',channel.byOffence],...(temporal?[
   ['years','Distribución por año de fuente',temporal.byYear],['weekdays','Distribución por día de semana de fuente',temporal.byWeekday],['hours','Distribución por hora de fuente',temporal.byHour],
  ] as Array<[string,string,Array<{value:string|null;records:number}>]>:[])];
  for(const [id,title,buckets]of groups){
   if(!buckets?.length)continue;
   const rows=buckets.map(b=>({label:b.value===null?'Sin hora':String(b.value),value:b.records,displayValue:b.records.toLocaleString('es-MX')}));
   const total=rows.reduce((sum,r)=>sum+r.value,0),leaders=[...rows].filter(r=>r.value>0).sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label,'es')).slice(0,3),sum=leaders.reduce((s,r)=>s+r.value,0);
   const reading=total?`Lectura descriptiva: ${leaders.map(r=>`${r.label}: ${r.displayValue}`).join('; ')}. Estos ${leaders.length} rubros reúnen ${sum.toLocaleString('es-MX')} de ${total.toLocaleString('es-MX')} registros del universo representado (${(100*sum/total).toLocaleString('es-MX',{maximumFractionDigits:1})} %). ${id==='offences'?'Esta composición permite distinguir qué tipos de registros predominan en el acervo consultado; no mide su frecuencia reciente ni una tasa de riesgo.':id==='years'?'La comparación describe el acervo seleccionado; diferencias entre años no prueban una tendencia sin verificar cobertura y periodos comparables.':'Los días y horas son campos de la fuente; no constituyen un horario operativo recomendado ni acreditan la hora del hecho.'}`:'La distribución admitida no contiene registros; esto no acredita ausencia de hechos.';
   charts.push({visualId:'profile-chart-incidence-'+id,title,source:incidence.datasetReference.sourceReference,unit:'Registros de fuente; no delitos confirmados',note:`${period} Consulta: ${incidence.sharedInstitutionalSources.queriedAt}. ${id==='hours'?'00:00 se conserva como dato de fuente sin confirmar medianoche real; «Sin hora» se mantiene separado. ':''}No se reconstruyen ubicaciones ni registros individuales a partir de agregados.`,reading,rows});
  }
 }
 return paginateInstitutionalDescriptiveCharts(charts);
}
