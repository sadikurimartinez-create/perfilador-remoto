import {sha256} from '@noble/hashes/sha2.js';
/** Incremental hashing avoids an ArrayBuffer as large as a video original. */
export async function miningBrowserFileHash(file:Blob,onProgress?:(read:number,total:number)=>void){
 const hash=sha256.create();for(let offset=0;offset<file.size;offset+=2*1024*1024){const part=new Uint8Array(await file.slice(offset,offset+2*1024*1024).arrayBuffer());hash.update(part);onProgress?.(Math.min(file.size,offset+part.length),file.size);}return Array.from(hash.digest(),byte=>byte.toString(16).padStart(2,'0')).join('');
}
