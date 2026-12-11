import 'server-only';
import { assertAnalyticalSafe } from './cleanAnalyticalBundle';
import { contractError } from './collectionCaptureContract';
import type { PipelineResult, CurationGap } from '@/types/sourceCuration';

/** Conservative additional masking of already sanitized Doc A; never reconstruct text from B. */
export function sanitizeInstitutionalWaText(value: string, handling: number): string {
  let text = value;
  if (handling >= 3) text = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[REDACTED_PII]')
    .replace(/(?:\+?\d[\s().-]*){10,15}/g,'[REDACTED_PHONE]')
    .replace(/\b[A-Z]{2,4}[- ]?\d{2,4}[- ]?[A-Z0-9]{0,3}\b/gi,'[REDACTED_PLATE]')
    .replace(/\b(?:nombre|alias|apodo)\s*:\s*[^\n;,]+/gi,'[REDACTED_PII]')
    .replace(/\b[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+(?:(?:de|del|la|las|los)\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,4}\b/g,'[REDACTED_PII]');
  assertAnalyticalSafe(text); return text;
}
export function assertJointCapacity(pipelines: PipelineResult[], supplemental: CurationGap[] = []) {
  if (pipelines.length > 8 || pipelines.reduce((n,p) => n+p.admitted.length,0) > 5000 || pipelines.reduce((n,p) => n+p.gaps.length,0)+supplemental.length > 5000) throw Error('MULTISOURCE_CAPACITY_EXCEEDED');
  if (new Set(pipelines.map(p => p.capture.source_kind)).size !== pipelines.length) contractError();
}
