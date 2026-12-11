import type {ScinceDocumentContext} from './scinceDocumentContext';
import {scinceReferenceTotals} from './scinceReferenceTotals';
import {summarizeDenueActivities} from './denueEconomicProfile';
import {scinceUrbanEnvironment} from './scinceUrbanEnvironment';
export interface InstitutionalDescriptiveChart {visualId:string;title:string;source:string;unit:string;note:string;rows:Array<{label:string;value:number;displayValue:string}>;}
/** Deterministic views of admitted counts. No rates, scores, extrapolation or criminal inference. */
export function buildInstitutionalDescriptiveCharts(context:ScinceDocumentContext|undefined,denue:any[]):InstitutionalDescriptiveChart[]{
 const chartLabels:Record<string,string>={VIVTOT:'Total de viviendas',VIVPAR_HAB:'Viviendas habitadas',VIVPAR_DES:'Viviendas deshabitadas',VPH_C_ELEC:'Con energía eléctrica',VPH_AGUADV:'Agua entubada en vivienda',VPH_DRENAJ:'Con drenaje',VPH_INTER:'Con internet'};
 const totals=new Map(scinceReferenceTotals(context).map(row=>[row.code,row]));
 const groups:Array<[string,string,string[]]>=[['population','Población por sexo',['POBFEM','POBMAS']],['ages','Grupos de edad',['POB0_14','POB15_64','POB65_MAS']],['housing','Viviendas',['VIVTOT','VIVPAR_HAB','VIVPAR_DES']],['services','Servicios de las viviendas habitadas',['VPH_C_ELEC','VPH_AGUADV','VPH_DRENAJ','VPH_INTER']]];
 const charts:InstitutionalDescriptiveChart[]=groups.flatMap(([id,title,codes])=>{const rows=codes.flatMap(code=>{const row=totals.get(code);return row?[{label:chartLabels[code]||row.label,value:row.total,displayValue:(row.missingUnits?'Al menos ':'Aprox. ')+row.total.toLocaleString('es-MX')}]:[];});return rows.length>1?[{visualId:'profile-chart-'+id,title,source:'INEGI · SCINCE · Censo 2020',unit:id==='housing'||id==='services'?'Viviendas · cifras aproximadas':'Personas · cifras aproximadas',note:'Referencia del entorno en 2020. «Al menos» indica datos incompletos. No equivale al total exacto dentro del área ni a una actualización temporal.',rows}]:[];});
 const economic=summarizeDenueActivities(denue);if(economic.total&&economic.activities.length>1){const top=economic.activities.slice(0,5),rest=economic.total-top.reduce((sum,row)=>sum+row.count,0);charts.push({visualId:'profile-chart-denue',title:'Actividad económica del entorno',source:'INEGI · DENUE',unit:'Establecimientos registrados',note:'Total: '+economic.total.toLocaleString('es-MX')+' establecimientos. Las cinco actividades principales y el resto reúnen todos los registros; no expresan riesgo delictivo.',rows:[...top.map(row=>({label:row.label,value:row.count,displayValue:row.count.toLocaleString('es-MX')})),...(rest?[{label:'Otras actividades',value:rest,displayValue:rest.toLocaleString('es-MX')}]:[])]});}
 const urban=scinceUrbanEnvironment(context);
 if(urban){const labels:Record<string,string>={RECUCALL_C:'Recubrimiento de calles',BANQUETA_C:'Banquetas',ALUMPUB_C:'Alumbrado público',PASOPEAT_C:'Pasos peatonales',RAMPAS_C:'Rampas para silla de ruedas',DRENAJEP_C:'Drenaje pluvial'};
  const rows=urban.features.filter(f=>labels[f.code]).map(f=>({label:labels[f.code],value:f.all+f.some,displayValue:'Aprox. '+(f.all+f.some).toLocaleString('es-MX')}));
  if(rows.length>1)charts.push({visualId:'profile-chart-urban',title:'Servicios en las calles del entorno',source:'INEGI · Entorno urbano · Censo 2020',unit:'Manzanas con presencia total o parcial',note:'Cada barra cuenta manzanas con el servicio en todas o algunas de sus calles circundantes. El cuadro distingue ausencia, información no especificada y casos no aplicables. Referencia 2020.',rows});
 }
 return charts;
}
