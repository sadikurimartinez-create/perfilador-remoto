import {computeSha256FromBytes} from '@/utils/forensicFileIntegrity';

export const memberGalleryKinds = {
  MEMBER_FRONT: 'De frente',
  MEMBER_FILE: 'Archivos varios',
  MEMBER_RIGHT: 'Perfil derecho',
  MEMBER_LEFT: 'Perfil izquierdo',
  MEMBER_FULL_BODY: 'Cuerpo completo',
  MEMBER_GENERAL: 'Imagen general',
  MEMBER_OBJECTS: 'Objetos relacionados con la detención',
  MEMBER_TATTOOS: 'Tatuajes',
  MEMBER_DISTINCTIVE_MARKS: 'Señas particulares (lunares, cicatrices, manchas, etc.)',
} as const;
export type MemberGalleryKind = keyof typeof memberGalleryKinds;
export function isMemberGalleryKind(kind:string):kind is MemberGalleryKind {
  return Object.prototype.hasOwnProperty.call(memberGalleryKinds,kind);
}
/** Gallery locator only; never an R4 identity or permission. Excludes mutable dossier fields. */
export async function memberGalleryKey(member:{nombre?:string;alias?:string;curp?:string;galleryIdentityKey?:string}):Promise<string> {
  if(member.galleryIdentityKey!==undefined){if(!/^[a-f0-9]{64}$/.test(member.galleryIdentityKey))throw Error('GALLERY_IDENTITY_INVALID');return member.galleryIdentityKey;}
  const fields=[member.nombre,member.alias,member.curp].map(value=>(value??'').normalize('NFC').trim());
  if(!fields[0]&&!fields[1])throw Error('GALLERY_MEMBER_REQUIRED');
  return computeSha256FromBytes(new TextEncoder().encode(JSON.stringify(fields)));
}
