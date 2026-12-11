import type {GangMember} from './pandillas.mapper';
import {legacyMemberFingerprint} from './photo-evidence/identity';
import {validateOrganizationR4Batch} from './organizationR4BatchValidation';

/** Structural projection ONLY of an authorized server response. Not an identity
 * issuer or authorization boundary. Missing institutional versions fail closed.
 */
export async function bindInstitutionalOrganizationMembers(
  members: readonly GangMember[],
  expected: {gangId: string; custodyProjectId: string; masterUpdatedAt: number},
  response: any,
  now = Date.now(),
): Promise<ReadonlyMap<GangMember, string> | undefined> {
  if (!response || response.gangId !== expected.gangId || response.projectId !== expected.custodyProjectId
    || response.masterUpdatedAt !== expected.masterUpdatedAt || !Number.isFinite(response.expiresAt)
    || response.expiresAt <= now || !Array.isArray(response.items) || response.items.length !== members.length
    || new Set(members).size !== members.length) return undefined;
  const fingerprints = await Promise.all(members.map(legacyMemberFingerprint));
  if (new Set(fingerprints).size !== members.length) return undefined;
  const rows = fingerprints.map(fingerprint => {
    const matches = response.items.filter((row: any) => row.memberFingerprint === fingerprint);
    return matches.length === 1 ? matches[0] : null;
  });
  if (rows.some(row => !row || !row.memberId)) return undefined;
  const checked = validateOrganizationR4Batch({...expected, expectedMemberIdentityIds: rows.map(row => row.memberId)},
    rows.map(row => ({memberIdentityId: row.memberId, identityVersion: row.identityVersion,
      gangId: response.gangId, custodyProjectId: response.projectId, masterUpdatedAt: response.masterUpdatedAt})));
  if (!checked.valid) return undefined;
  return new Map(members.map((member, index) => [member, checked.identities[index].memberIdentityId]));
}
