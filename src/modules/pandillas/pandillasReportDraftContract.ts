import {parsePandillasReportPlan,type PandillasReportPlan} from './pandillasReportPlan';
import {parseReportIdentity,type ReportIdentity} from './pandillasReportIdentity';
export interface ReportDraftView {projectId:string;version:number;updatedAt:string;plan:PandillasReportPlan;selectedGangIds:string[];reportIdentity?:ReportIdentity}
/** Local equality key only, never an authorization or execution token. Map field
 * ordering may change after Firestore serialization. Source/map array order stays significant. */
export function reportDraftFieldsKey(value:unknown,selection:unknown):string {
  const p=parsePandillasReportPlan(value,{allowIncomplete:true}),ids=parseReportGangIds(selection);
  return JSON.stringify([p.version,p.objective,p.initialHypothesis,p.startDate,p.endDate,p.selectedSources,
    Object.entries(p.sourceInstructions).sort(([a],[b])=>a.localeCompare(b)),p.selectedMaps,p.incidenceOffences,p.allowAdditionalFactors,ids,
    ...(p.areaClassifications?[Object.entries(p.areaClassifications).sort(([a],[b])=>a.localeCompare(b))]:[]),...(p.mapInstructions?[Object.entries(p.mapInstructions).sort(([a],[b])=>a.localeCompare(b))]:[])]);
}
export const reportContextId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,1500}$/.test(value);
export function parseReportGangIds(value:unknown):string[] {
  if(!Array.isArray(value)||value.length>100||!value.every(id=>reportContextId(id)&&!id.startsWith('static-gang-'))
    ||new Set(value).size!==value.length)throw new Error('REPORT_DRAFT_SELECTION_INVALID');
  return [...value].sort();
}
export function parseReportDraftView(value:unknown,projectId:string):ReportDraftView {
  const draft=value as ReportDraftView;
  if(!draft||typeof draft!=='object'||Array.isArray(draft)||Object.keys(draft).length!==(Object.hasOwn(draft,'reportIdentity')?6:5)
    ||!['projectId','version','updatedAt','plan','selectedGangIds'].every(key=>Object.hasOwn(draft,key))
    ||draft.projectId!==projectId||!Number.isSafeInteger(draft.version)||draft.version<1
    ||typeof draft.updatedAt!=='string'||!Number.isFinite(Date.parse(draft.updatedAt)))throw new Error('REPORT_DRAFT_RESPONSE_INVALID');
  return {...draft,plan:parsePandillasReportPlan(draft.plan,{allowIncomplete:true}),selectedGangIds:parseReportGangIds(draft.selectedGangIds),
    ...(draft.reportIdentity?{reportIdentity:parseReportIdentity(draft.reportIdentity)}:{})};
}
