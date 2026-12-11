import 'server-only';
import {readFileSync} from 'fs';
import {join} from 'path';
import {gunzipSync} from 'zlib';
import {createHash} from 'crypto';
import manifest from '@/data/streetview/manifest.json';
import {validateSweepCircle,type SweepCircle,type RoadLine} from './streetViewSweepPlan';
/** Pinned official 2020 road baseline, not a claim that all present-day roads exist here. */
export function readStreetViewRoads(circle:SweepCircle){
 validateSweepCircle(circle);
 const dy=circle.radiusMeters/110000,dx=dy/Math.cos(circle.center.lat*Math.PI/180);
 const selected=manifest.partitions.filter(part=>part.bbox[0]<=circle.center.lng+dx&&part.bbox[2]>=circle.center.lng-dx&&part.bbox[1]<=circle.center.lat+dy&&part.bbox[3]>=circle.center.lat-dy);
 if(!selected.length)throw new Error('STREET_VIEW_ROAD_DATASET_OUTSIDE_COVERAGE');
 const roads:RoadLine[]=[];
 for(const part of selected){
  if(!/^roads-01\d{3}-2020\.json\.gz$/.test(part.name))throw new Error('STREET_VIEW_ROAD_MANIFEST_INVALID');
  const bytes=readFileSync(join(process.cwd(),'src/data/streetview',part.name));
  if(createHash('sha256').update(bytes).digest('hex')!==part.sha256)throw new Error('STREET_VIEW_ROAD_DATASET_HASH_MISMATCH');
  const data=JSON.parse(gunzipSync(bytes).toString('utf8'));
  if(data.roads.length!==part.featureCount)throw new Error('STREET_VIEW_ROAD_DATASET_INVALID');
  roads.push(...data.roads);
 }
 return {roads,sourceUrl:manifest.sourceUrl,sourceZipSha256:manifest.sourceZipSha256,referenceYear:manifest.referenceYear,partitions:selected.map(p=>p.municipality)};
}
