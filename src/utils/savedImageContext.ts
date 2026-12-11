export function savedImageContext(item:any):string {
 const value=item?.contextoUsuario||item?.comentario||item?.context||item?.observaciones_visual||(item?.origenRevision==='MANUAL'?item?.descripcion:'');
 if(item?.requiresContext===true)return '';
 return typeof value==='string'?value.trim():'';
}
