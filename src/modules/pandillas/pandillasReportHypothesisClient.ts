import type {ReportHypothesisRecord} from '@/services/pandillasReportHypothesisRecord';
export async function requestReportHypothesis(projectId:string,expectedVersion:number,action:'READ'|'FORMULATE',signal:AbortSignal):Promise<ReportHypothesisRecord|null>{
 const response=await fetch('/api/pandillas/report-hypothesis',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion,action})});
 const body=await response.json(),r=body?.hypothesis,h=r?.canonicalHypothesis;
 if(response.ok&&action==='READ'&&r===null)return null;
 if(!response.ok||!r||r.schemaVersion!=='PANDILLAS_HUMAN_HYPOTHESIS_V1'||r.projectId!==projectId||r.draftVersion!==expectedVersion||typeof r.actorId!=='string'||!r.actorId||!/^[a-f0-9]{64}$/.test(r.snapshotHash)||r.factualValidationPerformed!==false||r.publicationAllowed!==false||h?.projectId!==projectId||h.authorId!==r.actorId||h.authorType!=='HUMAN'||h.status!=='FORMULATED'||h.validationStatus!=='UNREVIEWED'||h.supportStatus!=='INSUFFICIENT_DATA'||typeof h.text!=='string'||!h.text.trim()||h.text.length>5000||!Number.isFinite(Date.parse(h.createdAt))||h.supportingEvidenceIds?.length!==0||h.supportingFindingIds?.length!==0)throw Error('No se pudo recuperar la formulación de la hipótesis.');
 return r;
}
