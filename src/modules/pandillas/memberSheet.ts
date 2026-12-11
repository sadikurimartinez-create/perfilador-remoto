import type {MemberDossierView} from './memberDossierView';
import {ACCESS_CLASSIFICATIONS,accessClassification} from '@/utils/documentGovernance';
import {classificationReason} from '@/utils/documentClassificationReview';
export {ACCESS_CLASSIFICATIONS};
export type MemberSheetImage={id:string;label:string;sha256:string;mime:string;width:number;height:number;data:Uint8Array;certified:boolean};
export type MemberSheetSource={gangId:string;projectId:string;memberKey:string;actorId:string;view:MemberDossierView;images:MemberSheetImage[];fingerprint:string;manifest:unknown};
export function memberSheetProposal(raw:unknown){const row=raw as any;return {classification:accessClassification(row?.classification),reason:classificationReason(row?.reason)};}
export function memberSheetDecision(proposal:ReturnType<typeof memberSheetProposal>,classification:unknown,reason:unknown){const finalClassification=accessClassification(classification),changed=finalClassification!==proposal.classification;return {classification:finalClassification,reason:changed?classificationReason(reason):proposal.reason,mode:changed?'RECLASSIFY' as const:'ACCEPT' as const};}
