import 'server-only';
import {createHash} from 'crypto';
import {gzipSync,gunzipSync} from 'zlib';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
const RAW_LIMIT=2*1024*1024,COMPRESSED_LIMIT=384*1024;
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
/** Private bounded snapshot, stored atomically with the package seals. Not approval. */
export function encodeInstitutionalReviewSnapshot(projectId:string,packageId:string,packageVersion:number,context:any){
 const payload={schemaVersion:'INSTITUTIONAL_REVIEW_SNAPSHOT_V1',projectId,packageId,packageVersion,
  institutionalReportInput:context.institutionalReportInput,institutionalDocumentModel:context.documentModel};
 if(payload.institutionalReportInput?.projectId!==projectId||!payload.institutionalDocumentModel||typeof payload.institutionalDocumentModel!=='object'||Array.isArray(payload.institutionalDocumentModel)||!Number.isSafeInteger(packageVersion)||packageVersion<1)throw Error('REPORT_REVIEW_SNAPSHOT_INVALID');
 const raw=Buffer.from(canonicalSemanticValue(payload));if(raw.length>RAW_LIMIT)throw Error('REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED');
 const compressed=gzipSync(raw);if(compressed.length>COMPRESSED_LIMIT)throw Error('REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED');
 return {codec:'GZIP_BASE64_V1' as const,sha256:digest(raw),rawBytes:raw.length,compressedBytes:compressed.length,data:compressed.toString('base64')};
}
export function decodeInstitutionalReviewSnapshot(snapshot:any,projectId:string,packageId:string,packageVersion:number){try{
 if(!snapshot||Object.keys(snapshot).sort().join()!=='codec,compressedBytes,data,rawBytes,sha256'||snapshot.codec!=='GZIP_BASE64_V1'
  ||!Number.isSafeInteger(snapshot.rawBytes)||snapshot.rawBytes<1||snapshot.rawBytes>RAW_LIMIT||!Number.isSafeInteger(snapshot.compressedBytes)||snapshot.compressedBytes<1||snapshot.compressedBytes>COMPRESSED_LIMIT
  ||! /^[a-f0-9]{64}$/.test(snapshot.sha256)||typeof snapshot.data!=='string'||snapshot.data.length>4*Math.ceil(COMPRESSED_LIMIT/3))throw Error();
 const compressed=Buffer.from(snapshot.data,'base64');if(compressed.toString('base64')!==snapshot.data||compressed.length!==snapshot.compressedBytes)throw Error();
 const raw=gunzipSync(compressed,{maxOutputLength:RAW_LIMIT});if(raw.length!==snapshot.rawBytes||digest(raw)!==snapshot.sha256)throw Error();
 const payload=JSON.parse(raw.toString('utf8'));
 if(Object.keys(payload).sort().join()!=='institutionalDocumentModel,institutionalReportInput,packageId,packageVersion,projectId,schemaVersion'
  ||payload.schemaVersion!=='INSTITUTIONAL_REVIEW_SNAPSHOT_V1'||payload.projectId!==projectId||payload.packageId!==packageId||payload.packageVersion!==packageVersion
  ||payload.institutionalReportInput?.projectId!==projectId||!payload.institutionalDocumentModel||typeof payload.institutionalDocumentModel!=='object'||Array.isArray(payload.institutionalDocumentModel))throw Error();
 return payload as {schemaVersion:'INSTITUTIONAL_REVIEW_SNAPSHOT_V1';projectId:string;packageId:string;packageVersion:number;institutionalReportInput:any;institutionalDocumentModel:any};
 }catch{throw Error('REPORT_REVIEW_SNAPSHOT_INVALID');}}
