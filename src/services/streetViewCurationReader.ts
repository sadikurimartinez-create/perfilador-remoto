import 'server-only';
import { createContextualReader, type ContextualReaderDependencies } from './visualCurationRepository';
import { prepareVisualCuration } from '@/utils/visualEvidenceCuration';
export function createStreetViewCurationReader(deps: ContextualReaderDependencies) { return createContextualReader('STREET_VIEW',deps,prepareVisualCuration); }
