import {cookies} from 'next/headers';
import {analysisOwner,analysisFailure,reply,requireSameOrigin,readAnalysisJson} from '@/modules/incidence-analysis/http';
import {createSharedStatisticalContextService} from '@/services/sharedStatisticalContextService';
import {AnalysisError} from '@/modules/incidence-analysis/model';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
export async function POST(request:Request){try{requireSameOrigin(request);const owner=await analysisOwner();const data=await createSharedStatisticalContextService().query((await cookies()).get('ceipol_session')?.value,await readAnalysisJson(request));if(owner!==await analysisOwner())throw new AnalysisError('STATISTICAL_CONTEXT_DENIED',403);return reply(data);}catch(e){return analysisFailure(e);}}
