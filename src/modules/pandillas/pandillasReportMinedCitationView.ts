import {reportContextId} from './pandillasReportDraftContract';
export const MINED_CITATION_CATEGORIES=['RIÑA','REUNION','ANTECEDENTE','DETENCION','MODUS_OPERANDI','RELACION_DOCUMENTADA','OTRO'] as const;
export interface MinedCitationDisplay{citationId:string;proposedCategory:string;documentId:string;revision:string;sourceSha256:string;quote:string;kind:'LINE'|'PARAGRAPH'|'PAGE';number:number;page:number|null}
/** Display projection only. Composition rechecks against private extracted text. */
export function projectMinedCitations(payload:unknown):{status:string;candidates:MinedCitationDisplay[]}{
 const p=payload as any,m=p?.mining;
 if(!m)return {status:'NOT_PERFORMED',candidates:[]};
 if(p.source!=='PRIVATE_DOCUMENTS'||p.claimVerification!=='NOT_PERFORMED'||p.canIncludeInFinalReport!==false||!['CANDIDATES_FOR_REVIEW','PARTIAL_REQUIRES_REVIEW','LIMIT_REQUIRES_SELECTION','NO_EXTRACTABLE_TEXT','FAILED'].includes(m.status)||!Array.isArray(m.candidates)||m.candidates.length>60)throw Error('REPORT_MINED_CITATIONS_INVALID');
 const seen=new Set<string>();const candidates=m.candidates.map((c:any)=>{const v=c?.citation,l=v?.locator;
  if(!MINED_CITATION_CATEGORIES.includes(c?.proposedCategory)||!v||typeof v.citationId!=='string'||!/^[a-f0-9]{64}$/.test(v.citationId)||seen.has(v.citationId)||!reportContextId(v.documentId)||!reportContextId(v.documentRevision)||typeof v.sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sourceSha256)||typeof v.quote!=='string'||!v.quote.trim()||v.quote.length>2000||!l||!['LINE','PARAGRAPH','PAGE'].includes(l.kind)||!Number.isSafeInteger(l.number)||l.number<1||l.page!==(l.kind==='PAGE'?l.number:null)||v.reviewStatus!=='PENDING_REVIEW'||v.claimVerification!=='NOT_PERFORMED')throw Error('REPORT_MINED_CITATIONS_INVALID');
  seen.add(v.citationId);return {citationId:v.citationId,proposedCategory:c.proposedCategory,documentId:v.documentId,revision:v.documentRevision,sourceSha256:v.sourceSha256,quote:v.quote,kind:l.kind,number:l.number,page:l.page};
 });return {status:m.status,candidates};
}
