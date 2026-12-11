import 'server-only';
import {readFile} from 'fs/promises';
import path from 'path';
import {createHash} from 'crypto';
import {gunzipSync} from 'zlib';
import manifest from '@/data/inegi-vialidades/manifest.json';

export type InegiRoad={id:string;name:string;geometry:{type:'MultiLineString';coordinates:number[][][]}};
/** Public reference data only. Its presence grants no project or sweep permission. */
export async function readInegiRoadPackage(code:string):Promise<InegiRoad[]> {
  const entry=manifest.items.find(item=>item.municipalityCode===code);
  if(!entry||entry.file!==`${code}.json.gz`||!/^\d{3}$/.test(code))throw Error('INEGI_PACKAGE_UNAVAILABLE');
  const bytes=await readFile(path.join(process.cwd(),'src/data/inegi-vialidades',entry.file));
  if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('INEGI_PACKAGE_INVALID');
  const raw=gunzipSync(bytes,{maxOutputLength:128*1024*1024});
  if(createHash('sha256').update(raw).digest('hex')!==entry.uncompressedSha256)throw Error('INEGI_PACKAGE_INVALID');
  const roads=JSON.parse(raw.toString('utf8'));
  if(!Array.isArray(roads)||roads.length!==entry.roads||roads.length>100000)throw Error('INEGI_PACKAGE_INVALID');
  return roads;
}
