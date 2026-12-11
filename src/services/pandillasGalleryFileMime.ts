/** Only passive, recognized formats are offered inline. Other originals remain downloadable. */
export function galleryFileMime(bytes:Buffer,name:string):string {
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(bytes[0]===255&&bytes[1]===216)return 'image/jpeg';
 if(['GIF87a','GIF89a'].includes(bytes.toString('ascii',0,6)))return 'image/gif';
 if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
 if(bytes.length>=12&&bytes.toString('ascii',4,8)==='ftyp'&&/\.(mp4|m4v)$/i.test(name))return 'video/mp4';
 if(bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))&&/\.webm$/i.test(name))return 'video/webm';
 if(/\.(txt|csv|json|md|log)$/i.test(name)&&!bytes.includes(0)){
  try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);return 'text/plain';}catch{}
 }
 return 'application/octet-stream';
}
