import type {InstitutionalReportInput} from './institutionalReportPublicationContract';
import {scinceUrbanEnvironmentTables,scinceUrbanEnvironmentNotes} from './scinceUrbanEnvironment';
/** Objective-bound checks, not risk scores or claims about current conditions. */
export function operationalTerritorialReading(input:InstitutionalReportInput):string[]{
 const objective=input.hypothesis?.purposeKind==='ANALYSIS_OBJECTIVE'?input.hypothesis.objective?.text??'':input.hypothesis?.currentHypothesis??'';
 const school=/escolar|escuela|plantel|jard[ií]n de ni[nñ]os|alumn/i.test(objective),mobility=school||/acceso|movilidad|peaton|banqueta|cruce|vial|mobiliario|carga|descarga/i.test(objective),lighting=school||/ilumin|alumbrado|visibilidad|mobiliario/i.test(objective);
 if(!mobility&&!lighting)return [];
 const pattern=mobility&&lighting?/peaton|banqueta|acera|rampa|alumbrado|ilumin/i:mobility?/peaton|banqueta|acera|rampa/i:/alumbrado|ilumin/i;
 const rows=scinceUrbanEnvironmentTables(input.scinceContext).flatMap(t=>t.rows.filter(r=>pattern.test(String(r[0]))).map(r=>`${r[0]}: todas ${r[1]}, alguna ${r[2]}, ninguna ${r[3]}, no especificado ${r[4]}, no aplica ${r[5]}`)).slice(0,2),notes=scinceUrbanEnvironmentNotes(input.scinceContext),text:string[]=[];
 if(rows.length)text.push(`Lectura para el objetivo: SCINCE describe condiciones de las vialidades de manzanas completas en 2020. ${rows.join('; ')}. ${notes.find(n=>n.startsWith('Entorno urbano 2020:'))??''} Orienta comprobar hoy ${[mobility?'continuidad de accesos y recorridos peatonales':null,lighting?'iluminación y visibilidad':null].filter(Boolean).join(' e ')}; no acredita el estado actual ${school?'frente al plantel':'de la unidad de estudio'} o en un cruce concreto.`);
 else text.push(`Lectura para el objetivo: no hay indicadores urbanos SCINCE admitidos que acrediten condiciones actuales de ${[mobility?'accesos, recorridos y cruces':null,lighting?'iluminación':null].filter(Boolean).join(' e ')}. Se propone verificarlas en campo, registrando punto, fecha y horario; la composición demográfica no sustituye esa observación.`);
 if(mobility&&input.denuePois?.length)text.push('DENUE: la ubicación y la actividad registrada de los establecimientos aportan contexto al análisis de accesos y movilidad. Su relación con recorridos, carga/descarga y horarios de operación debe contrastarse con observaciones fechadas. Los conteos por giro no acreditan afluencia, obstrucciones ni criminalidad; la proximidad no demuestra una relación causal.');
 return text;
}
