/** Human purpose of the analysis. This record never certifies evidence or an inference. */
export const ANALYSIS_OBJECTIVE_NARRATIVE_EDITION='ANALYSIS_OBJECTIVE_NARRATIVE_V1' as const;
export type AnalysisObjective={
 schema:'ANALYSIS_OBJECTIVE_V1'; origin:'HUMAN_CONFIRMED';
 id:string;projectId:string;geographyId:string|null;text:string;version:number;
 authorId:string;authorUsername:string;createdAt:string;previousId:string|null;contentSha256:string;
};
export function isAnalysisObjective(value:unknown,projectId?:string):value is AnalysisObjective{
 const r=value as AnalysisObjective;
 return Boolean(r&&r.schema==='ANALYSIS_OBJECTIVE_V1'&&r.origin==='HUMAN_CONFIRMED'&&
  typeof r.projectId==='string'&&r.projectId&&(!projectId||r.projectId===projectId)&&Number.isInteger(r.version)&&r.version>0&&
  r.id===`analysis-objective-v${r.version}`&&typeof r.text==='string'&&r.text.trim().length>=10&&r.text.length<=12000&&
  (r.geographyId===null||typeof r.geographyId==='string'&&r.geographyId.length>0)&&
  (r.version===1?r.previousId===null:r.previousId===`analysis-objective-v${r.version-1}`)&&
  typeof r.authorId==='string'&&r.authorId.startsWith('user:')&&r.authorId.length>5&&typeof r.authorUsername==='string'&&r.authorUsername.trim()&&
  typeof r.createdAt==='string'&&Number.isFinite(Date.parse(r.createdAt))&&typeof r.contentSha256==='string'&&/^[a-f0-9]{64}$/.test(r.contentSha256));
}
