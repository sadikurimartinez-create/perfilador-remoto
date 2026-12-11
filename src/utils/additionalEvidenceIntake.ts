/** One intake classifies originals; classification never changes their bytes or geometry. */
export function additionalEvidenceKind(file:{name:string;type:string}):'PHOTO'|'DOCUMENT'{
 const mime=file.type.toLowerCase().trim();
 if(mime.startsWith('image/'))return 'PHOTO';
 if(mime && mime!=='application/octet-stream')return 'DOCUMENT';
 return /\.(jpe?g|png|webp|avif|gif|heic|heif|bmp|tiff?)$/i.test(file.name)?'PHOTO':'DOCUMENT';
}
export type EvidenceReferenceLocation={lat:number;lng:number;source:'MANUAL'|'EXIF_GPS'|'DEVICE_GPS'};
export function validateEvidenceReferenceLocation(value:unknown):EvidenceReferenceLocation{
 const point=value as EvidenceReferenceLocation;
 if(!point || typeof point.lat!=='number'||typeof point.lng!=='number'||!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||
  Math.abs(point.lat)>90||Math.abs(point.lng)>180||!['MANUAL','EXIF_GPS','DEVICE_GPS'].includes(point.source))throw Error('EVIDENCE_REFERENCE_LOCATION_INVALID');
 return {lat:point.lat,lng:point.lng,source:point.source};
}
export function sameEvidenceReferenceLocation(a:unknown,b:EvidenceReferenceLocation){
 try{const point=validateEvidenceReferenceLocation(a);return point.lat===b.lat&&point.lng===b.lng&&point.source===b.source;}catch{return false;}
}
export const ADDITIONAL_EVIDENCE_CONTEXT_MINIMUM=10;
export function additionalEvidenceContext(value:unknown):string{
 const context=typeof value==='string'?value.trim():'';
 if(context.length<ADDITIONAL_EVIDENCE_CONTEXT_MINIMUM||context.length>12000||context==='PENDIENTE DE CONTEXTUALIZAR EN GABINETE')throw Error('Describe qué aporta cada archivo al expediente (de 10 a 12,000 caracteres).');
 return context;
}
export function optionalEvidenceReferenceLocation(lat:string,lng:string,source:EvidenceReferenceLocation['source']='MANUAL'):EvidenceReferenceLocation|null{
 if(!lat.trim()&&!lng.trim())return null;
 if(!lat.trim()||!lng.trim())throw Error('Completa ambas coordenadas o deja las dos vacías. La ubicación es opcional.');
 return validateEvidenceReferenceLocation({lat:Number(lat),lng:Number(lng),source});
}
/** Recover old intake drafts without moving territorial or cabinet captures. */
export function isAdditionalCaptureQueueItem(item:any):boolean{
 const metadata=item?.metadata??{};
 return !!item&&!['PHOTO_ALBUM_ADDITIONAL','CABINET_MATERIALIZED'].includes(metadata.inputSurface)
  &&!metadata.territorialRef&&!['START','INTERMEDIATE','END','VERTEX','POINT'].includes(metadata.geometryRole)
  &&!['Nodo Inicial','Nodo Intermedio','Nodo Final','Perímetro','Nodo Principal'].includes(metadata.tipo);
}
