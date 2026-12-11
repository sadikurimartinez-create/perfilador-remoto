import 'server-only';
import {createHash} from 'crypto';
export function canonicalAnalysisValue(value:unknown):string{
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return `[${value.map(canonicalAnalysisValue).join(',')}]`;
  return `{${Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${JSON.stringify(k)}:${canonicalAnalysisValue(v)}`).join(',')}}`;
}
export const analysisFingerprint=(value:unknown)=>createHash('sha256').update(canonicalAnalysisValue(value)).digest('hex');
