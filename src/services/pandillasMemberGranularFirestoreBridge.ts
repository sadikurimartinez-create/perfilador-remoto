import type { Firestore, DocumentReference } from 'firebase-admin/firestore';
import { MemberGranularError } from './pandillasMemberGranularCore';
import { createMemberGranularTransactionPort, type MemberTransactionDependencies,
  type MemberTransactionDriver } from './pandillasMemberGranularTransactionPort';

/** SDK types are reused; runtime SDK/client initialization is intentionally absent. */
export type MemberFirestoreBridgeDependencies = Omit<MemberTransactionDependencies, 'driver'> & {
  backend: { mode: 'FIRESTORE_TEST_DOUBLE'; client: Pick<Firestore, 'doc' | 'runTransaction'> & { readonly projectId: string } };
};
function reject(code: string): never { throw new MemberGranularError(code); }
const TEST_PROJECT = 'demo-pandillas-p36';
function path(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !value.startsWith('synthetic-member-transactions/')
    || value.split('/').length % 2 !== 0 || value.split('/').some(p => !/^[A-Za-z0-9_-]+$/.test(p))) reject('FIRESTORE_REFERENCE_REJECTED');
}
/** New bridge has no LIVE mode and rejects ordinary collection paths. */
export function createMemberGranularFirestoreBridge(deps?: MemberFirestoreBridgeDependencies) {
  const driver: MemberTransactionDriver = {
    environment: 'SYNTHETIC_ONLY',
    async runTransaction(inspect, options) {
      const backend = deps?.backend, client = backend?.client;
      if (!backend || backend.mode !== 'FIRESTORE_TEST_DOUBLE' || !client || client.projectId !== TEST_PROJECT
        || typeof client.doc !== 'function' || typeof client.runTransaction !== 'function') reject('FIRESTORE_BRIDGE_DISABLED');
      if (options.maxAttempts !== 1) reject('FIRESTORE_RETRY_REJECTED');
      // Promise only resolves after the SDK-shaped driver commits; exceptions remain uncertain in P34.
      return client.runTransaction(async tx => {
        if (!tx || ['get','update','create'].some(k => typeof (tx as unknown as Record<string, unknown>)[k] !== 'function')) reject('FIRESTORE_DRIVER_INCOMPLETE');
        let writing = false;
        const references = new Map<string, DocumentReference>();
        const document = (source: Readonly<{path:string}>) => {
          path(source?.path);
          if (!references.has(source.path)) {
            const reference = client.doc(source.path);
            if (!reference || reference.path !== source.path || reference.firestore !== (client as object)) reject('FIRESTORE_REFERENCE_MISMATCH');
            references.set(source.path, reference);
          }
          return references.get(source.path)!;
        };
        return inspect({
          get: async source => {
            if (writing) reject('FIRESTORE_READ_AFTER_WRITE');
            const snapshot = await tx.get(document(source));
            if (!snapshot || typeof snapshot.exists !== 'boolean' || typeof snapshot.data !== 'function') reject('FIRESTORE_SNAPSHOT_INVALID');
            return { exists:snapshot.exists, data:()=>snapshot.data() };
          },
          update: (source, fields) => {
            const reference = document(source);
            if (Object.keys(fields).sort().join(',') !== 'integrantes,updatedAt' || !Array.isArray(fields.integrantes)
              || !Number.isFinite(fields.updatedAt)) reject('FIRESTORE_UPDATE_FIELDS_REJECTED');
            writing = true; tx.update(reference, fields);
          },
          create: (source, receipt) => {
            if (receipt?.environment !== 'SYNTHETIC_ONLY' || receipt.schema !== 'PANDILLAS_MEMBER_RECEIPT_V1') reject('FIRESTORE_RECEIPT_REJECTED');
            const reference = document(source); writing = true;
            tx.create(reference, receipt); // create-only; never set/merge an earlier receipt.
          },
        });
      }, {maxAttempts:1});
    },
  };
  // P35 remains responsible for preauthorization, CAS/digest, scope, R4 and atomic receipts.
  const port = createMemberGranularTransactionPort(deps ? { ...deps, driver } : undefined);
  return Object.freeze({ activation:'DISABLED' as const, runAtomic:port.runAtomic });
}
