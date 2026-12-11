import {perfiladorAnalysisArea,rectorDistance} from './perfiladorAnalysisArea';
import {getCanonicalGeographyCoordinates,corridorVertexRole,type CanonicalProjectGeography} from './canonicalProjectGeography';
import {geographicEvidenceOrder,geographicEvidenceRole} from './geographicEvidencePresentation';
import {perfiladorMapImages} from './perfiladorMapImages';
import {cumulativeSourceReview} from './perfiladorCumulativeGovernance';
export type MapPoint={lat:number;lng:number};
export function validMapPoint(point:any):point is MapPoint{return typeof point?.lat==='number'&&typeof point?.lng==='number'&&Number.isFinite(point.lat)&&Number.isFinite(point.lng)&&Math.abs(point.lat)<=90&&Math.abs(point.lng)<=180;}
export function pointInPerfiladorCircle(point:unknown,geography:CanonicalProjectGeography|null|undefined){const area=perfiladorAnalysisArea({canonicalGeography:geography});return !!area&&validMapPoint(point)&&rectorDistance(area.center,point)<=area.radiusMeters;}
/** Explicit map placement or uploaded field evidence can remain outside the
 * circle. An automatic result never inherits that exception from being a POI. */
export function automaticMapEvidence(item:any){
 if(item?.gpsSource==='POI_MAPA'||item?.gpsSource==='VERTICE_MAPA'||item?.evidenceType==='GEOGRAPHIC_VECTOR'||item?.captureOrigin==='USER_UPLOAD'||item?.captureOrigin==='FIELD_CAMERA')return false;
 if(item?.isAutomaticCapture===true||item?.captureMode==='AUTOMATIC')return true;
 const origin=[item?.origin,item?.source,item?.sourceProvider,item?.fuente,item?.tipo,item?.captureOrigin,item?.initialEvidenceOrigin].filter(v=>typeof v==='string').join(' ');
 return /barrido|automatic|denue|scince|osint|google.?places/i.test(origin);
}
export interface PerfiladorEvidencePin {key:string;position:MapPoint;label:string;role:string;photos:any[];nodeOrder?:number;outsideCircle:boolean;automatic:boolean}
export function projectMapEvidencePins(items:any[],geography:CanonicalProjectGeography|null|undefined,projectId:string){
 const area=perfiladorAnalysisArea({canonicalGeography:geography}),coordinates=getCanonicalGeographyCoordinates(geography),points=coordinates.length>1&&coordinates[0].lat===coordinates.at(-1)!.lat&&coordinates[0].lng===coordinates.at(-1)!.lng?coordinates.slice(0,-1):coordinates;
 const nodes:PerfiladorEvidencePin[]=area?points.map((position,index)=>{const role=geography?.type==='POLYGON'?'VERTEX':geography?.type==='CORRIDOR'?corridorVertexRole(index,points.length):'POINT';const label=role==='VERTEX'?'V'+(index+1):role==='START'?'NI':role==='END'?'NF':role==='INTERMEDIATE'?'NM'+(index+1):'P';return {key:'node-'+(index+1),position,label,role,photos:[],nodeOrder:index+1,outsideCircle:false,automatic:false};}):[];
 const independent=new Map<string,PerfiladorEvidencePin>(),source=perfiladorMapImages(items.filter(p=>!p.lifecycleDeletionPending&&(!p.projectId||p.projectId===projectId)&&(!p.expedienteId||p.expedienteId===projectId)&&!cumulativeSourceReview(p).excludedFromAnalyticalUse));
 let omittedAutomatic=0;
 for(const photo of source.located){const automatic=automaticMapEvidence(photo),inside=!!area&&validMapPoint(photo)&&rectorDistance(area.center,photo)<=area.radiusMeters;if(automatic&&!inside){omittedAutomatic++;continue;}
  const order=geographicEvidenceOrder(photo,geography),role=geographicEvidenceRole(photo),node=order?nodes[order-1]:undefined;
  const bound=node&&photo.territorialRef?.role===role&&role===node.role&&(!photo.geographyId||photo.geographyId===geography?.geographyId);
  if(bound){node.photos.push(photo);continue;}
  const key=photo.lat.toFixed(7)+','+photo.lng.toFixed(7);if(!independent.has(key))independent.set(key,{key:'evidence-'+key,position:{lat:photo.lat,lng:photo.lng},label:'EA',role:'NONE',photos:[],outsideCircle:!!area&&!inside,automatic});independent.get(key)!.photos.push(photo);
 }
 const pins=[...nodes,...independent.values()];return {pins,area,omittedAutomatic,unlocated:source.unlocated.length,manualOutside:pins.filter(p=>p.outsideCircle&&!p.automatic).length};
}
export type EvidenceMapSymbol='school'|'bar'|'food'|'pharmacy'|'health'|'hotel'|'bank'|'shop'|'camera'|'document'|'search'|'place';
const drawings:Record<EvidenceMapSymbol,string>={
 school:'M8 10h6v9H8z M14 10h6v9h-6 M14 10v9',bar:'M9 9h10l-5 6z M14 15v5 M11 20h6',food:'M9 9v6 M7 9v4h4V9 M9 15v6 M18 9v12 M18 9c-4 3-4 6 0 6',pharmacy:'M12 9h4v4h4v4h-4v4h-4v-4H8v-4h4z',health:'M12 9h4v4h4v4h-4v4h-4v-4H8v-4h4z',hotel:'M7 13h14v7 M7 10v12 M7 18h14 M10 11h4v5h-4z',bank:'M7 12l7-5 7 5z M9 13v7 M14 13v7 M19 13v7 M7 21h14',shop:'M7 11h14l-1-4H8z M8 12v9h12v-9 M12 16h4v5',camera:'M7 11h4l1-3h4l1 3h4v10H7z M17 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',document:'M9 7h7l4 4v11H9z M16 7v5h4 M12 15h5 M12 18h5',search:'M17 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 16l5 5',place:'M9 9h10v10H9z M7 7h4 M7 7v4 M17 7h4v4 M7 17v4h4 M17 21h4v-4'};
export function denueMapSymbol(activity:unknown):EvidenceMapSymbol{const code=String(activity??'');if(/^611/.test(code))return 'school';if(code==='722412')return 'bar';if(/^722/.test(code))return 'food';if(/^46411/.test(code))return 'pharmacy';if(/^62[123]/.test(code))return 'health';if(/^721/.test(code))return 'hotel';if(/^52[12]/.test(code))return 'bank';return 'shop';}
export function evidenceMapSymbol(photo:any):EvidenceMapSymbol{return /pdf|document|audio|video/i.test(String(photo?.mimeType??photo?.type??photo?.evidenceType??''))?'document':photo?.evidenceType==='GEOGRAPHIC_VECTOR'?'place':'camera';}
/** Fixed vector geometry only: names, HTML and source text never enter the SVG. */
export function perfiladorMapIcon(symbol:EvidenceMapSymbol,geographicLabel=false){const svg='<svg xmlns="http://www.w3.org/2000/svg" width="28" height="38" viewBox="0 0 28 38"><path d="M14 37C11 31 1 24 1 14a13 13 0 0 1 26 0c0 10-10 17-13 23z" fill="'+(symbol==='search'?'#0f766e':symbol==='camera'||symbol==='document'?'#0369a1':'#087f8c')+'" stroke="white" stroke-width="1.5"/>'+(geographicLabel?'':'<path d="'+drawings[symbol]+'" fill="none" stroke="white" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>')+'</svg>';return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);}
