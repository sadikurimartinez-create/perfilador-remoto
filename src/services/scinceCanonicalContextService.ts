import "server-only";
import {buildScinceReviewView} from '@/utils/scinceCompactSnapshot';
import {isValidScinceResolvedObservation} from '@/utils/scinceMultiunitValidation';
import {fingerprintScinceCoverageGeography} from '@/utils/scinceCanonicalCoverage';
import { resolveInegiMultiunit } from "@/lib/inegiMultiunitResolver";
import { readProjectScinceRadiusConfiguration } from '@/lib/scinceRadiusConfiguration';
import { readScinceCanonicalGeography } from "@/utils/scinceQueryGeometry";
import { authorizeInstitutionalProjectAccess } from "@/services/institutionalProjectAccessService";
import { resolveInegiTerritory } from "@/lib/inegiTerritorialResolver";
import { deserializeCanonicalGeographyFromFirestore, type CanonicalProjectGeography,
  type FirestoreSafeCanonicalProjectGeography } from "@/utils/canonicalProjectGeography";
import { fingerprintScinceCanonicalPoint } from "@/utils/scinceGeographyBinding";
import type { ScinceCanonicalCode, ScinceCanonicalContextResult } from "@/types/scinceCanonicalContext";

type Dependencies = {
  authorize: typeof authorizeInstitutionalProjectAccess;
  resolve: typeof resolveInegiTerritory;
  resolveMultiunit: typeof resolveInegiMultiunit;
};
const reject = (code: ScinceCanonicalCode): ScinceCanonicalContextResult => ({ success: false, code });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

// sessionToken is internal: the server action retrieves it from the signed-session cookie.
export async function resolveScinceCanonicalContext(input: { projectId: unknown }, sessionToken: unknown,
  overrides: Partial<Dependencies> = {}): Promise<ScinceCanonicalContextResult> {
  const deps = { authorize: authorizeInstitutionalProjectAccess, resolve: resolveInegiTerritory, resolveMultiunit: resolveInegiMultiunit, ...overrides };
  let access;
  try { access = await deps.authorize({ projectId: input.projectId, sessionToken, action: "ANALYZE_SCINCE" }); }
  catch { return reject("SCINCE_CANONICAL_ACCESS_DENIED"); }
  if (!access.allowed) return { success: false, code: "SCINCE_CANONICAL_ACCESS_DENIED", accessCode: access.code };
  const raw = access.project.canonicalGeography;
  if (raw == null) return reject("SCINCE_CANONICAL_GEOGRAPHY_MISSING");
  if (!record(raw) || raw.validationStatus !== "VALID" || typeof raw.geographyId !== "string" || !raw.geographyId.trim()) {
    return reject("SCINCE_CANONICAL_GEOGRAPHY_INVALID");
  }
  if (raw.type === "CORRIDOR" || raw.type === "POLYGON" || raw.type === "INDIVIDUAL" && !overrides.resolve) {
    const canonical = readScinceCanonicalGeography(raw);
    if (!canonical) return reject("SCINCE_CANONICAL_GEOGRAPHY_INVALID");
    let resolved;
    const configuration=readProjectScinceRadiusConfiguration(access.project);
    if(!configuration && Object.prototype.hasOwnProperty.call(access.project.iaAnalysis??{},'scinceQueryConfiguration'))return reject('SCINCE_RADIUS_CONFIGURATION_REQUIRED');
    try { resolved = configuration
      ? await deps.resolveMultiunit(access.projectId, canonical, undefined, configuration,{allowLargeCoverage:true})
      : await deps.resolveMultiunit(access.projectId, canonical,undefined,undefined,{allowLargeCoverage:true});
    } catch { return reject("SCINCE_CANONICAL_DATA_UNAVAILABLE"); }
    if (!resolved.success) return reject(resolved.code);
    const m = resolved.observation;
    if(!isValidScinceResolvedObservation(m))return reject('SCINCE_CANONICAL_DATA_UNAVAILABLE');
    if(m.schemaVersion==='SCINCE_COMPACT_SNAPSHOT_V2') {
      const fingerprint=canonical.type==='INDIVIDUAL'?fingerprintScinceCanonicalPoint(canonical):fingerprintScinceCoverageGeography(canonical);
      if(m.projectBinding.projectId!==access.projectId || m.geographyBinding.geographyId!==canonical.geographyId ||
        m.geographyBinding.geographyType!==canonical.type || m.geographyBinding.geographyFingerprint!==fingerprint)return reject('SCINCE_CANONICAL_DATA_UNAVAILABLE');
      return {success:true,projectId:access.projectId,geographyId:canonical.geographyId,geographyType:canonical.type,
        geographyFingerprint:m.geographyBinding.geographyFingerprint,
        spatialMode:canonical.type==='INDIVIDUAL'?'CANONICAL_POINT':canonical.type==='CORRIDOR'?'CANONICAL_LINE':'CANONICAL_AREA',queryCoordinate:null,
        datasetId:m.datasetIdentity.datasetId,datasetYear:m.datasetIdentity.referenceYear,datasetVersion:m.datasetIdentity.version,
        geographicLevel:null,demographicGeographicLevel:null,sourceRowKey:null,demographics:null,provenance:null,
        limitations:[...m.officialBaseProfile2020.limitations],compactSnapshot:m,reviewView:buildScinceReviewView(m)};
    }
    return {success:true,projectId:access.projectId,geographyId:canonical.geographyId,
      geographyType:canonical.type,geographyFingerprint:m.geographyBinding.geographyFingerprint,
      spatialMode:canonical.type === "INDIVIDUAL" ? "CANONICAL_POINT" : canonical.type === "CORRIDOR" ? "CANONICAL_LINE" : "CANONICAL_AREA", queryCoordinate:null,
      datasetId:m.dataset.datasetId,datasetYear:m.dataset.year,datasetVersion:m.dataset.version,
      geographicLevel:null,demographicGeographicLevel:null,sourceRowKey:null,demographics:null,provenance:null,
      limitations:m.limitations,multiunit:m};
  }
  if (raw.type !== "INDIVIDUAL" || !record(raw.geometry) || raw.geometry.type !== "Point") return reject("SCINCE_CANONICAL_GEOMETRY_UNSUPPORTED");
  // Guard the persisted numeric input before the existing deserializer can coerce it.
  const geometry = raw.geometry;
  const coordinates = Array.isArray(geometry.coordinates) ? geometry.coordinates :
    record(geometry.point) ? [geometry.point.lng, geometry.point.lat] : [];
  if (coordinates.length !== 2 || !coordinates.every(value => typeof value === "number" && Number.isFinite(value)) ||
      Math.abs(coordinates[0]) > 180 || Math.abs(coordinates[1]) > 90) return reject("SCINCE_CANONICAL_POINT_INVALID");
  let canonical;
  try { canonical = deserializeCanonicalGeographyFromFirestore(raw as unknown as CanonicalProjectGeography | FirestoreSafeCanonicalProjectGeography); }
  catch { return reject("SCINCE_CANONICAL_GEOGRAPHY_INVALID"); }
  if (!canonical || canonical.validationStatus !== "VALID") return reject("SCINCE_CANONICAL_GEOGRAPHY_INVALID");
  if (canonical.type !== "INDIVIDUAL" || canonical.geometry.type !== "Point") return reject("SCINCE_CANONICAL_GEOMETRY_UNSUPPORTED");
  const [lng, lat] = canonical.geometry.coordinates;
  try {
    const geographyFingerprint = fingerprintScinceCanonicalPoint(canonical);
    const result = await deps.resolve(lat, lng, undefined, { projectId: access.projectId, geographyId: canonical.geographyId, geographyFingerprint });
    if (!result.exito || result.status !== "OBSERVED") return reject("SCINCE_CANONICAL_DATA_UNAVAILABLE");
    return { success: true, projectId: access.projectId, geographyId: canonical.geographyId, geographyType: "INDIVIDUAL",
      geographyFingerprint, spatialMode: "CANONICAL_POINT", queryCoordinate: { lat, lng },
      datasetId: result.provenance?.datasetId ?? null, datasetYear: result.provenance?.referenceYear ?? null,
      datasetVersion: result.provenance?.version ?? null, geographicLevel: result.geographicLevel ?? null,
      demographicGeographicLevel: result.demographics?.geographicLevel ?? result.provenance?.demographicGeographicLevel ?? null,
      sourceRowKey: result.provenance?.sourceRowKey ?? null, demographics: result.demographics ?? null,
      provenance: result.provenance ?? null,
      limitations: ["Contexto sociodemográfico observado; no constituye un hallazgo ni inferencia criminológica.",
        "Cobertura limitada al dataset oficial importado; sin agregación territorial.",
        ...(result.demographics ? [] : ["Demografía no disponible para el territorio localizado."]),
        ...(result.geographicLevel && result.demographics && result.geographicLevel !== result.demographics.geographicLevel
          ? ["El nivel demográfico difiere del nivel geográfico localizado; las cifras corresponden al nivel demográfico declarado."] : [])],
    };
  } catch { return reject("SCINCE_CANONICAL_DATA_UNAVAILABLE"); }
}
