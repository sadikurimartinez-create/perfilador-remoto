import {DIAGNOSTIC_SEARCH_TERMS} from './diagnosticSearchTerms';
import type {GoogleWebSource,GoogleWebCitation} from '@/lib/googleWebGrounding';
import {safeSupplementUrl} from './polygonDiagnosticSupplements';
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const topic=/\b(rinas?|pandillas?|enfrentamientos?|peleas?|violencia|violentos?|homicidios?|lesiones|delitos?|detenidos?|agresiones?|balaceras?)\b/;
/** Relevance is an admission filter, never corroboration or geolocation. Full evidence stays private. */
export function selectDiagnosticWebReferences(result:{sources:GoogleWebSource[];citations:GoogleWebCitation[]},colony:string,relatedNames:string[]=[]){
 const citations=result.citations.filter(c=>{
  const text=normalize(result.citations.filter(q=>q.sourceIds.some(id=>c.sourceIds.includes(id))).map(q=>q.text).join(' ')+' '+result.sources.filter(s=>c.sourceIds.includes(s.id)).map(s=>s.title).join(' '));
  return (topic.test(text)||DIAGNOSTIC_SEARCH_TERMS.some(term=>(' '+text+' ').includes(' '+normalize(term)+' ')))&&[colony,...relatedNames].some(name=>normalize(name)&&(' '+text+' ').includes(' '+normalize(name)+' '));
 });
 const seen=new Map<string,string>(),aliases=new Map<string,string>(),sources=result.sources.filter(s=>{
  const safe=safeSupplementUrl(s.url);if(!safe||!citations.some(c=>c.sourceIds.includes(s.id)))return false;
  if(/current time|time information|hora actual|weather|pronostico del tiempo/i.test(s.title))return false;
  const url=new URL(safe);url.hash='';for(const key of [...url.searchParams.keys()])if(/^utm_|^(gclid|fbclid)$/i.test(key))url.searchParams.delete(key);url.searchParams.sort();
  const prior=seen.get(url.href);aliases.set(s.id,prior??s.id);if(prior)return false;seen.set(url.href,s.id);return true;
 });
 const ids=new Set(sources.map(s=>s.id)),unique=new Set<string>();
 return {sources,citations:citations.flatMap(c=>{const sourceIds=[...new Set(c.sourceIds.map(id=>aliases.get(id)??id).filter(id=>ids.has(id)))];const key=normalize(c.text)+'|'+[...sourceIds].sort().join(',');if(!sourceIds.length||unique.has(key))return [];unique.add(key);return [{...c,sourceIds}];}),excluded:result.sources.length-sources.length};
}
