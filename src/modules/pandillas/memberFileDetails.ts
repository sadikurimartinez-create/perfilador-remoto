export const MEMBER_FILE_MAX_BYTES=4*1024*1024;
export const memberFileCategories={TEXT:'Texto',IMAGE:'Imagen',VIDEO:'Video',AUDIO:'Audio',DOCUMENT:'Documento',OTHER:'Otro archivo'} as const;
export type MemberFileCategory=keyof typeof memberFileCategories;
export type MemberFileDetails={contentCategory:MemberFileCategory;context:string};
export function validateMemberFileDetails(value:unknown):MemberFileDetails {
 const input=value as Partial<MemberFileDetails>|null;
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!['contentCategory','context'].includes(key))||!Object.hasOwn(memberFileCategories,input.contentCategory??'')||typeof input.context!=='string'||!input.context.trim()||input.context.length>500||/[\u0000-\u001f\u007f]/.test(input.context.replace(/[\r\n\t]/g,'')))throw Error('GALLERY_FILE_CONTEXT_REQUIRED');
 return {contentCategory:input.contentCategory as MemberFileCategory,context:input.context.trim()};
}
export function suggestMemberFileCategory(file:Pick<File,'type'|'name'>):MemberFileCategory {
 if(file.type.startsWith('image/')||/\.(png|jpe?g|gif|webp|svg|heic)$/i.test(file.name))return 'IMAGE';
 if(file.type.startsWith('video/')||/\.(mp4|webm|mov|avi|mkv)$/i.test(file.name))return 'VIDEO';
 if(file.type.startsWith('audio/'))return 'AUDIO';
 if(file.type.startsWith('text/')||/\.(txt|csv|json|md|log)$/i.test(file.name))return 'TEXT';
 if(/\.(pdf|docx?|xlsx?|pptx?|odt)$/i.test(file.name))return 'DOCUMENT';
 return 'OTHER';
}
