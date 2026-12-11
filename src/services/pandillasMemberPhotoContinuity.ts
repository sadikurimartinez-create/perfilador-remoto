import { legacyMemberFingerprint } from '@/modules/pandillas/photo-evidence/identity';
import type { MemberPhotoIdentity } from '@/modules/pandillas/photo-evidence/contracts';
/** Continue an already reviewed binding only across a unique, unchanged identification.
 * No name-only recovery of stale bindings and no change to documentary associations. */
export async function planMemberPhotoContinuity(before: any[], after: any[], identities: MemberPhotoIdentity[], explicit:Array<{previousFingerprint:string;nextFingerprint:string;nextName:string}>=[]) {
  const label = (member: any) => JSON.stringify([member.nombre ?? '', member.alias ?? '', member.curp ?? '']);
  const changes: Array<{identity: MemberPhotoIdentity; fingerprint: string;name?:string}> = [];
  const fingerprints = await Promise.all(before.map(legacyMemberFingerprint));
  for (const identity of identities) {
    if (identity.status !== 'ACTIVE' || !Number.isSafeInteger(identity.version) || identity.version < 1) continue;
    const prior = before.filter((member, index) => member.nombre === identity.legacyMemberName && fingerprints[index] === identity.legacyMemberFingerprint);
    if (prior.length !== 1 || before.filter(member => member.nombre === identity.legacyMemberName).length !== 1) continue;
    const verified=explicit.filter(row=>row.previousFingerprint===identity.legacyMemberFingerprint);
    if(verified.length===1&&after.filter(member=>member.nombre===verified[0].nextName).length===1
      &&identities.filter(row=>row.legacyMemberName===identity.legacyMemberName||row.legacyMemberFingerprint===identity.legacyMemberFingerprint).length===1){changes.push({identity,fingerprint:verified[0].nextFingerprint,name:verified[0].nextName});continue;}
    const key = label(prior[0]);
    if (before.filter(member => label(member) === key).length !== 1) continue;
    const next = after.filter(member => label(member) === key);
    if (next.length !== 1 || after.filter(member => member.nombre === identity.legacyMemberName).length !== 1) continue;
    if (identities.filter(row => row.legacyMemberName === identity.legacyMemberName || row.legacyMemberFingerprint === identity.legacyMemberFingerprint).length !== 1) continue;
    const fingerprint = await legacyMemberFingerprint(next[0]);
    if (fingerprint !== identity.legacyMemberFingerprint) changes.push({identity, fingerprint});
  }
  return changes;
}
