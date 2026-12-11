import { analysisOwner, analysisFailure, reply } from '@/modules/incidence-analysis/http';
import { listSharedStatisticalSources } from '@/services/sharedStatisticalCorpusService';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){try{await analysisOwner();return reply({sources:await listSharedStatisticalSources('INCIDENCIA')});}catch(e){return analysisFailure(e);}}
