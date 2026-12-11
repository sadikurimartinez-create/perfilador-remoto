import {analysisOwner,analysisFailure,reply} from '@/modules/incidence-analysis/http';
import {listSharedStatisticalSources,type StatisticalConsumer} from '@/services/sharedStatisticalCorpusService';
import {AnalysisError} from '@/modules/incidence-analysis/model';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){try{await analysisOwner();const consumer=new URL(request.url).searchParams.get('consumer') as StatisticalConsumer;
  if(!['PERFILADOR','PANDILLAS','INCIDENCIA','INUNDACIONES','GEOINT_8'].includes(consumer))throw new AnalysisError('STATISTICAL_CONTEXT_INVALID');
  return reply({sources:await listSharedStatisticalSources(consumer)});
}catch(e){return analysisFailure(e);}}
