import 'server-only';
import {searchPlacesAround,type PlacesAnalysisResult} from '@/lib/googlePlaces';
import {searchDenueAround,type DenueSearchResult} from '@/lib/denueInegi';
import {perfiladorAnalysisArea,rectorDistance} from '@/utils/perfiladorAnalysisArea';
import {planPerfiladorSweepCoverage} from '@/utils/perfiladorSweepCoverage';
/** Query one rector circle, tiling requests when the DENUE native limit requires it. */
export async function searchPerfiladorCircleProviders(area:NonNullable<ReturnType<typeof perfiladorAnalysisArea>>) {
 const sectors=area.radiusMeters<=5000?[{center:area.center,radiusMeters:area.radiusMeters}]:planPerfiladorSweepCoverage(area.geography);
 const places:Array<PlacesAnalysisResult|null>=[],denue:Array<DenueSearchResult|null>=[];
 for(let start=0;start<sectors.length;start+=6){
  await Promise.all(sectors.slice(start,start+6).map(async sector=>{
   const [p,d]=await Promise.all([searchPlacesAround(sector.center.lat,sector.center.lng,sector.radiusMeters).catch(()=>null),searchDenueAround(sector.center.lat,sector.center.lng,sector.radiusMeters).catch(()=>null)]);
   places.push(p);denue.push(d);
  }));
 }
 if(sectors.length===1)return {places:places[0],denue:denue[0]};
 const within=(p:{lat:number;lng:number})=>rectorDistance(area.center,p)<=area.radiusMeters;
 let p:PlacesAnalysisResult|null=null,d:DenueSearchResult|null=null;
 if(places.every(Boolean)){
  const rows=places as PlacesAnalysisResult[];
  const category=(key:'escuelas'|'expendiosAlcohol'|'chatarrerasOTalleres'|'otros')=>[...new Map(rows.flatMap(row=>row[key]).filter(within).map(item=>[item.placeId,item])).values()];
  const base=rows[0];
  p={...base,escuelas:category('escuelas'),expendiosAlcohol:category('expendiosAlcohol'),chatarrerasOTalleres:category('chatarrerasOTalleres'),otros:category('otros'),query:{...area.center,radiusMeters:area.radiusMeters}};
  if(base.acquisition)p.acquisition={...base.acquisition,received:rows.reduce((n,r)=>n+(r.acquisition?.received??0),0),accepted:p.escuelas.length+p.expendiosAlcohol.length+p.chatarrerasOTalleres.length+p.otros.length,pagesFetched:rows.reduce((n,r)=>n+(r.acquisition?.pagesFetched??0),0),status:rows.some(row=>row.acquisition?.status==='PARTIAL')?'PARTIAL':'SUCCESS',resultLimitReached:rows.some(row=>row.acquisition?.resultLimitReached),inventoryComplete:false};
 }
 if(denue.every(Boolean)){
  const rows=denue as DenueSearchResult[];
  d={...rows[0],unidades:[...new Map(rows.flatMap(row=>row.unidades).filter(within).map(item=>[item.id,item])).values()],query:{...area.center,radiusMeters:area.radiusMeters,condition:'todos'},coverage:rows.reduce((a,row)=>({received:a.received+row.coverage.received,invalid:a.invalid+row.coverage.invalid,outsideRadius:a.outsideRadius+row.coverage.outsideRadius,duplicates:a.duplicates+row.coverage.duplicates}),{received:0,invalid:0,outsideRadius:0,duplicates:0})};
 }
 return {places:p,denue:d};
}
