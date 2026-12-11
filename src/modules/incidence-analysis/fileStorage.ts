import 'server-only';
import {AnalysisError} from './model';
export const DATABASE_FILE_ROW_LIMIT=3*1024*1024;
export const FILE_CHUNK_SIZE=2*1024*1024;
export const FILE_MANIFEST_MIME='application/x-mining-file-manifest+json';
export const FILE_PART_MIME='application/x-mining-upload-chunk';
export type FileManifest={version:'MINING_FILE_CHUNKS_V1';size:number;mime:string;parts:{id:string;sha256:string;size:number}[]};
export const fileChunkKey=(attachmentId:string,sha256:string,index:number)=>'mining_upload_'+attachmentId+'_'+sha256.slice(0,18)+'_'+index;
export function parseFileManifest(content:Buffer,sha256:string,attachmentId:string):FileManifest{
 const fail=()=>{throw new AnalysisError('FILE_INTEGRITY_FAILED',409);};
 let value:FileManifest;try{value=JSON.parse(content.toString('utf8'));}catch{return fail();}
 if(!value||value.version!=='MINING_FILE_CHUNKS_V1'||!Number.isSafeInteger(value.size)||value.size<=DATABASE_FILE_ROW_LIMIT||value.size>24*1024*1024||typeof value.mime!=='string'||value.mime.length>300||!Array.isArray(value.parts)||value.parts.length!==Math.ceil(value.size/FILE_CHUNK_SIZE)||value.parts.length>12)return fail();
 for(let i=0;i<value.parts.length;i++){const part=value.parts[i];if(!part||part.id!==fileChunkKey(attachmentId,sha256,i)||!/^[a-f0-9]{64}$/.test(part.sha256)||part.size!==Math.min(FILE_CHUNK_SIZE,value.size-i*FILE_CHUNK_SIZE))return fail();}
 return value;
}
