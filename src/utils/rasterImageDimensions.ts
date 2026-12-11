/** Read declared raster dimensions before a native decoder allocates pixel memory. */
export function rasterImageDimensions(bytes: Uint8Array): {width:number;height:number} {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)&&
    String.fromCharCode(...bytes.subarray(12,16))==='IHDR'){
    return valid(view.getUint32(16),view.getUint32(20));
  }
  if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216){
    let offset=2;
    while(offset+1<bytes.length){
      if(bytes[offset++]!==255)break;
      while(offset<bytes.length&&bytes[offset]===255)offset++;
      const marker=bytes[offset++];
      if(marker===217||marker===218||offset+2>bytes.length)break;
      if(marker===1||marker>=208&&marker<=215)continue;
      const length=view.getUint16(offset);
      if(length<2||offset+length>bytes.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){
        if(length<8)break;
        return valid(view.getUint16(offset+5),view.getUint16(offset+3));
      }
      offset+=length;
    }
  }
  throw Error('VISUAL_DIMENSIONS_UNAVAILABLE');
}
function valid(width:number,height:number){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1)throw Error('VISUAL_DIMENSIONS_INVALID');
  return {width,height};
}
