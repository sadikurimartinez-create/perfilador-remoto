import type {InstitutionalActor} from '@/types/institutionalProjectAccess';
export function assertInstitutionalCertificationRole(operation:string,actor:InstitutionalActor){
 if(['CERTIFY','REJECT_CERTIFICATION'].includes(operation)&&!['ADMIN','SUPER_ADMIN'].includes(actor.role))throw Error('REPORT_CERTIFICATION_ROLE_DENIED');
}
