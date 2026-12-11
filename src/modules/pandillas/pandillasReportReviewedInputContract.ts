export type ReviewedInputSource='PHOTO'|'DOCUMENT_PHOTO'|'TACTICAL_STREET_VIEW'|'STREETVIEW_FINDING';
export interface ReviewedInputRef {source:ReviewedInputSource;id:string}
export function parseReviewedInputRefs(value:unknown):ReviewedInputRef[]{
 if(!Array.isArray(value)||value.length>10)throw Error('REPORT_REVIEWED_REFERENCES_INVALID');
 const refs=value.map(r=>{if(!r||Object.keys(r).sort().join()!=='id,source'||typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,1500}$/.test(r.id)||!['PHOTO','DOCUMENT_PHOTO','TACTICAL_STREET_VIEW','STREETVIEW_FINDING'].includes(r.source))throw Error('REPORT_REVIEWED_REFERENCES_INVALID');return {source:r.source as ReviewedInputSource,id:r.id};});
 if(new Set(refs.map(r=>r.source+':'+r.id)).size!==refs.length)throw Error('REPORT_REVIEWED_REFERENCES_INVALID');return refs;
}
