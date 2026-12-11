import 'server-only';
import { createContextualReader, type ContextualReaderDependencies } from './visualCurationRepository';
import { prepareOsintCuration } from '@/utils/osintCuration';
export function createOsintCurationReader(deps: ContextualReaderDependencies) { return createContextualReader('OSINT',deps,prepareOsintCuration); }
