export const RELATION_REVIEW_DECISIONS={SUPPORTS_PROPOSED_RELATION:'Las citas respaldan la relación propuesta',DOES_NOT_SUPPORT_RELATION:'Las citas no respaldan la relación propuesta',INSUFFICIENT_SUPPORT:'El soporte es insuficiente'} as const;
export interface RelationReviewRequest {relationIndex:number;decision:keyof typeof RELATION_REVIEW_DECISIONS;citationsConsulted:true}
export interface BoundRelationReview extends RelationReviewRequest {relationFingerprint:string}
export function validRelationReview(v:unknown,bound=false):v is BoundRelationReview {
 const r=v as any;return !!r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).sort().join()===(bound?'citationsConsulted,decision,relationFingerprint,relationIndex':'citationsConsulted,decision,relationIndex')&&Number.isSafeInteger(r.relationIndex)&&r.relationIndex>=0&&r.relationIndex<12&&Object.hasOwn(RELATION_REVIEW_DECISIONS,r.decision)&&r.citationsConsulted===true&&(!bound||typeof r.relationFingerprint==='string'&&/^[a-f0-9]{64}$/.test(r.relationFingerprint));
}
