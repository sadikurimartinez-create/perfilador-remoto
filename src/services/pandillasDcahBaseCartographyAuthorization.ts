import 'server-only';
import authorization from '@/data/dcah/base-cartography-authorization-20261018.json';
import {DCAH_2025_PACKAGE_SHA256,DCAH_2025_QUARANTINED_CVEGEOS} from '@/types/pandillasInfluenceZones';
/** Server-owned limited source-use decision. Never accepts a browser-supplied grant.
 * Package authenticity, association review and sweep authority remain separate. */
export function readDcahBaseCartographyAuthorization(){
 const a=authorization;
 if(a.schemaVersion!=='DCAH_SOURCE_USE_AUTHORIZATION_V1'||a.decisionReference!=='dcah-base-cartography-20261018-01'
  ||a.authorizationBasis!=='EXPLICIT_USER_CONFIRMATION'||a.scope!=='BASE_CARTOGRAPHY_ONLY'
  ||a.datasetVersionId!=='dcah-2025-01-f97573fe50a0-eb0a67b6ece0'||a.sourcePackageSha256!==DCAH_2025_PACKAGE_SHA256
  ||a.derivedAssetSha256!=='eb0a67b6ece07b64f387c1562f1bc895c8633d56ab92252ad505fe578d45f485'||a.featureCount!==1683
  ||JSON.stringify(a.excludedCvegeos)!==JSON.stringify(DCAH_2025_QUARANTINED_CVEGEOS)
  ||!Number.isFinite(Date.parse(a.recordedAtUtc))
  ||[a.gangAssociationsAuthorized,a.sweepRadiiAuthorized,a.analysisAuthorized,a.finalReportIncorporationAuthorized].some(v=>v!==false))
  throw Error('DCAH_BASE_CARTOGRAPHY_AUTHORIZATION_UNAVAILABLE');
 return structuredClone(a);
}
