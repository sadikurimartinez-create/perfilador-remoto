/** Text is data only: it is never evaluated or used to run macros, scripts or links. */
export function readUniversalText(bytes:Uint8Array):{text:string;encoding:string}|null{
 let text:string,encoding:string;try{if(bytes[0]===255&&bytes[1]===254){encoding='UTF-16LE';text=new TextDecoder('utf-16le',{fatal:true}).decode(bytes);}else if(bytes[0]===254&&bytes[1]===255){encoding='UTF-16BE';text=new TextDecoder('utf-16be',{fatal:true}).decode(bytes);}else{encoding='UTF-8';text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}}catch{encoding='Windows-1252 (compatibilidad)';text=new TextDecoder('windows-1252').decode(bytes);}
 if(!text.trim()||/[\u0000-\u0008\u000b\u000e-\u001f\u007f-\u009f]/.test(text))return null;return {text,encoding};
}
