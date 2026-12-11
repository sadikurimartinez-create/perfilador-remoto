import 'server-only';
import {readFile} from 'fs/promises';
import {join} from 'path';
import {gunzipSync} from 'zlib';
import {createHash} from 'crypto';
import {readDcahBaseCartographyAuthorization} from './pandillasDcahBaseCartographyAuthorization';
import {parseInfluenceChoice} from '@/modules/pandillas/pandillasInfluenceSelection';
import type {ReportTerritoryGeometry} from '@/modules/pandillas/pandillasTerritoryGeometry';
import roadsManifest from '@/data/inegi-vialidades/manifest.json';
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
/** Same witnessed source bytes as the SQL reader, for cartographic sheet context only.
 * Does not create gang associations, modify SQL permissions or enable sweeps. */
export async function readExecutiveColonyGeometry(choice:unknown,includeRoads=true){
 const selected=parseInfluenceChoice(choice),authorization=readDcahBaseCartographyAuthorization();
 const compressed=await readFile(join(process.cwd(),'src/data/dcah/dcah-2025-01.reference.geojson.gz'));
 if(hash(compressed)!=='c51b2d60d9be667c839562a5c78fb1a370cf325aef21680209522f0e23cf2d57')throw Error('EXECUTIVE_MAP_INTEGRITY');
 const bytes=gunzipSync(compressed,{maxOutputLength:16*1024*1024});
 if(hash(bytes)!==authorization.derivedAssetSha256)throw Error('EXECUTIVE_MAP_INTEGRITY');
 const collection=JSON.parse(bytes.toString('utf8'));
 if(collection.type!=='FeatureCollection'||collection.features.length!==authorization.featureCount)throw Error('EXECUTIVE_MAP_INTEGRITY');
 const matches=collection.features.filter((feature:any)=>feature.id===selected.cvegeo&&feature.properties.cvegeo===selected.cvegeo&&feature.properties.municipalityCode===selected.municipalityCode);
 if(matches.length!==1)throw Error('EXECUTIVE_MAP_UNAVAILABLE');
 const geometry=matches[0].geometry as ReportTerritoryGeometry,coordinates:number[][]=[];
 if(!includeRoads)return {label:matches[0].properties.name as string,geometry,roads:[] as {name:string;lines:number[][][]}[]};
 const collect=(value:any)=>{if(Array.isArray(value)&&typeof value[0]==='number')coordinates.push(value);else if(Array.isArray(value))value.forEach(collect);};collect(geometry.coordinates);
 const west=Math.min(...coordinates.map(p=>p[0]))-.012,east=Math.max(...coordinates.map(p=>p[0]))+.012,south=Math.min(...coordinates.map(p=>p[1]))-.01,north=Math.max(...coordinates.map(p=>p[1]))+.01;
 const entry=roadsManifest.items.find(row=>row.municipalityCode===selected.municipalityCode);
 if(!entry)throw Error('EXECUTIVE_ROADS_UNAVAILABLE');
 const roadsCompressed=await readFile(join(process.cwd(),'src/data/inegi-vialidades',entry.file));
 if(hash(roadsCompressed)!==entry.sha256)throw Error('EXECUTIVE_ROADS_INTEGRITY');
 const roadsBytes=gunzipSync(roadsCompressed,{maxOutputLength:32*1024*1024});
 if(hash(roadsBytes)!==entry.uncompressedSha256)throw Error('EXECUTIVE_ROADS_INTEGRITY');
 const roads=JSON.parse(roadsBytes.toString('utf8')).filter((road:any)=>road.geometry?.type==='MultiLineString'&&road.geometry.coordinates.some((line:number[][])=>line.some(p=>p[0]>=west&&p[0]<=east&&p[1]>=south&&p[1]<=north))).map((road:any)=>({name:road.name as string,lines:road.geometry.coordinates as number[][][]}));
 return {label:matches[0].properties.name as string,geometry,roads};
}
