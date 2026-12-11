export type CanonicalJsonMode='semantic'|'contract';
/** The existing canonical formats, emitted in bounded UTF-8 chunks without a full JSON string. */
export function* canonicalJsonChunks(value:any,mode:CanonicalJsonMode='semantic',chunkSize=32768,reuseSharedValues=false):Generator<Uint8Array>{
 if(!Number.isInteger(chunkSize)||chunkSize<2)throw Error('CANONICAL_JSON_CHUNK_SIZE_INVALID');
 const encoder=new TextEncoder(),ancestors=new WeakSet<object>();let buffer='';
 const counts=new WeakMap<object,number>(),seen=new WeakSet<object>(),memo=new WeakMap<object,string>(),building=new WeakSet<object>(),uncached=new WeakSet<object>();let retained=0;
 const limit=64*1024*1024;
 if(reuseSharedValues&&mode==='semantic'){
  const visit=(v:any)=>{if(!reuseSharedValues||!v||typeof v!=='object')return;counts.set(v,(counts.get(v)||0)+1);if(seen.has(v))return;seen.add(v);const keys=Array.isArray(v)?Array.from({length:v.length},(_,i)=>String(i)):Object.keys(v);for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(v,key);if(!descriptor)continue;if(!('value'in descriptor)){reuseSharedValues=false;return;}if(descriptor.value!==undefined)visit(descriptor.value);}};visit(value);
 }
 const omitted=(v:any)=>v===undefined||typeof v==='function'||typeof v==='symbol'||typeof v==='bigint'||v instanceof ArrayBuffer||ArrayBuffer.isView(v)||typeof Blob!=='undefined'&&v instanceof Blob;
 function* parts(v:any,arrayValue=false):Generator<string>{
  if(reuseSharedValues&&mode==='semantic'&&v&&typeof v==='object'&&(counts.get(v)||0)>1&&!building.has(v)){
   const cached=memo.get(v);if(cached!==undefined){if(ancestors.has(v))throw Error('CANONICAL_JSON_CYCLE');yield cached;return;}
   if(retained<limit&&!uncached.has(v)){building.add(v);let size=0,chunk='',pieces:string[]=[];let keep=true;
    try{for(const part of parts(v,arrayValue)){yield part;if(keep){size+=part.length;if(retained+size>limit){keep=false;pieces=[];chunk='';}else{chunk+=part;if(chunk.length>=32768){pieces.push(chunk);chunk='';}}}}
     if(keep){pieces.push(chunk);memo.set(v,pieces.join(''));retained+=size;}else uncached.add(v);
    }finally{building.delete(v);}return;
   }
  }
  if(mode==='contract'&&omitted(v)){if(arrayValue)yield 'null';return;}
  if(mode==='contract'&&v instanceof Date){yield JSON.stringify(v.toISOString());return;}
  if(v&&typeof v==='object'){
   if(ancestors.has(v))throw Error('CANONICAL_JSON_CYCLE');ancestors.add(v);
   if(Array.isArray(v)){yield '[';for(let i=0;i<v.length;i++){if(i)yield ',';if(i in v)yield* parts(v[i],true);else if(mode==='contract')yield 'null';}yield ']';}
   else {let keys=Object.keys(v).filter(k=>mode==='contract'?!omitted(v[k]):v[k]!==undefined).sort();if(mode==='contract')keys=Object.keys(Object.fromEntries(keys.map(k=>[k,0])));yield '{';for(let i=0;i<keys.length;i++){if(i)yield ',';yield JSON.stringify(keys[i])+':';yield* parts(v[keys[i]]);}yield '}';}
   ancestors.delete(v);return;
  }
  yield JSON.stringify(v)??'null';
 }
 for(const part of parts(value)){buffer+=part;while(buffer.length>=chunkSize){let end=chunkSize;const last=buffer.charCodeAt(end-1);if(last>=0xd800&&last<=0xdbff)end--;yield encoder.encode(buffer.slice(0,end));buffer=buffer.slice(end);}}
 if(buffer)yield encoder.encode(buffer);
}
