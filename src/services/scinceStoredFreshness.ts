import 'server-only';
import {getCurrentScinceRelease} from '@/lib/scinceObservationRepository';
import {scinceRadiusConfigurationMatches} from '@/lib/scinceRadiusConfiguration';
import {isScinceCompactSnapshotV2} from '@/utils/scinceCompactSnapshot';
import {readScinceCanonicalGeography} from '@/utils/scinceQueryGeometry';
import {evaluateScinceSnapshotFreshness,isValidScinceCanonicalSnapshot} from '@/utils/scinceCanonicalSnapshot';
import type {CanonicalProjectGeography} from '@/utils/canonicalProjectGeography';
import type {ScinceSnapshotFreshnessResult} from '@/types/scinceCanonicalSnapshot';

/** Internal read-only evaluator. The caller must authorize access first.
 * Also used by explicit server-identity release QA, which is not a user grant.
 * Always checks the real catalogue; repository failure never becomes CURRENT. */
export async function evaluateStoredScinceFreshness(projectId:string,project:any,snapshot:unknown,
 localCanonicalGeography?:CanonicalProjectGeography|null):Promise<ScinceSnapshotFreshnessResult>{
 const compact=isScinceCompactSnapshotV2(snapshot)?snapshot:null;
 const datasetId=compact?compact.datasetIdentity.datasetId:isValidScinceCanonicalSnapshot(snapshot)?snapshot.dataset.datasetId:null;
 const release=datasetId?await getCurrentScinceRelease(datasetId):undefined;
 const freshness=evaluateScinceSnapshotFreshness({snapshot,currentNormalizationRelease:release,
  expectedProjectId:projectId,currentCanonicalGeography:readScinceCanonicalGeography(project.canonicalGeography)});
 if(freshness.territorialFreshness!=='CURRENT')return freshness;
 const configuration=compact?.analysisArea.configuration??(snapshot as any)?.multiunit?.scinceAnalysisArea?.configuration;
 if(configuration&&!scinceRadiusConfigurationMatches(configuration,project))
  return {...freshness,territorialFreshness:'STALE',reason:'SCINCE_RADIUS_CONFIGURATION_CHANGED'};
 // Pending local changes can only lower a successful persisted check.
 return localCanonicalGeography===undefined?freshness:evaluateScinceSnapshotFreshness({snapshot,
  expectedProjectId:projectId,currentNormalizationRelease:release,currentCanonicalGeography:localCanonicalGeography});
}
