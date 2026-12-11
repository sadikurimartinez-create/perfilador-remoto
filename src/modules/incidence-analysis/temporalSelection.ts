import { AnalysisError } from './model';
import type { SourceSnapshot } from './executionTypes';
export type DataPeriod = { from: string; to: string };
export function validDataDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
export function assertDataPeriod(period: DataPeriod) {
  if (!validDataDate(period.from) || !validDataDate(period.to)) throw new AnalysisError('INVALID_DATE');
  if (period.from > period.to) throw new AnalysisError('INVALID_DATE_RANGE');
}
export function intersectDataPeriod(requested: DataPeriod, available: DataPeriod): DataPeriod | null {
  const from = requested.from > available.from ? requested.from : available.from;
  const to = requested.to < available.to ? requested.to : available.to;
  return from <= to ? { from, to } : null;
}
export function periodOfDates(dates: string[]): DataPeriod | null {
  if (!dates.length) return null;
  let from = dates[0], to = dates[0];
  for (const date of dates) { if (date < from) from = date; if (date > to) to = date; }
  return { from, to };
}
export function describeTemporalSelection(source: SourceSnapshot, requested: DataPeriod, available: DataPeriod | null, basis: 'REGISTRY' | 'DECLARED' | 'OBSERVED' | 'UNSPECIFIED', observed = periodOfDates(source.rows.map(row => row.date))) {
  const intersection = available ? intersectDataPeriod(requested, available) : null;
  source.temporalSelection = { requested: { ...requested }, available, intersection, observed, basis };
  source.limitations.push('Ventana principal: '+requested.from+' a '+requested.to+'. '+(available ? 'Intervalo de la fuente ('+basis+'): '+available.from+' a '+available.to+'. '+(intersection ? 'Intersección temporal: '+intersection.from+' a '+intersection.to+'.' : 'Sin coincidencia temporal con la ventana principal; no aporta registros a este análisis.') : 'Contexto sin fecha estructurada verificable: se conserva como referencia documental, sin atribuirle cobertura del periodo.')+' Los extremos observados y la intersección no acreditan meses completos ni autorizan imputar ceros.');
}
