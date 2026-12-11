import {calculateTerritorySweepEnvelope,type ReportTerritoryGeometry,type TerritorySweepEnvelope} from './pandillasTerritoryGeometry';

/** Acquisition windows cover the unchanged analytical geometry, including every part.
 * Census blocks can have a combined centroid in a road or a gap between blocks. */
export function diagnosticSupplementEnvelope(geometry:ReportTerritoryGeometry):TerritorySweepEnvelope {
 try{return calculateTerritorySweepEnvelope(geometry);}catch(error){
  if(!(error instanceof Error)||error.message!=='REPORT_TERRITORY_INTERIOR_REFERENCE_REQUIRED')throw error;
 }
 const parts=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
 for(const rings of parts){
  try{const part=calculateTerritorySweepEnvelope({type:'Polygon',coordinates:rings});return calculateTerritorySweepEnvelope(geometry,{interiorReference:part.center});}
  catch(error){if(!(error instanceof Error)||!['REPORT_TERRITORY_INTERIOR_REFERENCE_REQUIRED','REPORT_TERRITORY_CENTER_INVALID'].includes(error.message))throw error;}
  // A horizontal scan between vertex heights yields interior intervals even for
  // concave blocks or blocks whose own centroid falls inside a hole.
  const ys=[...new Set(rings[0].map(p=>p[1]))].sort((a,b)=>a-b),middle=Math.max(1,Math.floor(ys.length/2));
  const lat=(ys[middle-1]+ys[middle])/2,crossings:number[]=[];
  for(const ring of rings)for(let i=1;i<ring.length;i++){
   const a=ring[i-1],b=ring[i];if((a[1]>lat)!==(b[1]>lat))crossings.push(a[0]+(lat-a[1])*(b[0]-a[0])/(b[1]-a[1]));
  }
  crossings.sort((a,b)=>a-b);
  for(let i=0;i+1<crossings.length;i+=2){
   if(crossings[i+1]<=crossings[i])continue;
   try{return calculateTerritorySweepEnvelope(geometry,{interiorReference:{lat,lng:(crossings[i]+crossings[i+1])/2}});}
   catch(error){if(!(error instanceof Error)||error.message!=='REPORT_TERRITORY_CENTER_INVALID')throw error;}
  }
 }
 throw Error('REPORT_TERRITORY_INTERIOR_REFERENCE_REQUIRED');
}
