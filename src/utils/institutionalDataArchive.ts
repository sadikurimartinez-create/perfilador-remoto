import {Zip,ZipDeflate} from 'fflate';
import {canonicalJsonChunks} from './canonicalJsonChunks';
export function zipDataStreams(entries:Array<{name:string;chunks:Iterable<Uint8Array>}>):Uint8Array{
 const chunks:Uint8Array[]=[];let completed=false,size=0;
 const zip=new Zip((error,chunk,final)=>{if(error)throw error;chunks.push(chunk);size+=chunk.length;if(final)completed=true;});
 for(const entry of entries){const file=new ZipDeflate(entry.name,{level:6});file.mtime=new Date(2000,0,2,12);file.os=0;zip.add(file);for(const chunk of entry.chunks)file.push(chunk);file.push(new Uint8Array(),true);}
 zip.end();if(!completed)throw Error('REPORT_DATA_ARCHIVE_INCOMPLETE');const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export function canonicalDataZip(value:unknown){return zipDataStreams([{name:'institutional-trace.json',chunks:canonicalJsonChunks(value)}]);}
export function bytesBase64(bytes:Uint8Array){const parts:string[]=[];for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));return btoa(parts.join(''));}
