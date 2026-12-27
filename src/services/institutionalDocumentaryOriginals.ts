import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import type {ReportDocumentaryItem} from '@/utils/reportDocumentaryInventory';
import {InstitutionalReportVisualCoverageError} from '@/utils/reportVisualCoverageError';
export interface DocumentaryOriginal {name:string;itemId:string;sourceName:string;mimeType:string;sha256:string;bytes:Uint8Array}
export function documentaryObjectPath(item:ReportDocumentaryItem,projectId:string,bucketName:string):string{
  let path=item.storagePath;
  if(!path){const u=new URL(item.reference);const m=u.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if(u.protocol!=='https:'||u.hostname!=='firebasestorage.googleapis.com'||u.username||u.password||u.port||!m||decodeURIComponent(m[1])!==bucketName)throw Error('DOCUMENTARY_SOURCE_UNAUTHORIZED');path=decodeURIComponent(m[2]);}
  if(!path.startsWith('projects/'+projectId+'/')||path.split('/').some(p=>!p||p==='.'||p==='..'||/[\\\x00-\x1f]/.test(p)))throw Error('DOCUMENTARY_SOURCE_UNAUTHORIZED');
  return path;
}
/** No remote HTTP fetching, parsing, macros or executable processing. Exact
 * originals are transported as inert .bin entries with a typed manifest. */
export async function materializeDocumentaryOriginals(items:ReportDocumentaryItem[],projectId:string,
  read?:(item:ReportDocumentaryItem,projectId:string)=>Promise<Uint8Array>):Promise<DocumentaryOriginal[]>{
  const out:DocumentaryOriginal[]=[];let total=0;
  for(const item of items.filter(i=>i.collection!=='photos')){
    try{
      let bytes:Uint8Array;
      if(read)bytes=await read(item,projectId);
      else{const bucket=getInstitutionalAdminBucket(),file=bucket.file(documentaryObjectPath(item,projectId,bucket.name)),[metadata]=await file.getMetadata();
        if(!Number.isFinite(Number(metadata.size))||Number(metadata.size)>32*1024*1024)throw Error('DOCUMENTARY_ORIGINAL_SIZE_LIMIT');
        const [buffer]=await bucket.file(file.name,{generation:metadata.generation}).download();bytes=new Uint8Array(buffer);}
      total+=bytes.byteLength;if(!bytes.byteLength||bytes.byteLength>32*1024*1024||total>128*1024*1024)throw Error('DOCUMENTARY_ORIGINAL_SIZE_LIMIT');
      const sha256=createHash('sha256').update(bytes).digest('hex');
      if(item.sha256&&(!/^[a-f0-9]{64}$/.test(item.sha256)||item.sha256!==sha256))throw Error('DOCUMENTARY_ORIGINAL_HASH_MISMATCH');
      out.push({name:'originales/'+item.itemId+'.bin',itemId:item.itemId,sourceName:item.title,mimeType:item.mimeType,sha256,bytes});
    }catch(cause){throw new InstitutionalReportVisualCoverageError([{field:item.kind==='IMAGE'?'photograph':'attachment',itemId:item.sourceId,code:'ASSET_UNAVAILABLE'}],{cause});}
  }
  return out;
}
