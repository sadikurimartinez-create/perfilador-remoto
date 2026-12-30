import 'server-only';
import {createHash} from 'node:crypto';
import {createGzip,gunzipSync} from 'node:zlib';
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {canonicalJsonChunks} from '@/utils/canonicalJsonChunks';
import {decodeInstitutionalReviewSnapshot} from './institutionalReportReviewSnapshot';
import {encodeInstitutionalReviewValue,decodeInstitutionalReviewValue} from '@/utils/institutionalReviewValueCodec';
const RAW_LIMIT=128*1024*1024,COMPRESSED_LIMIT=16*1024*1024;
export interface PrivateReviewSnapshot {codec:'PRIVATE_GZIP_OBJECT_V1'|'PRIVATE_GZIP_OBJECT_V2';storagePath:string;rawBytes:number;rawSha256:string;compressedBytes:number;compressedSha256:string;logicalBytes?:number;packageVersion:number}
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
function location(projectId:string,packageId:string,digest:string){if(![projectId,packageId].every(v=>/^[A-Za-z0-9_-]{1,1500}$/.test(v))||!(/^[a-f0-9]{64}$/.test(digest)))throw Error('REPORT_REVIEW_SNAPSHOT_INVALID');return `projects/${projectId}/report-review/${packageId}/${digest}.json.gz`;}
/** Prepare before the Firestore transaction. Only the immutable pointer is committed with the seals. */
export async function preparePrivateInstitutionalReviewSnapshot(projectId:string,packageId:string,context:any):Promise<Omit<PrivateReviewSnapshot,'packageVersion'>>{
 if(context?.institutionalReportInput?.projectId!==projectId||!context?.documentModel||typeof context.documentModel!=='object'||Array.isArray(context.documentModel))throw Error('REPORT_REVIEW_SNAPSHOT_INVALID');
 const payload={schemaVersion:'INSTITUTIONAL_PRIVATE_REVIEW_CONTENT_V1',projectId,packageId,institutionalReportInput:context.institutionalReportInput,institutionalDocumentModel:context.documentModel};
 const encoded=encodeInstitutionalReviewValue(payload);
 let rawBytes=0,compressedBytes=0;const rawHash=createHash('sha256'),chunks:Buffer[]=[];
 function* source(){for(const bytes of canonicalJsonChunks(encoded)){rawBytes+=bytes.length;if(rawBytes>RAW_LIMIT)throw Error('REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED');rawHash.update(bytes);yield bytes;}}
 await pipeline(Readable.from(source()),createGzip(),new Writable({write(chunk,_encoding,done){compressedBytes+=chunk.length;if(compressedBytes>COMPRESSED_LIMIT)return done(Error('REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED'));chunks.push(Buffer.from(chunk));done();}}));
 const compressed=Buffer.concat(chunks),rawSha256=rawHash.digest('hex'),compressedSha256=hash(compressed),storagePath=location(projectId,packageId,rawSha256);
 const file=getInstitutionalAdminBucket().file(storagePath);
 try{await file.save(compressed,{resumable:false,preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/gzip',cacheControl:'private, no-store',metadata:{kind:'INSTITUTIONAL_PRIVATE_REVIEW_CONTENT_V2',projectId,packageId,sha256:compressedSha256,rawSha256,logicalBytes:String(encoded.logicalBytes)}}});}
 catch(error:any){if(![409,412].includes(Number(error?.code)))throw error;const[stored]=await file.download();if(hash(stored)!==compressedSha256)throw Error('REPORT_REVIEW_SNAPSHOT_IMMUTABILITY');}
 return {codec:'PRIVATE_GZIP_OBJECT_V2',storagePath,rawBytes,rawSha256,compressedBytes,compressedSha256,logicalBytes:encoded.logicalBytes};
}
/** Reads preserve the exact input/model bytes represented by the server seals, without browser-supplied models. */
export async function readInstitutionalReviewSnapshot(snapshot:any,projectId:string,packageId:string,packageVersion:number){
 if(!['PRIVATE_GZIP_OBJECT_V1','PRIVATE_GZIP_OBJECT_V2'].includes(snapshot?.codec))return decodeInstitutionalReviewSnapshot(snapshot,projectId,packageId,packageVersion);
 try{
  const v2=snapshot.codec==='PRIVATE_GZIP_OBJECT_V2';
  if(Object.keys(snapshot).sort().join()!==(v2?'codec,compressedBytes,compressedSha256,logicalBytes,packageVersion,rawBytes,rawSha256,storagePath':'codec,compressedBytes,compressedSha256,packageVersion,rawBytes,rawSha256,storagePath')||v2&&(!Number.isSafeInteger(snapshot.logicalBytes)||snapshot.logicalBytes<1||snapshot.logicalBytes>512*1024*1024)||snapshot.packageVersion!==packageVersion||!Number.isSafeInteger(packageVersion)||packageVersion<1||snapshot.storagePath!==location(projectId,packageId,snapshot.rawSha256)||!Number.isSafeInteger(snapshot.rawBytes)||snapshot.rawBytes<1||snapshot.rawBytes>RAW_LIMIT||!Number.isSafeInteger(snapshot.compressedBytes)||snapshot.compressedBytes<1||snapshot.compressedBytes>COMPRESSED_LIMIT||!/^[a-f0-9]{64}$/.test(snapshot.compressedSha256))throw Error();
  const file=getInstitutionalAdminBucket().file(snapshot.storagePath),[meta]=await file.getMetadata();if(Number(meta.size)!==snapshot.compressedBytes||meta.metadata?.projectId!==projectId||meta.metadata?.packageId!==packageId||meta.metadata?.kind!==(v2?'INSTITUTIONAL_PRIVATE_REVIEW_CONTENT_V2':'INSTITUTIONAL_PRIVATE_REVIEW_CONTENT_V1')||meta.metadata?.sha256!==snapshot.compressedSha256||meta.metadata?.rawSha256!==snapshot.rawSha256||v2&&meta.metadata?.logicalBytes!==String(snapshot.logicalBytes))throw Error();
  const[compressed]=await file.download();if(compressed.length!==snapshot.compressedBytes||hash(compressed)!==snapshot.compressedSha256)throw Error();
  const raw=gunzipSync(compressed,{maxOutputLength:RAW_LIMIT});if(raw.length!==snapshot.rawBytes||hash(raw)!==snapshot.rawSha256)throw Error();
  const stored=JSON.parse(raw.toString('utf8'));if(v2&&stored.logicalBytes!==snapshot.logicalBytes)throw Error();const value=v2?decodeInstitutionalReviewValue(stored):stored;if(Object.keys(value).sort().join()!=='institutionalDocumentModel,institutionalReportInput,packageId,projectId,schemaVersion'||value.schemaVersion!=='INSTITUTIONAL_PRIVATE_REVIEW_CONTENT_V1'||value.projectId!==projectId||value.packageId!==packageId||value.institutionalReportInput?.projectId!==projectId||!value.institutionalDocumentModel||typeof value.institutionalDocumentModel!=='object'||Array.isArray(value.institutionalDocumentModel))throw Error();
  return {...value,schemaVersion:'INSTITUTIONAL_REVIEW_SNAPSHOT_V1',packageVersion};
 }catch{throw Error('REPORT_REVIEW_SNAPSHOT_INVALID');}
}
