import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { projectTaskingToWa } from './intelligenceTasking';
import { buildWa5Tasking, parseWa5Response, type Wa5Result } from '@/services/wa5Client';

export function institutionalWaWireTasking(t: IntelligenceTasking) {
  // Reuse the strict existing projection/normalizer; never clip IDs or add fields to the wire.
  return buildWa5Tasking(projectTaskingToWa(t));
}
export function validatedWaDual(result: Extract<Wa5Result, {status:'AVAILABLE'}>, t: IntelligenceTasking) {
  return parseWa5Response({doc_a:result.docA,doc_b:result.technicalAnnex},institutionalWaWireTasking(t));
}
export function assertInstitutionalBundleDiscriminator(value: {schema: string}) {
  if (value.schema !== 'CLEAN_ANALYTICAL_BUNDLE_PROFILE_V1') throw Error('MULTISOURCE_LEGACY_PARTIAL_BUNDLE_REJECTED');
}
