import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { resolveInstitutionalSessionIdentity } from '@/services/institutionalSessionIdentityService';
import { ProjectAccessError } from '@/types/institutionalProjectAccess';
import { createPandillasDcahCatalogService } from '@/services/pandillasDcahCatalogService';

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
    const query = request.nextUrl.searchParams;
    const allowed = ['municipalityCode', 'limit', 'afterCvegeo'];
    if ([...query.keys()].some(key => !allowed.includes(key) || query.getAll(key).length !== 1))
      return respond({ error: 'INVALID_QUERY' }, 400);
    const municipalityCode = query.get('municipalityCode') ?? '';
    const rawLimit = query.get('limit') ?? '';
    const afterCvegeo = query.get('afterCvegeo');
    if (!/^(00[1-9]|01[01])$/.test(municipalityCode) || !/^(?:[1-9][0-9]?|100)$/.test(rawLimit)
      || afterCvegeo !== null && (!/^01[0-9]{11}$/.test(afterCvegeo) || afterCvegeo.slice(2,5) !== municipalityCode))
      return respond({ error: 'INVALID_QUERY' }, 400);
    const result = await createPandillasDcahCatalogService().listSettlements({
      municipalityCode, limit: Number(rawLimit), ...(afterCvegeo === null ? {} : { afterCvegeo }),
    });
    if (result.status !== 'RESOLVED') {
      const status = result.status === 'INVALID_REFERENCE' ? 400 : result.status === 'NO_COVERAGE' ? 404
        : result.status === 'AMBIGUOUS' || result.status === 'VERSION_CONFLICT' ? 409 : 503;
      return respond({ error: status === 400 ? 'INVALID_QUERY' : status === 404 ? 'NO_COVERAGE'
        : status === 409 ? 'DCAH_CONFLICT' : 'DCAH_UNAVAILABLE' }, status);
    }
    const items = result.value.items.map(item => ({
      cvegeo: item.cvegeo, municipalityCode: item.municipalityCode, name: item.name,
      originalSettlementType: item.originalSettlementType, updatedAtSource: item.updatedAtSource, institution: item.institution,
      provenance: { status: item.provenance.status, datasetVersionId: item.provenance.datasetVersionId, packageSha256: item.provenance.packageSha256 },
      visualizationEligibility: item.visualizationEligibility, analysisEligibility: item.analysisEligibility,
      institutionalReviewStatus: item.institutionalReviewStatus,
    }));
    return respond({ items, nextAfterCvegeo: result.value.nextAfterCvegeo });
  } catch (error) { return failure(error); }
}
