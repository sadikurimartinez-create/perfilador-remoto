export const CONTEXT_FILE_LIMIT=3*1024*1024;
export function contextFileKind(name:string,mime:string){
 const ext=name.toLowerCase().split('.').pop()||'';
 if(mime.startsWith('image/')||['jpg','jpeg','png','webp'].includes(ext))return 'image';
 if(mime.startsWith('audio/')||['mp3','wav','m4a','ogg'].includes(ext))return 'audio';
 if(mime.startsWith('video/')||['mp4','webm','mov'].includes(ext))return 'video';
 if(ext==='pdf'||mime==='application/pdf')return 'pdf';
 if(['docx','pptx','odt','odp'].includes(ext))return 'office';
 if(['xlsx','xls'].includes(ext))return 'sheet';
 if(['txt','md','csv','json','xml','html','htm','log','yaml','yml'].includes(ext)||mime.startsWith('text/'))return 'text';
 return 'unsupported';
}
export function parseContextSuggestion(raw:unknown){
 const v=raw as any;
 if(!v||typeof v.suggestion!=='string'||!v.suggestion.trim()||v.suggestion.length>1800||!Array.isArray(v.limitations)||v.limitations.length>12||v.limitations.some((s:unknown)=>typeof s!=='string'||s.length>400))throw Error('CONTEXT_RESULT_INVALID');
 return {suggestion:v.suggestion.trim(),limitations:v.limitations as string[]};
}
