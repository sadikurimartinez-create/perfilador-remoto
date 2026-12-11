import {canonicalJsonChunks} from './canonicalJsonChunks';
const hashJs=require('hash.js') as {sha256:()=>{update:(bytes:Uint8Array)=>unknown;digest:(encoding:'hex')=>string}};
let nativeCreateHash:typeof import('node:crypto').createHash|undefined;
/** The server uses native SHA-256 with exactly the same bounded canonical bytes. */
export async function prepareNativeCanonicalDigest():Promise<void>{if(typeof window==='undefined'&&!nativeCreateHash){const crypto=await import(/* webpackIgnore: true */ 'node:crypto');nativeCreateHash=crypto.createHash;}}
/** Incremental SHA-256 of the historical canonical representation in browser and server. */
export function canonicalSemanticDigest(value:unknown,reuseSharedValues=false):string {if(nativeCreateHash){const digest=nativeCreateHash('sha256');for(const chunk of canonicalJsonChunks(value,'semantic',32768,reuseSharedValues))digest.update(chunk);return digest.digest('hex');}const digest=hashJs.sha256();for(const chunk of canonicalJsonChunks(value,'semantic',32768,reuseSharedValues))digest.update(chunk);return digest.digest('hex');}
