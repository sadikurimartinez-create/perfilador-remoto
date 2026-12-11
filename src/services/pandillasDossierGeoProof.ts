import 'server-only';
import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { validatePrivateScope, validatePrivateGeography, type PrivateScope, type PrivateCandidate } from '@/modules/pandillas/dossierPrivateValidation';
import { photoId } from '@/modules/pandillas/photo-evidence/storagePaths';
import type { GoogleAddressInput } from '@/lib/providers/googleProvider';

const PURPOSE = 'PANDILLAS_PRIVATE_DOSSIER_GEOGRAPHIC_PROPOSAL_V1';
const MAX_BYTES = 16384;
export interface GeoProofContent {
  actorInstitutionalUserId: string; scope: PrivateScope; identityVersion: number;
  masterVersion: { strategy: 'LEGACY_UPDATED_AT'; updatedAt: number | null };
  privateRevision: number | null; address: GoogleAddressInput; normalizedAddress: GoogleAddressInput;
  normalizationVersion: string; territory: { municipalityCode: string; cvegeo: string; provenance: 'UNACCREDITED' };
  candidate: PrivateCandidate;
}
export type GeoProofVerification = { valid: true; proposalId: string; issuedAt: number; expiresAt: number;
  permissionsGranted: false; residenceAccredited: false; institutionalEligibility: 'BLOCKED' }
  | { valid: false; code: 'GEO_PROOF_REJECTED' };
function reject(): never { throw new Error('GEO_PROOF_REJECTED'); }
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const time = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
function exact(v: unknown, keys: string[]): v is Record<string, any> {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && Object.keys(v).every(k => keys.includes(k));
}
function canonical(v: any): any {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]));
  return v;
}
function encoded(v: unknown): string { return JSON.stringify(canonical(v)); }
function checkedContent(v: unknown): asserts v is GeoProofContent {
  if (!exact(v, ['actorInstitutionalUserId','scope','identityVersion','masterVersion','privateRevision','address','normalizedAddress','normalizationVersion','territory','candidate'])) reject();
  photoId(v.actorInstitutionalUserId); photoId(v.normalizationVersion);
  if (!validatePrivateScope(v.scope).structurallyValid || !positive(v.identityVersion)
    || !(v.privateRevision === null || positive(v.privateRevision))
    || !exact(v.masterVersion,['strategy','updatedAt']) || v.masterVersion.strategy !== 'LEGACY_UPDATED_AT'
    || !(v.masterVersion.updatedAt === null || time(v.masterVersion.updatedAt))) reject();
  const addressKeys = ['municipality','neighborhood','street','exteriorNumber'];
  for (const a of [v.address,v.normalizedAddress]) {
    if (!exact(a,addressKeys) || addressKeys.some(k => typeof a[k] !== 'string' || !a[k].trim() || a[k].length > 250 || /[\x00-\x1f\x7f]/.test(a[k]))) reject();
  }
  if (!exact(v.territory,['municipalityCode','cvegeo','provenance']) || v.territory.provenance !== 'UNACCREDITED'
    || typeof v.territory.municipalityCode !== 'string' || !/^(00[1-9]|01[01])$/.test(v.territory.municipalityCode)
    || typeof v.territory.cvegeo !== 'string' || !/^01\d{11}$/.test(v.territory.cvegeo)
    || v.territory.cvegeo.slice(2,5) !== v.territory.municipalityCode) reject();
  if (!validatePrivateGeography({ address:v.address, locationStatus:'PROPOSED',candidate:v.candidate,visualReview:null,invalidation:null }).structurallyValid) reject();
  if (Buffer.byteLength(encoded(v),'utf8') > MAX_BYTES / 2) reject();
}
function segment(value: unknown, size?: number): Buffer {
  if (typeof value !== 'string' || !value || !/^[A-Za-z0-9_-]+$/.test(value) || value.length > MAX_BYTES) reject();
  const bytes = Buffer.from(value,'base64url');
  if (bytes.toString('base64url') !== value || size !== undefined && bytes.length !== size) reject();
  return bytes;
}
/** Isolated prototype. All context must be reconstructed by trusted server callers.
 * No session authentication, provider verification, grants, consumption or persistence.
 * Keys are explicit ephemeral test dependencies, never loaded from environment.
 */
export function createDossierGeoProofPrototype(options: {
  encryptionKey: Buffer; sessionBindingKey: Buffer; keyId: string; maxAgeMs: number; now: () => number;
}) {
  try {
    if (!Buffer.isBuffer(options.encryptionKey) || options.encryptionKey.length !== 32
      || !Buffer.isBuffer(options.sessionBindingKey) || options.sessionBindingKey.length !== 32
      || timingSafeEqual(options.encryptionKey,options.sessionBindingKey) || !positive(options.maxAgeMs)
      || typeof options.now !== 'function') reject();
    photoId(options.keyId);
  } catch { reject(); }
  const key = Buffer.from(options.encryptionKey), bindingKey = Buffer.from(options.sessionBindingKey);
  const keyId = options.keyId, maxAgeMs = options.maxAgeMs, now = options.now;
  const header = Buffer.from(JSON.stringify({version:1,keyId,purpose:PURPOSE}),'utf8');
  // Fail closed on a collision/capacity. Cross-process key/nonce governance remains unimplemented.
  const usedNonces = new Set<string>();
  const bind = (session: string) => {
    if (typeof session !== 'string' || !session || session.length > 8192) reject();
    return createHmac('sha256',bindingKey).update(`${PURPOSE}:SESSION\0`).update(session).digest();
  };
  return {
    emit(content: GeoProofContent, serverSession: string, sessionExpiresAt: number): { proof: string; proposalId: string } {
      try {
        checkedContent(content); const issuedAt = now();
        if (!time(issuedAt) || !time(sessionExpiresAt) || sessionExpiresAt <= issuedAt || !Number.isSafeInteger(issuedAt + maxAgeMs)) reject();
        const expiresAt = Math.min(issuedAt + maxAgeMs,sessionExpiresAt), proposalId = randomUUID();
        const plaintext = Buffer.from(encoded({content,sessionBinding:bind(serverSession).toString('base64url'),proposalId,issuedAt,expiresAt}),'utf8');
        const nonce = randomBytes(12), nonceId = nonce.toString('base64url');
        if (usedNonces.size >= 10000 || usedNonces.has(nonceId)) reject();
        usedNonces.add(nonceId);
        const cipher = createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16}); cipher.setAAD(header);
        const ciphertext = Buffer.concat([cipher.update(plaintext),cipher.final()]);
        return {proof:[header,nonce,ciphertext,cipher.getAuthTag()].map(b => b.toString('base64url')).join('.'),proposalId};
      } catch { return reject(); }
    },
    verify(proof: unknown, expectedServerContent: GeoProofContent, serverSession: string, sessionExpiresAt: number): GeoProofVerification {
      try {
        checkedContent(expectedServerContent);
        if (typeof proof !== 'string' || proof.length > MAX_BYTES) reject();
        const parts = proof.split('.'); if (parts.length !== 4) reject();
        const suppliedHeader = segment(parts[0]), nonce = segment(parts[1],12), ciphertext = segment(parts[2]), tag = segment(parts[3],16);
        if (!suppliedHeader.equals(header)) reject();
        const decipher = createDecipheriv('aes-256-gcm',key,nonce,{authTagLength:16}); decipher.setAAD(suppliedHeader); decipher.setAuthTag(tag);
        const plain = Buffer.concat([decipher.update(ciphertext),decipher.final()]);
        const payload: unknown = JSON.parse(plain.toString('utf8'));
        if (!exact(payload,['content','sessionBinding','proposalId','issuedAt','expiresAt'])) reject();
        checkedContent(payload.content); photoId(payload.proposalId);
        const clock = now();
        if (!time(clock) || !time(payload.issuedAt) || !time(payload.expiresAt) || !time(sessionExpiresAt)
          || payload.issuedAt > clock || payload.expiresAt <= clock || payload.expiresAt <= payload.issuedAt
          || payload.expiresAt - payload.issuedAt > maxAgeMs || payload.expiresAt > sessionExpiresAt) reject();
        const session = segment(payload.sessionBinding,32);
        if (!timingSafeEqual(session,bind(serverSession)) || encoded(payload.content) !== encoded(expectedServerContent)) reject();
        return {valid:true,proposalId:payload.proposalId,issuedAt:payload.issuedAt,expiresAt:payload.expiresAt,
          permissionsGranted:false,residenceAccredited:false,institutionalEligibility:'BLOCKED'};
      } catch { return {valid:false,code:'GEO_PROOF_REJECTED'}; }
    },
  };
}
