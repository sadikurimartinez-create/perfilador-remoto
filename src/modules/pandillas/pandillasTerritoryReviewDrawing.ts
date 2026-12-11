import {calculateTerritorySweepEnvelope,type ReportTerritoryGeometry,type TerritorySweepEnvelope} from './pandillasTerritoryGeometry';
export function territoryReviewDrawing(regions:Array<{id:string;geometry:ReportTerritoryGeometry;envelope:TerritorySweepEnvelope}>){
 if(!regions.length||regions.length>20)throw Error('TERRITORY_DRAWING_INVALID');
 let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;
 for(const r of regions){
  const e=calculateTerritorySweepEnvelope(r.geometry,{interiorReference:r.envelope.center});
  if(e.radiusMeters!==r.envelope.radiusMeters)throw Error('TERRITORY_DRAWING_INVALID');
  const latPad=e.radiusMeters/110574,lngPad=e.radiusMeters/(111320*Math.cos(e.center.lat*Math.PI/180));
  west=Math.min(west,e.bounds.west,e.center.lng-lngPad);east=Math.max(east,e.bounds.east,e.center.lng+lngPad);
  south=Math.min(south,e.bounds.south,e.center.lat-latPad);north=Math.max(north,e.bounds.north,e.center.lat+latPad);
 }
 const cos=Math.cos((north+south)/2*Math.PI/180),scale=Math.min(760/((east-west)*cos),440/(north-south));
 const px=(lng:number)=>20+(lng-west)*cos*scale,py=(lat:number)=>460-(lat-south)*scale;
 const round=(n:number)=>Number(n.toFixed(3));
 return regions.map(r=>{
  const parts=r.geometry.type==='Polygon'?[r.geometry.coordinates]:r.geometry.coordinates,e=r.envelope;
  return {id:r.id,paths:parts.map(part=>part.map(ring=>ring.map(([lng,lat],i)=>(i?'L':'M')+round(px(lng))+' '+round(py(lat))).join(' ')+' Z').join(' ')),
   center:{x:round(px(e.center.lng)),y:round(py(e.center.lat))},centroid:{x:round(px(e.centroid.lng)),y:round(py(e.centroid.lat))},
   circle:{rx:round(e.radiusMeters/(111320*Math.cos(e.center.lat*Math.PI/180))*cos*scale),ry:round(e.radiusMeters/110574*scale)}};
 });
}
