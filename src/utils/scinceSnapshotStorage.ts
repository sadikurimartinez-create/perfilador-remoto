/** Lossless storage envelope only. Human review, source hashes and release checks remain inside the snapshot. */
const MAX_BYTES=4*1024*1024;
async function boundedBytes(stream:ReadableStream<Uint8Array>){
 const reader=stream.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES)throw Error('SCINCE_STORAGE_CAPACITY_EXCEEDED');chunks.push(value);}}
 finally{await reader.cancel();reader.releaseLock();}
 const output=new Uint8Array(size);let offset=0;for(const chunk of chunks){output.set(chunk,offset);offset+=chunk.length;}return output;
}
export async function encodeScinceAnalysisForStorage(analysis:any){
 const snapshot=analysis?.scinceCanonicalSnapshot;
 if(snapshot?.schemaVersion!=='SCINCE_COMPACT_SNAPSHOT_V2')return analysis;
 const raw=new TextEncoder().encode(JSON.stringify(snapshot));if(raw.length>MAX_BYTES)throw Error('SCINCE_STORAGE_CAPACITY_EXCEEDED');
 const compressed=await boundedBytes(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip')));
 let binary='';for(let i=0;i<compressed.length;i+=8192)binary+=String.fromCharCode(...compressed.subarray(i,i+8192));
 return {...analysis,scinceCanonicalSnapshot:{schemaVersion:'SCINCE_GZIP_STORAGE_V1',uncompressedBytes:raw.length,data:btoa(binary)}};
}
export async function decodeScinceAnalysisFromStorage(analysis:any){
 const envelope=analysis?.scinceCanonicalSnapshot;if(envelope?.schemaVersion!=='SCINCE_GZIP_STORAGE_V1')return analysis;
 if(!Number.isSafeInteger(envelope.uncompressedBytes)||envelope.uncompressedBytes<1||envelope.uncompressedBytes>MAX_BYTES||typeof envelope.data!=='string'||envelope.data.length>MAX_BYTES)throw Error('SCINCE_STORAGE_INVALID');
 const binary=atob(envelope.data),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
 const raw=await boundedBytes(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
 if(raw.length!==envelope.uncompressedBytes)throw Error('SCINCE_STORAGE_INVALID');
 const snapshot=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(snapshot?.schemaVersion!=='SCINCE_COMPACT_SNAPSHOT_V2')throw Error('SCINCE_STORAGE_INVALID');
 return {...analysis,scinceCanonicalSnapshot:snapshot};
}
