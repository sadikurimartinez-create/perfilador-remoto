import {buildExecutiveCanonicalTerritorialMapSpec} from './executiveCanonicalTerritorialMap';
import {deserializeCanonicalGeographyFromFirestore,getCanonicalGeographyCoordinates} from './canonicalProjectGeography';
import type {ScinceCoverMapPlan} from './scinceReportCover';

/** Reuses the canonical map builder; no inferred points or replacement geography. */
export function contextualTerritorialMapUrl(plan:ScinceCoverMapPlan):string{
 const source=buildExecutiveCanonicalTerritorialMapSpec(plan.geography);
 if(!source)throw Error('CONTEXT_MAP_CANONICAL_GEOGRAPHY_REQUIRED');
 const url=new URL(source.imageUrl,'https://institutional.invalid');
 url.searchParams.set('center',plan.cartography.viewport.center.lat+','+plan.cartography.viewport.center.lng);
 url.searchParams.set('zoom',String(plan.cartography.viewport.zoom));
 const area=deserializeCanonicalGeographyFromFirestore(plan.analysisArea.geometry);
 if(!area)throw Error('CONTEXT_MAP_AREA_REQUIRED');
 const boundary=getCanonicalGeographyCoordinates(area).map(p=>p.lat.toFixed(6)+','+p.lng.toFixed(6));
 url.searchParams.append('path','color:0x3975acbb|fillcolor:0x3975ac20|weight:2|'+boundary.join('|'));
 if(url.toString().length>16000)throw Error('CONTEXT_MAP_URL_TOO_LONG');
 return url.pathname+url.search;
}
