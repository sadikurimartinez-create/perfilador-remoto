import 'server-only';
import {createHash} from 'crypto';
import {formulateHumanHypothesis,type CanonicalProjectHypothesis} from '@/utils/hypothesisGovernance';
import {parseReportDraftView,reportContextId,reportDraftFieldsKey,type ReportDraftView} from '@/modules/pandillas/pandillasReportDraftContract';

const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export interface ReportHypothesisRecord {
 schemaVersion:'PANDILLAS_HUMAN_HYPOTHESIS_V1';
 projectId:string;draftVersion:number;actorId:string;snapshotHash:string;
 canonicalHypothesis:CanonicalProjectHypothesis;
 factualValidationPerformed:false;publicationAllowed:false;
}
/** Internal record construction only. The calling service must authorize the actor,
 * obtain the current owned draft and record an explicit human action before saving.
 * A record is scoped to one draft snapshot; it never updates the project hypothesis. */
export function buildReportHypothesisRecord(draft:ReportDraftView,actorId:string,createdAt:string):ReportHypothesisRecord {
 const current=parseReportDraftView(draft,draft.projectId),text=current.plan.initialHypothesis.trim();
 if(!reportContextId(current.projectId)||!reportContextId(actorId)||!text||text.length>5000
  ||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)
  ||typeof createdAt!=='string'||!Number.isFinite(Date.parse(createdAt)))throw Error('REPORT_HYPOTHESIS_INVALID');
 return {schemaVersion:'PANDILLAS_HUMAN_HYPOTHESIS_V1',projectId:current.projectId,draftVersion:current.version,actorId,
  snapshotHash:digest(reportDraftFieldsKey(current.plan,current.selectedGangIds)),
  canonicalHypothesis:formulateHumanHypothesis({projectId:current.projectId,text,authorId:actorId,createdAt}),
  factualValidationPerformed:false,publicationAllowed:false};
}
/** Rebuild the entire expected record, rejecting injected support, validation,
 * authorship or stale draft fields before any editorial binding. No authorization. */
export function inspectReportHypothesisRecord(value:unknown,draft:ReportDraftView,actorId:string):ReportHypothesisRecord {
 try {
  const record=value as ReportHypothesisRecord;
  const expected=buildReportHypothesisRecord(draft,actorId,record.canonicalHypothesis.createdAt as string);
  const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
  if(canonical(record)!==canonical(expected))throw Error();
  return expected;
 }catch{throw Error('REPORT_HYPOTHESIS_INVALID');}
}
