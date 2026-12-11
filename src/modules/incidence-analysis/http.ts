import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { resolveInstitutionalSessionIdentity } from '@/services/institutionalSessionIdentityService';
import { ProjectAccessError } from '@/types/institutionalProjectAccess';
import { AnalysisError } from './model';

export async function analysisOwner() {
  const actor = await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
  return actor.institutionalUserId;
}
export const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' } });
export function analysisFailure(error: unknown) {
  if(error instanceof Error&&['DOCUMENT_CLASSIFICATION_REQUIRED','DOCUMENT_IDENTITY_INVALID','DOCUMENT_REQUEST_CONFLICT'].includes(error.message))return reply({error:error.message},error.message==='DOCUMENT_REQUEST_CONFLICT'?409:400);
  if (error instanceof AnalysisError) return reply({ error: error.code, ...(error.attachmentId && /^[\w-]{1,80}$/.test(error.attachmentId) ? {attachmentId:error.attachmentId} : {}), ...(['ATTACHMENT_INCOMPLETE','CORPUS_PERIOD_OUT_OF_SCOPE'].includes(error.code) && error.issues ? { issues: error.issues } : {}) }, error.status);
  if (error instanceof ProjectAccessError) return reply({ error: error.code }, error.code === 'PROJECT_ACCESS_UNAVAILABLE' ? 503 : 401);
  const code = (error as {code?: string})?.code;
  if (code === '42P01' || code === '42501') return reply({ error: 'ANALYSIS_STORAGE_NOT_READY' }, 503);
  return reply({ error: 'ANALYSIS_UNAVAILABLE' }, 503);
}
export function requireSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') throw new AnalysisError('ORIGIN_REJECTED', 403);
}
export async function readBoundedBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit) throw new AnalysisError('BODY_TOO_LARGE', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new AnalysisError('INVALID_INPUT');
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) { await reader.cancel(); throw new AnalysisError('BODY_TOO_LARGE', 413); }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks);
}
export async function readAnalysisJson(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new AnalysisError('INVALID_INPUT');
  const bytes = await readBoundedBody(request, 1000000);
  try {
    const body = JSON.parse(bytes.toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch { throw new AnalysisError('INVALID_INPUT'); }
}
