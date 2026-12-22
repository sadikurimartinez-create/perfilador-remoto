import {Zip,type ZipInputFile} from 'fflate';
import {canonicalJsonChunks} from './canonicalJsonChunks';
/** Native streaming compression of the same canonical JSON; no source record or byte is omitted. */
export async function canonicalDataZipNative(value:unknown):Promise<Uint8Array>{
 return zipDataStreamsNative([{name:'institutional-trace.json',chunks:canonicalJsonChunks(value,'semantic',32768,true)}]);
}
export async function zipDataStreamsNative(entries:Array<{name:string;chunks:Iterable<Uint8Array>}>):Promise<Uint8Array>{
 if(typeof window!=='undefined')throw Error('REPORT_NATIVE_ARCHIVE_SERVER_REQUIRED');
 const zlib=await import(/* webpackIgnore: true */ 'node:zlib'),{Readable}=await import(/* webpackIgnore: true */ 'node:stream');
 const crc32=(zlib as any).crc32 as (data:Uint8Array,crc:number)=>number;if(typeof crc32!=='function')throw Error('REPORT_NATIVE_ARCHIVE_RUNTIME_REQUIRED');
 const chunks:Uint8Array[]=[];let complete=false,total=0;
 const zip=new Zip((error,data,final)=>{if(error)throw error;chunks.push(data);total+=data.length;if(final)complete=true;});
 for(const item of entries){const entry:ZipInputFile={filename:item.name,compression:8,size:0,crc:0,mtime:new Date(2000,0,2,12),os:0};zip.add(entry);
 function* input(){for(const chunk of item.chunks){entry.crc=crc32(chunk,entry.crc);entry.size+=chunk.length;yield chunk;}}
 const raw=zlib.createDeflateRaw({level:6});const source=Readable.from(input());source.on('error',error=>raw.destroy(error));source.pipe(raw);
 try{for await(const chunk of raw)entry.ondata!(null,new Uint8Array(chunk),false);entry.ondata!(null,new Uint8Array(),true);}finally{source.destroy();raw.destroy();}}
 zip.end();
 if(!complete)throw Error('REPORT_DATA_ARCHIVE_INCOMPLETE');const output=new Uint8Array(total);let offset=0;for(const chunk of chunks){output.set(chunk,offset);offset+=chunk.length;}return output;
}
