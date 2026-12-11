export type DossierMapPoint={lat:number;lng:number};
export type DossierPinAddress={municipality:string;neighborhood:string;street:string;exteriorNumber:string};
const label=(value:unknown)=>typeof value==='string'?value.trim().slice(0,200):'';
/** Components must belong to one result. Never borrow a number from a different address. */
export function dossierPinAddress(results:readonly google.maps.GeocoderResult[]|null):DossierPinAddress|null {
 let fallback:DossierPinAddress|null=null;
 for(const row of results??[]){
  if(!row||!Array.isArray(row.address_components))continue;
  const component=(types:string[])=>label(row.address_components.find(item=>item&&Array.isArray(item.types)&&types.some(type=>item.types.includes(type)))?.long_name);
  const street=component(['route']);
  const numbered=['street_address','premise','subpremise'].some(type=>row.types?.includes(type))&&!row.partial_match;
  const address={municipality:component(['administrative_area_level_2','locality']),neighborhood:component(['neighborhood','sublocality_level_1','sublocality']),street,exteriorNumber:street&&numbered?component(['street_number']):''};
  if(street)return address;
  if(address.neighborhood&&!fallback)fallback=address;
 }
 return fallback;
}
export function dossierPointDistance(a:DossierMapPoint,b:DossierMapPoint):number {
 const rad=(n:number)=>n*Math.PI/180,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
 const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
 return 6371000*2*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));
}
export function dossierPointHeading(camera:DossierMapPoint,pin:DossierMapPoint):number {
 const rad=(n:number)=>n*Math.PI/180,a=rad(camera.lat),b=rad(pin.lat),lng=rad(pin.lng-camera.lng);
 return (Math.atan2(Math.sin(lng)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(lng))*180/Math.PI+360)%360;
}
