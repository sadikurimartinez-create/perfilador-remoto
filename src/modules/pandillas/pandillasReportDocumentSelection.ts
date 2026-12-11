/** Displayed task numbers are one-based; server task indices are zero-based. */
export function parseReportDocumentTaskNumbers(value:string,taskCount:number):number[]{
 if(typeof value!=='string'||value.length>80||!Number.isSafeInteger(taskCount)||taskCount<1||taskCount>100)throw Error('REPORT_DOCUMENT_SELECTION_INVALID');
 const numbers=value.split(',').map(part=>part.trim());
 if(!numbers.length||numbers.length>5||numbers.some(part=>!/^(?:[1-9]\d?|100)$/.test(part)))throw Error('REPORT_DOCUMENT_SELECTION_INVALID');
 const indices=numbers.map(part=>Number(part)-1);
 if(new Set(indices).size!==indices.length||indices.some(index=>index>=taskCount))throw Error('REPORT_DOCUMENT_SELECTION_INVALID');
 return indices.sort((a,b)=>a-b);
}
