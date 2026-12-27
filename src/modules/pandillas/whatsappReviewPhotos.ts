import type {MemberGalleryKind} from './memberGallery';
export const WA_MEMBER_PHOTO_KINDS={MEMBER_FRONT:'De frente',MEMBER_LEFT:'Perfil izquierdo',MEMBER_RIGHT:'Perfil derecho',MEMBER_FULL_BODY:'Cuerpo completo',MEMBER_GENERAL:'Imagen general',MEMBER_OBJECTS:'Objetos relacionados',MEMBER_TATTOOS:'Tatuajes',MEMBER_DISTINCTIVE_MARKS:'Señas particulares'} as const satisfies Partial<Record<MemberGalleryKind,string>>;
export type WaMemberPhotoKind=keyof typeof WA_MEMBER_PHOTO_KINDS;
export type WaMemberPhotoFile={id:string;kind:WaMemberPhotoKind;file:File};
export type WaMemberPhotoTarget={findingId:string;gangId:string;memberKey:string;memberName:string};
export function validateWaMemberPhotoFiles(files:WaMemberPhotoFile[]){
 if(files.length>80||files.some(p=>!Object.hasOwn(WA_MEMBER_PHOTO_KINDS,p.kind)||p.file.size<1||p.file.size>4194304||!['image/jpeg','image/png'].includes(p.file.type)||p.file.name.length>180||/[\\/\x00-\x1f]/.test(p.file.name))||Object.keys(WA_MEMBER_PHOTO_KINDS).some(kind=>files.filter(p=>p.kind===kind).length>10))throw Error('Selecciona hasta diez fotografías JPG o PNG por categoría, de máximo 4 MiB cada una.');
}
/** Uses the same private, identity-bound gallery as the dossier. Repeating an
 * uncertain upload is idempotent by the server's category/member/content hash. */
export async function uploadWaMemberPhotos(target:WaMemberPhotoTarget,files:WaMemberPhotoFile[],saved:(photo:WaMemberPhotoFile)=>void,fetcher:typeof fetch=fetch){
 validateWaMemberPhotoFiles(files);
 if(!/^[a-f0-9]{64}$/.test(target.memberKey)||!/^[A-Za-z0-9_-]{1,128}$/.test(target.gangId))throw Error('No se confirmó la ficha de destino de las fotografías.');
 for(const photo of files){
  const response=await fetcher('/api/pandillas/gang-gallery',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/octet-stream','x-gang-image':encodeURIComponent(JSON.stringify({gangId:target.gangId,memberKey:target.memberKey,kind:photo.kind,name:photo.file.name}))},body:photo.file}).catch(()=>null);
  const data=await response?.json().catch(()=>null);
  if(!response?.ok||!data?.image||!/^[a-f0-9]{64}$/.test(data.image.id)||data.image.kind!==photo.kind){const reason=response?.status===401?'La sesión venció.':data?.error==='GALLERY_CAPACITY'?'La categoría alcanzó su capacidad.':data?.error==='GALLERY_DENIED'?'No se confirmó el permiso de edición.':'No se confirmó la carga.';throw Error(`${reason} Fotografía: ${photo.file.name}. La ficha y la decisión ya están guardadas; las fotografías pendientes se conservan para reintentar.`);}
  saved(photo);
 }
}
