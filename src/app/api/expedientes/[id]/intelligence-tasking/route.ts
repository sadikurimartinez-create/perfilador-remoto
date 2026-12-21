import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { executeInstitutionalTasking } from '@/services/institutionalIntelligenceTasking';
import {safeTaskingFieldErrors} from '@/utils/taskingFieldValidation';
export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  try { const { id } = await context.params; return NextResponse.json(await executeInstitutionalTasking({ projectId: id, session: (await cookies()).get('ceipol_session')?.value, operation: 'READ' }), { headers: { 'Cache-Control': 'no-store' } }); }
  catch (error) { const denied = error instanceof Error && error.message === 'TASKING_ACCESS_DENIED'; return NextResponse.json({ error: denied ? 'TASKING_ACCESS_DENIED' : 'TASKING_READ_UNAVAILABLE' }, { status: denied ? 403 : 503 }); }
}
export async function PUT(request: Request, context: Context) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' || request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'TASKING_ORIGIN_DENIED' }, { status: 403 });
  try { const { id } = await context.params, body = await request.json();
    if (!body || Object.keys(body).some(k => !['payload', 'expectedVersion', 'expectedBindings', 'confirm'].includes(k))) return NextResponse.json({ error: 'TASKING_INPUT_INVALID' }, { status: 400 });
    const state = await executeInstitutionalTasking({ projectId: id, session: (await cookies()).get('ceipol_session')?.value, operation: 'CONFIRM', payload: body.payload, expectedVersion: body.expectedVersion, expectedBindings: body.expectedBindings, confirm: body.confirm });
    return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { const code = error instanceof Error ? error.message : ''; const status = ['TASKING_VERSION_CONFLICT', 'TASKING_SOURCE_CHANGED'].includes(code) ? 409 : ['TASKING_INPUT_INVALID', 'TASKING_CONFIRMATION_REQUIRED'].includes(code) ? 400 : ['TASKING_ACCESS_DENIED', 'TASKING_READ_ONLY'].includes(code) ? 403 : 503; return NextResponse.json({ error: status === 503 ? 'TASKING_CONFIRMATION_NOT_SAVED' : code,...(code==='TASKING_INPUT_INVALID'&&(error as any)?.fieldErrors?{fieldErrors:safeTaskingFieldErrors((error as any).fieldErrors)}:{}) }, { status,headers:{'Cache-Control':'no-store'} }); }
}
