/** Inactive READ-only composition. All ports are explicit; no SDK, credentials,
 * routes or default clients. A real host still needs separately authorized ports.
 */
import {createOrganizationLayoutOrdinarySelection, OrdinarySelectionRejection, type OrdinarySelectionDependencies} from './organizationLayoutOrdinarySelection';
import {createOrganizationLayoutMasterR4Snapshot, MasterR4SnapshotRejection, type MasterR4SnapshotDependencies} from './organizationLayoutMasterR4Snapshot';
import {createOrganizationLayoutInstitutionalReadProvider, type VerifiedOrganizationSnapshot} from './organizationLayoutInstitutionalReadProvider';
import {createOrganizationLayoutFirestoreHost, type LayoutFirestorePort} from '../modules/pandillas/organizationLayoutFirestoreAdapter';
import {createOrganizationLayoutTransactionAdapter} from '../modules/pandillas/organizationLayoutTransactionAdapter';
import {createOrganizationLayoutFirestoreSdkCodec, type OrganizationSdkTimestampReader} from '../modules/pandillas/organizationLayoutFirestoreSdkCodec';
import {isOrganizationDesignId, type OrganizationPersistenceContext, type OrganizationErrorCode} from '../modules/pandillas/organizationLayoutPersistenceContract';
import type {SimulatedSelection} from '../modules/pandillas/organizationLayoutSimulationService';

export interface OrganizationLayoutReadHostDependencies extends OrdinarySelectionDependencies {
  readConsistent: MasterR4SnapshotDependencies['readConsistent'];
  firestore: LayoutFirestorePort;
  timestamps: OrganizationSdkTimestampReader;
  digest: (canonical: string) => string;
}
const unavailable = (): never => {throw new Error('DEPENDENCY_UNAVAILABLE');};
/** Own data properties only: bootstrap may choose a path, never authenticate scope. */
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return unavailable();
  for (const key of Reflect.ownKeys(value)) {
    const d = Object.getOwnPropertyDescriptor(value, key)!;
    if (typeof key !== 'string' || !d.enumerable || !('value' in d)) return unavailable();
  }
  return value as Record<string, unknown>;
}

export function createOrganizationLayoutReadHost(deps: OrganizationLayoutReadHostDependencies) {
  const selection = createOrganizationLayoutOrdinarySelection(deps);
  const codec = createOrganizationLayoutFirestoreSdkCodec(deps.timestamps);
  if (typeof deps.readConsistent !== 'function' || typeof deps.digest !== 'function'
    || typeof deps.firestore?.doc !== 'function' || typeof deps.firestore?.runTransaction !== 'function') unavailable();
  return {
    async load(session: unknown, reference: SimulatedSelection) {
      // Operation-local state; concurrent tabs/callers never share a snapshot.
      let checked: VerifiedOrganizationSnapshot | undefined, rejection: OrganizationErrorCode | undefined;
      const preserve = async <T>(work: () => Promise<T>): Promise<T> => {
        try {return await work();} catch (error) {
          if (error instanceof OrdinarySelectionRejection || error instanceof MasterR4SnapshotRejection) rejection = error.code;
          throw error;
        }
      };
      const resolve = (token: unknown, ref: SimulatedSelection) => preserve(() => selection(token, ref));
      const snapshot = createOrganizationLayoutMasterR4Snapshot({readConsistent: deps.readConsistent, now: deps.now,
        isCurrent: async expected => {
          const current = await resolve(session, reference);
          return Object.keys(expected).every(key => current[key as keyof typeof current] === expected[key as keyof typeof expected]);
        }});
      const provider = createOrganizationLayoutInstitutionalReadProvider({identity: deps.identity, authorize: deps.authorize,
        selection: resolve, snapshot: async selected => {checked = await preserve(() => snapshot(selected)); return checked;},
        digest: deps.digest, now: deps.now,
        readLayout: async scope => {
          if (!checked || scope.gangId !== checked.gangId || scope.custodyProjectId !== checked.custodyProjectId) return unavailable();
          const {expectedMemberIds: _, ...current} = checked;
          // Bootstrap canonical IDs and the actual stored revision within the SAME
          // READ_ONLY view used by the existing adapter. No candidate UUID invented.
          return deps.firestore.runTransaction(async raw => {
            const bindingPath = `projects/${scope.custodyProjectId}/pandillasOrganizationLayoutBindings/${scope.gangId}`;
            const b = await raw.get(deps.firestore.doc(bindingPath));
            if (b.id !== scope.gangId || typeof b.exists !== 'boolean') return unavailable();
            if (!b.exists) return {binding: null, envelope: null, versions: [], markers: [], audits: []};
            const binding = record(b.data());
            if (!isOrganizationDesignId(binding.designId) || binding.gangId !== scope.gangId || binding.custodyProjectId !== scope.custodyProjectId) return unavailable();
            const designId = binding.designId;
            const principalPath = `projects/${scope.custodyProjectId}/pandillasOrganizationLayouts/${designId}`;
            const p = await raw.get(deps.firestore.doc(principalPath));
            if (p.id !== designId || p.exists !== true) return unavailable();
            const principal = record(p.data());
            if (!Number.isSafeInteger(principal.revision) || (principal.revision as number) < 1) return unavailable();
            const context: OrganizationPersistenceContext = {...current, designId, currentRevision: principal.revision as number};
            const decodedBinding = codec.decodeSnapshot(bindingPath, {id: b.id, exists: b.exists, data: () => binding}, context);
            const decodedPrincipal = codec.decodeSnapshot(principalPath, {id: p.id, exists: p.exists, data: () => principal}, context);
            const cache = new Map<string, Readonly<Record<string, unknown>> | null>([[bindingPath, decodedBinding], [principalPath, decodedPrincipal]]);
            const bridge: LayoutFirestorePort = {doc: path => ({path}), runTransaction: async (work, options) => {
              if (options.readOnly !== true) return unavailable();
              return work({get: async ref => {
                if (!cache.has(ref.path)) cache.set(ref.path, codec.decodeSnapshot(ref.path, await raw.get(deps.firestore.doc(ref.path)), context));
                const data = cache.get(ref.path)!;
                return {id: ref.path.split('/').at(-1)!, exists: data !== null, data: () => data};
              }, create: unavailable, set: unavailable});
            }};
            const adapter = createOrganizationLayoutTransactionAdapter(createOrganizationLayoutFirestoreHost(bridge, {scope, candidateDesignId: designId, context: current}));
            const state = await adapter.read(scope);
            // Structural audit/marker integrity is required EVEN when the current
            // MASTER/R4 differs and the LOAD motor will choose INCOMPATIBLE.
            codec.validateCommit({binding: decodedBinding, principal: state.envelope, version: state.versions[0], marker: state.markers[0], audit: state.audits[0]}, context);
            return state;
          }, {readOnly: true});
        }});
      const result = await provider.load(session, reference);
      return !result.outcome.ok && rejection ? {outcome: {ok: false as const, code: rejection}} : result;
    },
  };
}
