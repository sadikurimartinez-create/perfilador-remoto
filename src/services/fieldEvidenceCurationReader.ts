import 'server-only';
import { createContextualReader, type ContextualReaderDependencies } from './visualCurationRepository';
import { prepareVisualCuration } from '@/utils/visualEvidenceCuration';
export function createFieldEvidenceCurationReader(deps: ContextualReaderDependencies) { return createContextualReader('FIELD',deps,prepareVisualCuration); }
