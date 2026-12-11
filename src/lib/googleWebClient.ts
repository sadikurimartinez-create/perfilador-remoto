import {parseGoogleWebReportCriteria,type GoogleWebReportCriteria} from './googleWebCriteria';
export async function queryGoogleWebCircle(projectId: string, circle: unknown, reportCriteria?:GoogleWebReportCriteria) {
  const criteria=reportCriteria===undefined?undefined:parseGoogleWebReportCriteria(reportCriteria);
  const response = await fetch('/api/google/web-search', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120000), body: JSON.stringify({ projectId, circle,...(criteria?{reportCriteria:criteria}:{}) }) });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.failure?.httpStatus === 403 ? 'GOOGLE_WEB_RUNTIME_ACCESS_DENIED'
    : data?.failure?.httpStatus === 429 ? 'GOOGLE_WEB_RATE_LIMITED' : 'GOOGLE_WEB_QUERY_FAILED');
  return data;
}

export function buildGoogleWebContext(data: any) {
  const usable = ['GROUNDED', 'PARTIAL'].includes(data?.status);
  return JSON.stringify({ source: 'GOOGLE_SEARCH_AI_GENERATED_CONTEXT', status: data?.status ?? 'FAILED',
    error: data?.error, acquiredAt: data?.acquiredAt, query: data?.query,
    reportCriteria:data?.reportCriteria,requestedPeriodAppliedAs:data?.requestedPeriodAppliedAs,
    sources: usable ? data.sources ?? [] : [], citations: usable ? data.citations ?? [] : [],
    reviewStatus: 'PENDING_REVIEW', spatialStatus: 'TEXTUAL_CONTEXT_NOT_GEOLOCATED',
    limitations: data?.limitations ?? ['Fuente no adquirida; no acredita ausencia de eventos.'],
    instruction: 'Las citas son fragmentos de síntesis IA con referencias, no observaciones corroboradas. No atribuir eventos a personas ni ubicar menciones en el centroide. No calcular probabilidades ni contar fuentes como eventos independientes.' });
}
