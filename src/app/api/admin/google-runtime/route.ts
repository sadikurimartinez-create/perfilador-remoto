import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { resolveInstitutionalSessionIdentity } from '@/services/institutionalSessionIdentityService';
import { inspectGoogleWebRuntime } from '@/lib/googleWebRuntime';
import { acquireGoogleWebContext } from '@/lib/googleWebSearch';
import { classifyExternalFailure } from '@/utils/externalProviderError';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status,
  headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
async function admin() {
  try {
    const actor = await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
    return actor.role === 'ADMIN' || actor.role === 'SUPER_ADMIN';
  } catch { return false; }
}
export async function GET() {
  if (!await admin()) return reply({ error: 'GOOGLE_RUNTIME_ACCESS_DENIED' }, 403);
  try { return reply(await inspectGoogleWebRuntime()); }
  catch { return reply({ error: 'GOOGLE_RUNTIME_IDENTITY_UNAVAILABLE', credentialsExported: false }, 503); }
}
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin
    || request.headers.get('sec-fetch-site') === 'cross-site')
    return reply({ error: 'GOOGLE_RUNTIME_ORIGIN_DENIED' }, 403);
  if (!await admin()) return reply({ error: 'GOOGLE_RUNTIME_ACCESS_DENIED' }, 403);
  try {
    // Fixed public territorial query. No dossier, personal data, or arbitrary user input.
    const result = await acquireGoogleWebContext('Centro');
    return reply({ status: result.status, model: result.model, finishReason: result.finishReason,
      queries: result.queries, sources: result.sources.length, citations: result.citations.length,
      reviewStatus: 'PENDING_REVIEW', credentialsExported: false });
  } catch (error) {
    const failure = classifyExternalFailure(error).failure;
    return reply({ status: 'GOOGLE_RUNTIME_SEARCH_FAILED', reason: failure.reason,
      httpStatus: failure.httpStatus ?? null, credentialsExported: false }, 503);
  }
}
