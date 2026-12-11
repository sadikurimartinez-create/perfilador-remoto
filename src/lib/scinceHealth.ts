import 'server-only';
import {inspectInegiTerritorialReadiness} from './inegiTerritorialResolver';
import {queryScinceCircle} from './scinceCircleQuery';

/** Public-coordinate smoke test only. Never saves or approves census data for a dossier. */
export async function probeScince() {
  const readiness=await inspectInegiTerritorialReadiness();
  if(!readiness.ready)return {available:false,code:'SCINCE_DATASET_NOT_READY',units:0};
  const result=await queryScinceCircle(21.8818,-102.2915,200,'provider-connection-probe');
  const units=result.circle?.unitCount??0;
  return {available:result.exito&&units>0,units,
    ...(!result.exito?{code:result.error||'SCINCE_DATA_UNAVAILABLE'}:units===0?{code:'SCINCE_NO_OBSERVATIONS'}:{})};
}
