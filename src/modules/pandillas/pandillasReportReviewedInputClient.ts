import {parseReviewedInputRefs,type ReviewedInputRef} from './pandillasReportReviewedInputContract';
export interface ReviewedInputListing {schemaVersion:'PANDILLAS_REVIEWED_INPUT_LIST_V1'|'PANDILLAS_R4_INPUT_LIST_V1';projectId:string;draftVersion:number;items:Array<{reference:ReviewedInputRef;sealId?:string;r4ReviewFingerprint?:string;reviewedAt:string;currentMetadataVerification:'NOT_PERFORMED'}>;moreAvailable:boolean;complete:false;publicationAllowed:false}
export async function requestReviewedInputList(projectId:string,version:number,signal:AbortSignal):Promise<ReviewedInputListing>{
 const r=await fetch('/api/pandillas/report-reviewed-inputs',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version})}),body=await r.json(),x=body?.listing;
 if(!r.ok||!x||x.schemaVersion!=='PANDILLAS_REVIEWED_INPUT_LIST_V1'||x.projectId!==projectId||x.draftVersion!==version||x.complete!==false||x.publicationAllowed!==false||typeof x.moreAvailable!=='boolean'||!Array.isArray(x.items)||x.items.length>10)throw Error('Listado de revisiones no verificable.');
 for(const item of x.items){parseReviewedInputRefs([item.reference]);if(!/^[a-f0-9]{64}$/.test(item.sealId)||typeof item.reviewedAt!=='string'||!Number.isFinite(Date.parse(item.reviewedAt))||item.currentMetadataVerification!=='NOT_PERFORMED')throw Error('Listado de revisiones no verificable.');}
 return x;
}
export async function requestR4InputList(projectId:string,version:number,signal:AbortSignal):Promise<ReviewedInputListing>{
 const r=await fetch('/api/pandillas/report-r4-inputs',{method:'POST',credentials:'same-origin',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,expectedVersion:version})}),body=await r.json(),x=body?.listing;
 if(!r.ok||!x||x.schemaVersion!=='PANDILLAS_R4_INPUT_LIST_V1'||x.projectId!==projectId||x.draftVersion!==version||x.complete!==false||x.publicationAllowed!==false||typeof x.moreAvailable!=='boolean'||!Number.isSafeInteger(x.scannedRecords)||x.scannedRecords<0||x.scannedRecords>10||!Array.isArray(x.items)||x.items.length>x.scannedRecords)throw Error('Listado R4 no verificable.');
 for(const item of x.items){parseReviewedInputRefs([item.reference]);if(item.reference.source!=='DOCUMENT_PHOTO'||item.sealId!==undefined||!/^[a-f0-9]{64}$/.test(item.r4ReviewFingerprint)||typeof item.reviewedAt!=='string'||!Number.isFinite(Date.parse(item.reviewedAt))||item.currentMetadataVerification!=='NOT_PERFORMED')throw Error('Listado R4 no verificable.');}
 return x;
}
