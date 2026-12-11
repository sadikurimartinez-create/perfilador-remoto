import 'server-only';
import type { ScinceMaterializationRepository } from '@/lib/scinceObservationRepository';
import type { MaterializedScinceContext, ScinceCompactSnapshotV2 } from '@/types/scinceCompactSnapshot';
import { resolveScinceDocumentPublication, type ScincePersistedDocumentSource } from './scinceDocumentPublicationService';
import { materializeScinceContext } from './scinceContextMaterializationService';
import { isScinceCompactSnapshotV2 } from '@/utils/scinceCompactSnapshot';
import { readScinceCanonicalGeography } from '@/utils/scinceQueryGeometry';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import type { ScinceNormalizationRelease } from '@/types/scinceCatalog';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';

export type ScinceCurationPorts = {
  authorize: typeof authorizeInstitutionalProjectAccess;
  readProject: (projectId: string) => Promise<ScincePersistedDocumentSource | null>;
  readRelease: (datasetId: string) => Promise<ScinceNormalizationRelease | null>;
  observations: ScinceMaterializationRepository;
};
/** Reuses both existing publication admission and its unique materializer. No default connection. */
export async function readScinceCurationSource(t: IntelligenceTasking, session: unknown, ports: ScinceCurationPorts): Promise<{ snapshot: ScinceCompactSnapshotV2; context: MaterializedScinceContext }> {
  const grant = await ports.authorize({ projectId: t.project_id, sessionToken: session, action: 'GENERATE_REPORT' });
  if (!grant.allowed) throw Error('SCINCE_CURATION_ACCESS_DENIED');
  let loaded: ScincePersistedDocumentSource | null = null;
  let transient: MaterializedScinceContext | null = null;
  const result = await resolveScinceDocumentPublication({ projectId: t.project_id, sessionToken: session, reportGeography: readScinceCanonicalGeography(grant.project.canonicalGeography) }, {
    authorize: ports.authorize,
    readProject: async id => { loaded = structuredClone(await ports.readProject(id)); return loaded; },
    readRelease: ports.readRelease,
    materialize: async (snapshot, purpose, access) => {
      const materialized = await materializeScinceContext(snapshot, purpose, access, ports.observations);
      if (materialized.materialization === 'PASS') transient = materialized.context;
      return materialized;
    },
  });
  const snapshot: unknown = (loaded as ScincePersistedDocumentSource | null)?.iaAnalysis?.scinceCanonicalSnapshot;
  if (result.publicationStatus !== 'PUBLISHABLE' || !transient || !isScinceCompactSnapshotV2(snapshot)) throw Error('SCINCE_CURATION_SOURCE_UNAVAILABLE');
  if (snapshot.projectBinding.projectId !== t.project_id || snapshot.geographyBinding.geographyId !== t.bindings.geography_id) throw Error('SCINCE_CURATION_BINDING_CHANGED');
  return { snapshot: structuredClone(snapshot), context: transient }; // transient must never enter persistence/JSON.
}
