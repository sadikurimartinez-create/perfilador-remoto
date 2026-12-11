import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { authorizeInstitutionalProjectAccess } from '@/services/institutionalProjectAccessService';
import { requirePandillasDenueArea } from '@/modules/pandillas/pandillasDenueArea';
import { acquireGoogleWebContext } from '@/lib/googleWebSearch';
import { classifyExternalFailure } from '@/utils/externalProviderError';
import {parseGoogleWebReportCriteria} from '@/lib/googleWebCriteria';
export const runtime = 'nodejs';
export const maxDuration = 120;
export async function POST(request: Request) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ error: 'GOOGLE_WEB_ORIGIN_DENIED' }, 403);
    const text = await request.text();
    if (Buffer.byteLength(text) > 16384) return reply({ error: 'GOOGLE_WEB_QUERY_TOO_LARGE' }, 413);
    let body: any;
    try { body = JSON.parse(text); } catch { return reply({ error: 'GOOGLE_WEB_QUERY_INVALID' }, 400); }
    const access = await authorizeInstitutionalProjectAccess({ projectId: body?.projectId,
      sessionToken: (await cookies()).get('ceipol_session')?.value, action: 'READ' });
    if (!access.allowed) return reply({ error: 'GOOGLE_WEB_ACCESS_DENIED' }, 403);
    let circle;
    try { circle = requirePandillasDenueArea(body.circle); } catch { return reply({ error: 'GOOGLE_WEB_CIRCLE_REQUIRED' }, 400); }
    let criteria;
    try { criteria=body.reportCriteria===undefined?undefined:parseGoogleWebReportCriteria(body.reportCriteria); }
    catch { return reply({error:'GOOGLE_WEB_REPORT_CRITERIA_INVALID'},400); }
    const result = await acquireGoogleWebContext(circle.colonyName,criteria);
    return reply({ ...result, circle, radiusAppliedToWebResults: false });
  } catch (error) {
    const failure = classifyExternalFailure(error).failure;
    return reply({ error: 'GOOGLE_WEB_QUERY_FAILED', failure: { reason: failure.reason, httpStatus: failure.httpStatus } },
      failure.reason === 'RATE_LIMITED' ? 429 : 503);
  }
}
