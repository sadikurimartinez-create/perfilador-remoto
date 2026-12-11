import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { proposeIntelligenceTasking } from '@/services/intelligenceTaskingAssistance';
export const runtime = 'nodejs';
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' || request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'TASKING_ORIGIN_DENIED' }, { status: 403 });
  try { const { id } = await context.params, body = await request.json();
    if (!body || Object.keys(body).some(k => !['draft', 'expectedBindings', 'expectedVersion'].includes(k))) return NextResponse.json({ error: 'TASKING_INPUT_INVALID' }, { status: 400 });
    const proposal = await proposeIntelligenceTasking({ projectId: id, session: (await cookies()).get('ceipol_session')?.value, draft: body.draft, expectedBindings: body.expectedBindings, expectedVersion: body.expectedVersion, signal: request.signal });
    return NextResponse.json(proposal, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { const code = error instanceof Error ? error.message : ''; return NextResponse.json({ error: ['TASKING_SOURCE_CHANGED', 'TASKING_ACCESS_DENIED'].includes(code) ? code : 'TASKING_PROPOSAL_UNAVAILABLE' }, { status: code === 'TASKING_ACCESS_DENIED' ? 403 : code === 'TASKING_SOURCE_CHANGED' ? 409 : 503 }); }
}
