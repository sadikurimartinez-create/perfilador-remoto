export interface FindingSupportReviewRef {reviewId:string;findingId:string;claimField:'descripcion'|'description'|'observaciones_visual'}
export function parseFindingSupportReviewRefs(value:unknown):FindingSupportReviewRef[]{
 if(!Array.isArray(value)||value.length>5)throw Error('REPORT_SUPPORT_REVIEW_SELECTION_INVALID');
 const refs=value.map(r=>{if(!r||Object.keys(r).sort().join()!=='claimField,findingId,reviewId'||typeof r.reviewId!=='string'||!/^[a-f0-9]{64}$/.test(r.reviewId)||typeof r.findingId!=='string'||!/^[A-Za-z0-9_-]{1,1500}$/.test(r.findingId)||!['descripcion','description','observaciones_visual'].includes(r.claimField))throw Error('REPORT_SUPPORT_REVIEW_SELECTION_INVALID');return {...r} as FindingSupportReviewRef;});
 if(new Set(refs.map(r=>r.reviewId)).size!==refs.length)throw Error('REPORT_SUPPORT_REVIEW_SELECTION_INVALID');return refs;
}
