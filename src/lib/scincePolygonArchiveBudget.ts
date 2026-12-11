import {createHash} from 'crypto';
import {gzipSync,gunzipSync} from 'zlib';
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
/** Per-document limits only. All bytes are retained, including split UTF-8 characters. */
export function encodePolygonCensusArchive(value:unknown){
 const raw=Buffer.from(JSON.stringify(value),'utf8'),chunks:Array<{index:number;sha256:string;rawBytes:number;payload:string}>=[];
 for(let offset=0;offset<raw.length;offset+=256*1024){const bytes=raw.subarray(offset,offset+256*1024);chunks.push({index:chunks.length,sha256:hash(bytes),rawBytes:bytes.length,payload:gzipSync(bytes).toString('base64')});}
 return {manifest:{encoding:'POLYGON_CENSUS_CHUNKED_GZIP_V1' as const,sha256:hash(raw),rawBytes:raw.length,parts:chunks.length},chunks};
}
export function decodePolygonCensusArchive(manifest:ReturnType<typeof encodePolygonCensusArchive>['manifest'],chunks:ReturnType<typeof encodePolygonCensusArchive>['chunks']){
 if(manifest.encoding!=='POLYGON_CENSUS_CHUNKED_GZIP_V1'||chunks.length!==manifest.parts||!Number.isSafeInteger(manifest.parts)||manifest.parts<1)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');
 const parts=chunks.map((c,index)=>{if(c.index!==index||c.rawBytes<1||c.rawBytes>256*1024)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');const bytes=gunzipSync(Buffer.from(c.payload,'base64'),{maxOutputLength:256*1024});if(bytes.length!==c.rawBytes||hash(bytes)!==c.sha256)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');return bytes;});
 const raw=Buffer.concat(parts);if(raw.length!==manifest.rawBytes||hash(raw)!==manifest.sha256)throw Error('POLYGON_DIAGNOSTIC_INTEGRITY');return JSON.parse(raw.toString('utf8'));
}
