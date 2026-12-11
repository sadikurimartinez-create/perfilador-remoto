import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { resolveInstitutionalSessionIdentity } from '@/services/institutionalSessionIdentityService';
import { ProjectAccessError } from '@/types/institutionalProjectAccess';
import { listPandillasDcahMunicipalities } from '@/services/pandillasDcahCatalogService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };
const respond = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
function failure(error: unknown) {
  const code = error instanceof ProjectAccessError ? error.code : null;
  const status = code === 'PROJECT_ACCESS_UNAUTHENTICATED' || code === 'PROJECT_ACCESS_IDENTITY_NOT_FOUND' ? 401
    : code === 'PROJECT_ACCESS_ROLE_UNSUPPORTED' ? 403 : 503;
  return respond({ error: status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : 'DCAH_UNAVAILABLE' }, status);
}

export async function GET(request: NextRequest) {
  try {
    await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
    if (request.nextUrl.searchParams.size) return respond({ error: 'INVALID_QUERY' }, 400);
    // Nominal municipal catalog; this does not assert live SQL coverage.
    const items = listPandillasDcahMunicipalities().map(item => ({ code: item.code, name: item.name }));
    return respond({ items });
  } catch (error) { return failure(error); }
}
