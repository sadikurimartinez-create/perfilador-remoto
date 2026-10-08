import type { GoogleAddressInput, GoogleAddressCandidate } from '@/lib/providers/googleProvider';

/** Private, synthetic-only contract. memberIdentityId must be bound to R4 by server;
 * legacy records without that binding remain unchanged. Never feed collective GIS. */
export interface DossierPrivateAddress {
  schemaVersion: 1;
  memberIdentityId: string;
  revision: number;
  address: GoogleAddressInput;
  location: {
    latitude: number; longitude: number; precision: GoogleAddressCandidate['precision'];
    providerPlaceId: string; confirmedAt: string; validity: 'CURRENT' | 'INVALIDATED';
  } | null;
  history: { event: 'CONFIRM' | 'INVALIDATE'; at: string; address: GoogleAddressInput;
    location: NonNullable<DossierPrivateAddress['location']> }[];
}

/** Test repository supplies identity, time and expected revision, never a client approval. */
export function reviseSyntheticPrivateAddress(previous: DossierPrivateAddress | undefined,
  memberIdentityId: string, expectedRevision: number, address: GoogleAddressInput,
  candidate: GoogleAddressCandidate | null, at: string): DossierPrivateAddress {
  if (!memberIdentityId.trim() || (previous && previous.memberIdentityId !== memberIdentityId)) throw new Error('MEMBER_IDENTITY_REQUIRED');
  if ((previous?.revision ?? 0) !== expectedRevision) throw new Error('PRIVATE_ADDRESS_CONFLICT');
  if (!Number.isFinite(Date.parse(at)) || Object.values(address).some(v => typeof v !== 'string')) throw new Error('INVALID_PRIVATE_ADDRESS');
  if (candidate && (!candidate.placeId.trim() || !Number.isFinite(candidate.latitude) || Math.abs(candidate.latitude)>90
    || !Number.isFinite(candidate.longitude) || Math.abs(candidate.longitude)>180
    || !['ROOFTOP','RANGE_INTERPOLATED','GEOMETRIC_CENTER','APPROXIMATE','UNKNOWN'].includes(candidate.precision)
    || Object.values(address).some(v=>!v.trim()))) throw new Error('INVALID_PRIVATE_LOCATION');
  const changed = previous && (Object.keys(address) as (keyof GoogleAddressInput)[]).some(k=>previous.address[k]!==address[k]);
  const history = structuredClone(previous?.history ?? []);
  let location = structuredClone(previous?.location ?? null);
  if (changed && location?.validity === 'CURRENT') {
    location.validity = 'INVALIDATED';
    history.push({event:'INVALIDATE',at,address:structuredClone(previous!.address),location:structuredClone(location)});
  }
  if (candidate) {
    location={latitude:candidate.latitude,longitude:candidate.longitude,precision:candidate.precision,
      providerPlaceId:candidate.placeId,confirmedAt:at,validity:'CURRENT'};
    history.push({event:'CONFIRM',at,address:structuredClone(address),location:structuredClone(location)});
  }
  return {schemaVersion:1,memberIdentityId,revision:expectedRevision+1,address:structuredClone(address),location,history};
}

/** General consumers receive a copy with the private block removed at every level. */
export function excludePrivateDossierData<T>(value: T): T {
  if (Array.isArray(value)) return value.map(item => excludePrivateDossierData(item)) as T;
  if (!value || typeof value !== 'object') return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && prototype.constructor?.name !== 'Object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'domicilioPrivado')
    .map(([key, item]) => [key, excludePrivateDossierData(item)])) as T;
}

export function assertPrivateDossierWriteBlocked(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  if (Object.prototype.hasOwnProperty.call(value, 'domicilioPrivado')) throw new Error('PRIVATE_DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
  for (const item of Object.values(value)) assertPrivateDossierWriteBlocked(item);
}

/** In-memory test repository only: no institutional client, credentials or network.
 * The host fixture assigns the stable identity; callers cannot replace it on save.
 */
export function createSyntheticPrivateDossierRepository() {
  const records = new Map<string, import('./pandillas.mapper').GangMember>();
  return {
    save(memberIdentityId: string, expectedRevision: number, member: import('./pandillas.mapper').GangMember, authorized: boolean) {
      if (!authorized) throw new Error('PRIVATE_DOSSIER_ACCESS_DENIED');
      const block = member.domicilioPrivado;
      if (!memberIdentityId.trim() || !block || block.memberIdentityId !== memberIdentityId) throw new Error('MEMBER_IDENTITY_REQUIRED');
      const current = records.get(memberIdentityId)?.domicilioPrivado;
      if ((current?.revision ?? 0) !== expectedRevision || block.revision !== expectedRevision + 1) throw new Error('PRIVATE_ADDRESS_CONFLICT');
      records.set(memberIdentityId, structuredClone(member));
      return structuredClone(records.get(memberIdentityId)!);
    },
    load(memberIdentityId: string, authorized: boolean) {
      if (!authorized) throw new Error('PRIVATE_DOSSIER_ACCESS_DENIED');
      const record = records.get(memberIdentityId);
      return record ? structuredClone(record) : null;
    }
  };
}
