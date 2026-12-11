import 'server-only';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { denueContextGeographyFingerprint } from './perfiladorDenueContextService';
import { perfiladorAnalysisArea } from '@/utils/perfiladorAnalysisArea';
import { inegiDigest, type DenueInventoryRow, type DenueSourceSnapshot } from '@/types/inegiCuration';
import { assertDenueSourceSnapshot } from '@/utils/denueCuration';
import { denueActivityCode } from '@/lib/denueActivityCode';
import { digest, object, reference, timestamp } from '@/utils/collectionCaptureContract';

export interface DenueCurationPorts {
  readRegistry(projectId: string, contextId: string): Promise<unknown>;
  downloadPrivate(path: string): Promise<Uint8Array>;
}
const MAX_BYTES = 16 * 1024 * 1024;
const string = (v: unknown, fallback = '') => typeof v === 'string' ? v : fallback;
/** Caller authorizes project and source before invoking. No API query, mutation or default network capability. */
export async function readDenueCurationSource(projectId: string, project: Record<string, any>, ports: DenueCurationPorts): Promise<DenueSourceSnapshot> {
  reference(projectId); const ref = project.denueContextRef;
  if (!object(ref)) throw Error('DENUE_CURATION_NOT_CONFIGURED'); digest(ref.contextId); digest(ref.sha256);
  const registry = await ports.readRegistry(projectId, ref.contextId);
  if (!object(registry) || registry.version !== 'PERFILADOR_DENUE_CONTEXT_REF_V1' || registry.projectId !== projectId || registry.contextId !== ref.contextId || registry.sha256 !== ref.sha256 || registry.storagePath !== 'projects/' + projectId + '/private-denue/contexts/' + ref.contextId + '.json.gz') throw Error('DENUE_CURATION_REGISTRY_INVALID');
  const area = perfiladorAnalysisArea(project);
  if (!area || registry.geographyFingerprint !== denueContextGeographyFingerprint(project.canonicalGeography) || registry.radiusMeters !== area.radiusMeters) throw Error('DENUE_CURATION_GEOGRAPHY_CHANGED');
  if (!Number.isSafeInteger(registry.count) || registry.count < 0 || registry.count > 5000) throw Error('INEGI_CAPACITY_EXCEEDED');
  const compressed = await ports.downloadPrivate(registry.storagePath);
  if (compressed.byteLength > MAX_BYTES) throw Error('INEGI_CAPACITY_EXCEEDED');
  const raw = gunzipSync(compressed, { maxOutputLength: MAX_BYTES });
  if (createHash('sha256').update(raw).digest('hex') !== registry.sha256) throw Error('DENUE_CURATION_BLOB_INTEGRITY');
  const payload: unknown = JSON.parse(raw.toString('utf8'));
  if (!object(payload) || payload.version !== 'PERFILADOR_DENUE_CONTEXT_V1' || payload.projectId !== projectId || payload.geographyFingerprint !== registry.geographyFingerprint || payload.radiusMeters !== registry.radiusMeters || !Array.isArray(payload.pois) || payload.pois.length !== registry.count || !Array.isArray(payload.queryReferences) || inegiDigest(payload.queryReferences) !== inegiDigest(registry.queryReferences)) throw Error('DENUE_CURATION_BLOB_INTEGRITY');
  const rows: DenueInventoryRow[] = payload.pois.map((p: unknown, index: number) => {
    if (!object(p) || p.expedienteId !== projectId || p.source !== 'DENUE' || p.provider !== 'INEGI_DENUE' || p.isCriminalEvidence !== false || p.epistemicIntegrity?.acquisitionMode !== 'OBSERVED' || p.epistemicIntegrity?.acquisitionStatus !== 'ACQUIRED' || p.epistemicIntegrity?.isSimulated === true) throw Error('DENUE_CURATION_POI_INVALID');
    const valid = typeof p.lat === 'number' && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && typeof p.lng === 'number' && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180 && !(p.lat === 0 && p.lng === 0);
    const identity = string(p.sourceEvidenceId); reference(identity);
    const original = object(p.raw) ? p.raw : {}, fields = Object.fromEntries(Object.entries(original).map(([k, v]) => [k.toLowerCase(), v]));
    const canonicalCode = typeof p.activityCode === 'string' && /^\d{6}$/.test(p.activityCode) && p.activityCode !== '000000' ? p.activityCode : null;
    const hasCodeFields = ['codigo_act', 'codigo_actividad', 'codigo_clase_actividad', 'codigo_scian', 'clee'].some(k => Object.hasOwn(fields, k));
    const parsedCode = hasCodeFields ? denueActivityCode(original) : canonicalCode;
    const code = parsedCode === '000000' || canonicalCode !== null && parsedCode !== null && canonicalCode !== parsedCode ? null : parsedCode;
    const labels = [p.activityName, fields.nombreact, fields.nombre_act, fields.nom_actividad, fields.clase_actividad, fields.activitydescription, fields.actividad, p.activityDescription, typeof p.activityCode === 'string' && !/^\d+$/.test(p.activityCode) ? p.activityCode : null];
    const label = labels.find(v => typeof v === 'string' && v.trim()) as string | undefined;
    return { record_id: 'denue-row:' + inegiDigest([index, identity]).slice(0, 24), source_identity: identity, strong_identity: !identity.startsWith('denue:derived:'), name: string(p.name, 'Nombre no informado'), activity_code: code, activity_label: label?.trim() ?? (code ? 'SCIAN ' + code : 'Giro no informado'), address: string(p.address, 'Domicilio no informado'), latitude: valid ? p.lat : null, longitude: valid ? p.lng : null, observed_at: typeof p.observedAt === 'string' ? p.observedAt : null, acquired_at: typeof p.acquiredAt === 'string' ? p.acquiredAt : null };
  });
  timestamp(registry.incorporatedAt);
  const result: DenueSourceSnapshot = { schema: 'DENUE_CURATION_SOURCE_V1', project_id: projectId, context_id: ref.contextId, blob_sha256: registry.sha256, geography_fingerprint: registry.geographyFingerprint, radius_meters: registry.radiusMeters, query_references: [...payload.queryReferences], incorporated_at: registry.incorporatedAt, rows, original_count: registry.count, upstream_exclusions: 'UNKNOWN' };
  assertDenueSourceSnapshot(result); return result; // Deliberately before spatial filtering. No raw/legacySource enters this typed view.
}
