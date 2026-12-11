import 'server-only';
import {readFile} from 'fs/promises';
import path from 'path';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {probeMiningMedia,renderMiningMediaInterval,miningMediaRuntimeDirectory} from './mediaProcessor';
import {generateIncidenceText} from './ai';
export async function runSyntheticMiningMediaProbe(analyze=false){
 const wave=Buffer.alloc(44+64000);wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(16000,24);wave.writeUInt32LE(32000,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(64000,40);for(let i=0;i<32000;i++)wave.writeInt16LE(Math.round(4000*Math.sin(2*Math.PI*440*i/16000)),44+i*2);
 const video=await readFile(path.join(miningMediaRuntimeDirectory(),'fixtures/diagnostic.mp4')),bucket=getInstitutionalAdminBucket(),prefix='mining/_synthetic_runtime/'+randomUUID()+'/',created:{name:string;generation:string}[]=[],results:any[]=[],receipt={status:'MINING_MEDIA_RUNTIME_PROBE_PASSED',results,institutionalRecordsRead:0,personalDataSent:false,cleanupDeferred:0};
 try{for(const [name,bytes] of [['audio.wav',wave],['video.mp4',video]] as const){const object=bucket.file(prefix+name);await object.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/octet-stream',cacheControl:'private, no-store',metadata:{sha256:createHash('sha256').update(bytes).digest('hex')}}});const [metadata]=await object.getMetadata(),generation=String(metadata.generation);if(Number(metadata.size)!==bytes.length||! /^(?:[1-9]\d*)$/.test(generation))throw Error('SYNTHETIC_STORAGE_FAILED');created.push({name:prefix+name,generation});const [url]=await bucket.file(prefix+name,{generation}).getSignedUrl({version:'v4',action:'read',expires:Date.now()+5*60*1000}),probe=await probeMiningMedia(url),clip=await renderMiningMediaInterval(url,0,probe.duration,probe.hasVideo);const ai=analyze?await generateIncidenceText('Describe brevemente los colores o sonidos de esta muestra sintética. No contiene personas ni conversación.',[{mimeType:probe.hasVideo?'video/mp4':'audio/wav',data:clip.toString('base64')}],false,65000):null;results.push({kind:probe.hasVideo?'VIDEO':'AUDIO',duration:probe.duration,workingBytes:clip.length,...(ai?{providerAccepted:true,model:ai.model,responseCharacters:ai.text.length}:{})});}
 return receipt;
 }finally{for(const file of created){if(file.name.startsWith(prefix))try{await bucket.file(file.name,{generation:file.generation}).delete({ifGenerationMatch:file.generation,ignoreNotFound:true});}catch{receipt.cleanupDeferred++;}}}
}
