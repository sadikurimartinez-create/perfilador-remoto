/** Descriptive aggregates only. Date/hour are source fields, not verified event times. */
export interface SelectedIncidenceTemporal {
  version:'SELECTED_TEMPORAL_AGGREGATES_V2'; cutoffDate:string; earliestAcceptedDate:string;
  validDates:number; anomalousDates:number; futureDates:number; beforeAcceptedPeriod:number;
  selectedRange:{start:string|null;end:string|null};
  byYear:Array<{value:string;records:number}>;
  byWeekday:Array<{value:string;records:number}>;
  byHour:Array<{value:string|null;records:number}>;
  missingHours:number; midnightHours:number;
  interestWindow:{startHour:13;endHourExclusive:19;records:number;status:'REFERENCE_NOT_CONFIRMED_OPERATIONAL_WINDOW'};
}
export const validIncidenceDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const count=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
export function validSelectedIncidenceTemporal(v:any,total:number):v is SelectedIncidenceTemporal {
  if(!v||v.version!=='SELECTED_TEMPORAL_AGGREGATES_V2'||!validIncidenceDay(v.cutoffDate)||v.earliestAcceptedDate!=='2016-01-01'
    ||![v.validDates,v.anomalousDates,v.futureDates,v.beforeAcceptedPeriod,v.missingHours,v.midnightHours].every(count)
    ||v.validDates+v.anomalousDates!==total||v.futureDates+v.beforeAcceptedPeriod>v.anomalousDates
    ||v.missingHours+v.midnightHours>v.validDates)return false;
  const r=v.selectedRange;if(!r||(v.validDates===0?(r.start!==null||r.end!==null):(!validIncidenceDay(r.start)||!validIncidenceDay(r.end)||r.start>r.end||r.start<v.earliestAcceptedDate||r.end>v.cutoffDate)))return false;
  const buckets=(rows:any,ok:(s:any)=>boolean)=>Array.isArray(rows)&&new Set(rows.map((b:any)=>b.value)).size===rows.length&&rows.every((b:any)=>ok(b.value)&&count(b.records))&&rows.reduce((n:number,b:any)=>n+b.records,0)===v.validDates;
  if(!buckets(v.byYear,s=>typeof s==='string'&&/^\d{4}$/.test(s)&&s>=v.earliestAcceptedDate.slice(0,4)&&s<=v.cutoffDate.slice(0,4))
    ||!buckets(v.byWeekday,s=>typeof s==='string'&&/^[1-7]$/.test(s))
    ||!buckets(v.byHour,s=>s===null||typeof s==='string'&&/^(?:[0-9]|1[0-9]|2[0-3])$/.test(s)))return false;
  const w=v.interestWindow;return !!w&&w.startHour===13&&w.endHourExclusive===19&&w.status==='REFERENCE_NOT_CONFIRMED_OPERATIONAL_WINDOW'&&count(w.records)
    &&w.records===v.byHour.filter((b:any)=>b.value!==null&&Number(b.value)>=13&&Number(b.value)<19).reduce((n:number,b:any)=>n+b.records,0)
    &&v.missingHours===(v.byHour.find((b:any)=>b.value===null)?.records??0)
    &&v.midnightHours<=(v.byHour.find((b:any)=>b.value==='0')?.records??0);
}
export function selectedIncidenceTemporalText(v:SelectedIncidenceTemporal):string {
  return (v.validDates?`Periodo de los registros seleccionados con fecha válida: ${v.selectedRange.start} a ${v.selectedRange.end}.`:'Sin registros seleccionados con fecha válida; no se determina un periodo observado.')
    +` Fechas válidas: ${v.validDates}; anómalas: ${v.anomalousDates} (${v.futureDates} posteriores al corte ${v.cutoffDate}). Sin hora: ${v.missingHours}; con 00:00: ${v.midnightHours}, sin confirmar que corresponda a medianoche real.`
    +` Franja de referencia [13:00, 19:00): ${v.interestWindow.records} de ${v.validDates} registros con fecha válida; horario operativo pendiente de confirmación. Las horas son campos de fuente, no horas del hecho corroboradas.`;
}
