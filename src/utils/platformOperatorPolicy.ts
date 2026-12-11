import type {InstitutionalActor,ProjectAccessAction,ProjectAccessResult} from '@/types/institutionalProjectAccess';
export const PLATFORM_OPERATOR_POLICY='PLATFORM_OPERATOR_ROLE_V1';
export function hasPlatformOperatorRole(actor:Pick<InstitutionalActor,'role'|'institutionalUserId'>):boolean {
 return !!actor.institutionalUserId&&isPlatformOperatorRole(actor.role);
}
export function isPlatformOperatorRole(role:unknown):boolean {
 const raw=process.env.PLATFORM_OPERATOR_ROLES;if(!raw)return false;
 const roles:unknown=JSON.parse(raw);
 if(!Array.isArray(roles)||roles.some(role=>!['USER','ADMIN','SUPER_ADMIN'].includes(role))||new Set(roles).size!==roles.length)throw Error('PLATFORM_OPERATOR_CONFIGURATION_INVALID');
 return roles.includes(role);
}
export function hasPlatformOperation(actor:InstitutionalActor,action:ProjectAccessAction):boolean {
 return ['READ','WRITE','ANALYZE_SCINCE','GENERATE_REPORT'].includes(action)&&hasPlatformOperatorRole(actor);
}
export function isInstitutionalDataGrant(grant:ProjectAccessResult):boolean {
 return grant.allowed&&(grant.authorizationBasis==='EXPLICIT_ACTIVE_ACTION_GRANT'&&grant.policyVersion==='EXPLICIT_ACTION_GRANT_V1'
  ||grant.authorizationBasis==='PLATFORM_OPERATOR_ROLE_GRANT'&&grant.policyVersion===PLATFORM_OPERATOR_POLICY);
}
