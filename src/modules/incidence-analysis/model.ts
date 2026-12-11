export const PRODUCT_OPTIONS = {
  heatmap: 'Mapa de calor', points: 'Mapa de puntos', areas: 'Mapa por cuadrícula',
  bars: 'Gráfico de barras', pie: 'Gráfico circular', trend: 'Gráfico de tendencia',
} as const;
export type ProductKind = keyof typeof PRODUCT_OPTIONS;
import type { ExecutionSpec } from './executionTypes';
import {defaultMiningSettings,type MiningSettings,type InstitutionalSettings} from './configuration';
import { MAX_CORPUS_SOURCES } from './corpusSelection';
export type AnalysisAttachment = {
  id: string; type: string; description: string; purpose: string;
  role?: 'EVENTS' | 'CONTEXT'; sheetName?: string; coverageFrom?: string; coverageTo?: string;
  file?: { name: string; size: number; mime: string; sha256: string };
};
export type AnalysisInput = {
  objective: string; territory: string; from: string; to: string;
  usePlatformCorpus: boolean; usePandillas?:boolean; attachments: AnalysisAttachment[];
  products: { kind: ProductKind; purpose: string }[]; crossingInstructions: string; reviewComment: string;
  datasetIds?: string[]; geographicReference?: string;
  analysisSettings?:MiningSettings;institutionalSettings?:InstitutionalSettings;
};
export type AnalysisPlan = {
  id: string; version: number; inputRevision: number; text: string;
  feedback: string; createdAt: string; model: string;
  validatedAt: string | null;
  snapshotId?: string; snapshotSha256?: string; execution?: ExecutionSpec;
  generationAttempts?: number;preparationVersion?:'MINING_INFORMATION_V2';
};
export type AnalysisRecord = {
  id: string; registration: string; revision: number; inputRevision: number;
  createdAt: string; updatedAt: string; input: AnalysisInput; plans: AnalysisPlan[];
  status: 'DRAFT' | 'REVIEW' | 'VALIDATED';
};
export const emptyAnalysisInput = (): AnalysisInput => ({
  objective: '', territory: '', from: '', to: '', usePlatformCorpus: true,
  attachments: [], products: [], crossingInstructions: '', reviewComment: '',analysisSettings:defaultMiningSettings(),
});
export class AnalysisError extends Error {
  attachmentId?: string;
  constructor(public code: string, public status = 400, public issues?: string[]) { super(code); }
}
function shortText(value: unknown, max = 12000): string {
  if (typeof value !== 'string' || value.length > max) throw new AnalysisError('INVALID_INPUT');
  return value;
}
export function parseAnalysisInput(value: unknown): AnalysisInput {
  if (!value || typeof value !== 'object') throw new AnalysisError('INVALID_INPUT');
  const v = value as AnalysisInput;
  if (!Array.isArray(v.attachments) || !Array.isArray(v.products)
    || v.products.length > 6 || typeof v.usePlatformCorpus !== 'boolean') throw new AnalysisError('INVALID_INPUT');
  if(v.usePandillas!==undefined&&typeof v.usePandillas!=='boolean')throw new AnalysisError('INVALID_INPUT');
  const attachments = v.attachments.map(a => {
    if (!a || typeof a.id !== 'string' || !/^[\w-]{1,80}$/.test(a.id)||/^mining_/i.test(a.id)) throw new AnalysisError('INVALID_ATTACHMENT');
    // File identity is always loaded from server storage, never accepted from the client.
    const extra: Partial<AnalysisAttachment> = {};
    if (a.role !== undefined) {
      if (!['EVENTS','CONTEXT'].includes(a.role)) throw new AnalysisError('INVALID_ATTACHMENT');
      extra.role = a.role;
    }
    if (a.sheetName !== undefined) extra.sheetName = shortText(a.sheetName, 200).trim();
    for (const k of ['coverageFrom','coverageTo'] as const) if (a[k] !== undefined) {
      const d = shortText(a[k], 10);
      if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(d)) || new Date(d).toISOString().slice(0,10)!==d)) throw new AnalysisError('INVALID_DATE');
      extra[k] = d;
    }
    if (extra.coverageFrom && extra.coverageTo && extra.coverageFrom>extra.coverageTo) throw new AnalysisError('INVALID_DATE_RANGE');
    return { id: a.id, type: shortText(a.type, 100), description: shortText(a.description), purpose: shortText(a.purpose), ...extra };
  });
  if (new Set(attachments.map(a => a.id)).size !== attachments.length) throw new AnalysisError('INVALID_ATTACHMENT');
  const products = v.products.map(p => {
    if (!p || !Object.prototype.hasOwnProperty.call(PRODUCT_OPTIONS, p.kind)) throw new AnalysisError('INVALID_PRODUCT');
    return { kind: p.kind, purpose: shortText(p.purpose) };
  });
  if (new Set(products.map(p => p.kind)).size !== products.length) throw new AnalysisError('INVALID_PRODUCT');
  const from = shortText(v.from, 10), to = shortText(v.to, 10);
  for (const date of [from, to]) {
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) throw new AnalysisError('INVALID_DATE');
  }
  if (from && to && from > to) throw new AnalysisError('INVALID_DATE_RANGE');
  const scope: Pick<AnalysisInput,'datasetIds'|'geographicReference'> = {};
  if (v.datasetIds !== undefined) {
    if (!Array.isArray(v.datasetIds) || v.datasetIds.length>MAX_CORPUS_SOURCES || v.datasetIds.some(id=>typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) || new Set(v.datasetIds).size!==v.datasetIds.length) throw new AnalysisError('INVALID_INPUT');
    scope.datasetIds = [...v.datasetIds];
  }
  if (v.geographicReference !== undefined) scope.geographicReference = shortText(v.geographicReference, 200);
  const settings:Pick<AnalysisInput,'analysisSettings'|'institutionalSettings'>={};
  if(v.analysisSettings!==undefined){const a=v.analysisSettings;if(!a||![250,500,1000,2000].includes(a.cellMeters)||typeof a.forecast!=='boolean'||!Number.isInteger(a.horizonMonths)||a.horizonMonths<1||a.horizonMonths>12)throw new AnalysisError('INVALID_INPUT');settings.analysisSettings={cellMeters:a.cellMeters,forecast:a.forecast,horizonMonths:a.horizonMonths};}
  if(v.institutionalSettings!==undefined){const r=v.institutionalSettings;if(!r||typeof r!=='object')throw new AnalysisError('INVALID_INPUT');settings.institutionalSettings={institution:shortText(r.institution,300),area:shortText(r.area,300),author:shortText(r.author,200),reviewer:shortText(r.reviewer,200),classification:shortText(r.classification,200),title:shortText(r.title,300)};}
  return { objective: shortText(v.objective), territory: shortText(v.territory, 1000), from, to,
    usePlatformCorpus: v.usePlatformCorpus, ...(v.usePandillas===undefined?{}:{usePandillas:v.usePandillas}), attachments, products, crossingInstructions: shortText(v.crossingInstructions), reviewComment: shortText(v.reviewComment ?? ''), ...scope,...settings };
}
export function assertPlanReady(input: AnalysisInput) {
  if (!input.objective.trim()) throw new AnalysisError('OBJECTIVE_REQUIRED');
  if (!input.crossingInstructions.trim()) throw new AnalysisError('CROSSING_REQUIRED');
  if (!input.usePlatformCorpus && !input.usePandillas && !input.attachments.length) throw new AnalysisError('SOURCE_REQUIRED');
  const issues = input.attachments.flatMap((a, index) => {
    const missing = [!a.type.trim() && 'tipo de archivo', !a.description.trim() && 'qué contiene', !a.purpose.trim() && 'qué se pretende analizar', !a.file && 'cargar archivo'].filter(Boolean);
    return missing.length ? ['Archivo ' + (index + 1) + ': falta ' + missing.join(', ') + '.'] : [];
  });
  if (issues.length) throw new AnalysisError('ATTACHMENT_INCOMPLETE', 400, issues);
  for (const p of input.products) if (!p.purpose.trim()) throw new AnalysisError('PRODUCT_PURPOSE_REQUIRED');
}
export function assertCurrentPlan(record: AnalysisRecord) {
  const plan = record.plans[record.plans.length - 1];
  if (!plan || plan.inputRevision !== record.inputRevision) throw new AnalysisError('PLAN_OUTDATED', 409);
  return plan;
}
