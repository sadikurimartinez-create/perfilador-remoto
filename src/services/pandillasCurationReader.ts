import 'server-only';
import { createContextualReader, type ContextualReaderDependencies } from './visualCurationRepository';
import { preparePandillasCuration } from '@/utils/pandillasCuration';
export function createPandillasCurationReader(deps: ContextualReaderDependencies) { return createContextualReader('PANDILLAS',deps,preparePandillasCuration); }
