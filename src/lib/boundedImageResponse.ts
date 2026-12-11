/** Bounded transient image read. Never persists or retries provider content. */
export async function readBoundedImageResponse(response:Response,maxBytes=20*1024*1024):Promise<Uint8Array>{
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes)){
  await response.body?.cancel().catch(()=>{});throw Error('IMAGE_RESPONSE_SIZE_INVALID');
 }
 if(!response.body)throw Error('IMAGE_RESPONSE_EMPTY');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>maxBytes)throw Error('IMAGE_RESPONSE_SIZE_INVALID');chunks.push(value);}
  if(!size)throw Error('IMAGE_RESPONSE_EMPTY');
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes;
 }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
}
