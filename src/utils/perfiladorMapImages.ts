import {geographicEvidenceCoordinates,geographicEvidenceRole,geographicEvidenceOrder} from './geographicEvidencePresentation';
import {perfiladorEvidence} from './perfiladorEvidenceScope';
export function perfiladorMapImages(items:any[]){
 const active=perfiladorEvidence(items).filter(p=>!p.deleted&&!p.replacedByInitialPhotoId);
 const seen=new Set<string>();const located:any[]=[],unlocated:any[]=[];
 for(const p of active){const id=p.sourceDocumentId||p.id;if(!id||seen.has(id))continue;seen.add(id);const position=geographicEvidenceCoordinates(p);if(position)located.push({...p,id,lat:position.lat,lng:position.lng});else unlocated.push(p);}
 return {located,unlocated};
}
export interface PhotoMapGeography {geometryType?:string;geographyId?:string;polygonCoords?:{lat:number;lng:number}[]}
export interface MapPhotoGroup {key:string;position:{lat:number;lng:number};photos:any[];vertexOrder?:number}
export function groupMapImages(items:any[],geography?:PhotoMapGeography){
 const groups=new Map<string,MapPhotoGroup>();
 const polygon=geography?.polygonCoords,first=polygon?.[0],last=polygon?.[polygon.length-1];
 const vertexCount=(polygon?.length??0)-(polygon&&polygon.length>1&&first?.lat===last?.lat&&first?.lng===last?.lng?1:0);
 for(const photo of perfiladorMapImages(items).located){
  const order=geographicEvidenceOrder(photo),point=order&&order<=vertexCount?polygon?.[order-1]:undefined;
  const vertex=geographicEvidenceRole(photo)==='VERTEX'&&photo.territorialRef?.role==='VERTEX'&&point&&/^(POLYGON|POLIGONO)$/i.test(geography?.geometryType||'')&&(!geography?.geographyId||!photo.geographyId||geography.geographyId===photo.geographyId)&&Number.isFinite(point.lat)&&Number.isFinite(point.lng);
  const position=vertex?{lat:point.lat,lng:point.lng}:{lat:photo.lat,lng:photo.lng};
  const key=vertex?'vertex-'+order:position.lat.toFixed(7)+','+position.lng.toFixed(7);
  if(!groups.has(key))groups.set(key,{key,position,photos:[],...(vertex?{vertexOrder:order!}:{})});groups.get(key)!.photos.push(photo);
 }
 return [...groups.values()];
}
