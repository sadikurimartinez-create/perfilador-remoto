/** Geometry calculations only. These functions do not admit a boundary as official,
 * authorize access, repair topology, or turn nominal associations into territories. */
export type TerritoryPosition = [number, number]; // GeoJSON: longitude, latitude
export type ReportTerritoryGeometry =
  | {type:'Polygon';coordinates:TerritoryPosition[][]}
  | {type:'MultiPolygon';coordinates:TerritoryPosition[][][]};
export interface TerritorySweepEnvelope {
  centroid:{lat:number;lng:number};
  center:{lat:number;lng:number};
  centerMethod:'GEOMETRIC_CENTROID'|'INTERIOR_REFERENCE';
  centroidMethod:'PLANAR_AREA_EPSG4326';
  radiusMeters:number;
  radiusMethod:'CONSERVATIVE_BOUNDING_BOX_CORNERS';
  distanceModel:'WGS84_CURVATURE_UPPER_BOUND';
  bounds:{south:number;north:number;west:number;east:number};
  partCount:number; holeCount:number;
  limitations:readonly string[];
}
// Maximum WGS84 principal radius of curvature. A spherical distance scaled by
// this radius bounds the ellipsoidal geodesic and the usual map sphere above.
const WGS84_FLATTENING=1/298.257223563;
const EARTH_RADIUS=6378137/Math.sqrt(1-WGS84_FLATTENING*(2-WGS84_FLATTENING));
const rad=(angle:number)=>angle*Math.PI/180;
/** Conservative horizontal distance bound, not a surveyed point distance. */
export function territoryDistanceMeters(a:{lat:number;lng:number},b:{lat:number;lng:number}):number {
  const dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 2*EARTH_RADIUS*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));
}
function invalid():never {throw new Error('REPORT_TERRITORY_GEOMETRY_INVALID');}
function ringLocation(point:{lat:number;lng:number},ring:TerritoryPosition[]):-1|0|1 {
  let inside=false;
  for(let i=1;i<ring.length;i++) {
    const [ax,ay]=ring[i-1],[bx,by]=ring[i];
    const cross=(point.lng-ax)*(by-ay)-(point.lat-ay)*(bx-ax);
    if(cross===0&&point.lng>=Math.min(ax,bx)&&point.lng<=Math.max(ax,bx)
      &&point.lat>=Math.min(ay,by)&&point.lat<=Math.max(ay,by))return 0;
    if((ay>point.lat)!==(by>point.lat)&&point.lng<(bx-ax)*(point.lat-ay)/(by-ay)+ax)inside=!inside;
  }
  return inside?1:-1;
}
/** Deliberately regional: excludes poles, antimeridian and non-local geometries.
 * Topological validity and provenance must be checked independently by the server. */
export function calculateTerritorySweepEnvelope(value:unknown,options:{interiorReference?:{lat:number;lng:number}}={}):TerritorySweepEnvelope {
  if(!value||typeof value!=='object')return invalid();
  const geometry=value as ReportTerritoryGeometry;
  if(!['Polygon','MultiPolygon'].includes(geometry.type)||!Array.isArray(geometry.coordinates))return invalid();
  const parts=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  if(!parts.length||parts.length>1000)return invalid();
  let south=Infinity,north=-Infinity,west=Infinity,east=-Infinity;
  let weightedX=0,weightedY=0,totalArea=0,holeCount=0,pointCount=0;
  for(const rings of parts) {
    if(!Array.isArray(rings)||!rings.length)return invalid();
    let partArea=0;
    for(let index=0;index<rings.length;index++) {
      const ring=rings[index];
      if(!Array.isArray(ring)||ring.length<4)return invalid();
      pointCount+=ring.length;
      if(pointCount>200000)return invalid();
      for(const p of ring) {
        if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)
          ||p[0]<-103||p[0]>-101||p[1]<20||p[1]>23)return invalid();
        south=Math.min(south,p[1]);north=Math.max(north,p[1]);
        west=Math.min(west,p[0]);east=Math.max(east,p[0]);
      }
      const first=ring[0],last=ring[ring.length-1];
      if(first[0]!==last[0]||first[1]!==last[1])return invalid();
      // Translate before shoelace to avoid cancellation for small polygons.
      let area2=0,xMoment=0,yMoment=0;
      for(let i=1;i<ring.length;i++) {
        const ax=ring[i-1][0]-first[0],ay=ring[i-1][1]-first[1];
        const bx=ring[i][0]-first[0],by=ring[i][1]-first[1];
        const cross=ax*by-bx*ay;
        area2+=cross;xMoment+=(ax+bx)*cross;yMoment+=(ay+by)*cross;
      }
      if(!Number.isFinite(area2)||Math.abs(area2)<1e-15)return invalid();
      const area=Math.abs(area2)/2*(index===0?1:-1);
      partArea+=area;totalArea+=area;
      weightedX+=(first[0]+xMoment/(3*area2))*area;
      weightedY+=(first[1]+yMoment/(3*area2))*area;
      if(index>0)holeCount++;
    }
    if(partArea<=0)return invalid();
  }
  if(totalArea<=0||east-west>1||north-south>1)return invalid();
  const centroid={lat:weightedY/totalArea,lng:weightedX/totalArea};
  if(!Number.isFinite(centroid.lat)||!Number.isFinite(centroid.lng)
    ||centroid.lat<south||centroid.lat>north||centroid.lng<west||centroid.lng>east)return invalid();
  const contains=(point:{lat:number;lng:number})=>parts.some(rings=>ringLocation(point,rings[0])===1
    &&rings.slice(1).every(ring=>ringLocation(point,ring)===-1));
  const reference=options.interiorReference;
  if(reference!==undefined&&(!reference||!Number.isFinite(reference.lat)||!Number.isFinite(reference.lng)||!contains(reference)))
    throw new Error('REPORT_TERRITORY_CENTER_INVALID');
  let center={...centroid},centerMethod:TerritorySweepEnvelope['centerMethod']='GEOMETRIC_CENTROID';
  if(!contains(centroid)) {
    if(!reference)throw new Error('REPORT_TERRITORY_INTERIOR_REFERENCE_REQUIRED');
    center={lat:reference.lat,lng:reference.lng};centerMethod='INTERIOR_REFERENCE';
  }
  // For a local northern-hemisphere box and centre inside it, spherical distance
  // reaches its maximum at a corner. Covering that box covers every component.
  const radiusMeters=Math.ceil(Math.max(...[south,north].flatMap(lat=>
    [west,east].map(lng=>territoryDistanceMeters(center,{lat,lng})))));
  return {centroid,center,centerMethod,centroidMethod:'PLANAR_AREA_EPSG4326',radiusMeters,
    radiusMethod:'CONSERVATIVE_BOUNDING_BOX_CORNERS',distanceModel:'WGS84_CURVATURE_UPPER_BOUND',bounds:{south,north,west,east},partCount:parts.length,holeCount,
    limitations:[centerMethod==='INTERIOR_REFERENCE'?'El centroide geométrico queda fuera del interior; se usó una referencia interior sin alterar el polígono.':'El centro del barrido corresponde al centroide geométrico interior.',
      'Radio conservador que cubre la envolvente geográfica; incluye áreas externas a la colonia y no es un círculo mínimo.',
      'El cálculo no acredita procedencia, validez topológica ni autorización institucional.']};
}
