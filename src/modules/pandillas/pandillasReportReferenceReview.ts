import type {ReportEvidenceView} from './pandillasReportEvidenceContract';
export interface ReportReferenceReview {
 schemaVersion:'PANDILLAS_REFERENCE_REVIEW_V1';status:'REFERENCE_RECONCILIATION_ONLY';reviewStatus:'PENDING_REVIEW';publicationAllowed:false;
 inspectedReferences:number;uninspectedReferences:number;invalidUrls:number;uniqueNormalizedUrls:number;repeatedUrlGroups:number;
 differingPublicationDateGroups:number;unknownPublicationDates:number;withinPublicationPeriod:number;outsidePublicationPeriod:number;
 periodBasis:'PROVIDED_PUBLICATION_DATE_UTC_NOT_EVENT_DATE';independentEvents:null;independentSources:null;
 repeatedGroups:Array<{url:string;occurrences:number;channels:string[];publicationDatesDiffer:boolean;providedDates:string[];omittedProvidedDates:number}>;
 omittedRepeatedGroups:number;
}
/** Candidate URL identity only: no redirects, scraping, semantic event matching,
 * independent corroboration, inferred dates or external/provider requests. */
export function normalizeReportReferenceUrl(value:unknown):string|null {
 try{if(typeof value!=='string'||value.length>2000)return null;const u=new URL(value);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return null;u.hash='';
  for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key)||/^(fbclid|gclid)$/i.test(key))u.searchParams.delete(key);
  u.searchParams.sort();return u.href;
 }catch{return null;}
}
export function reviewReportReferences(values:ReportEvidenceView[],from:string,to:string):ReportReferenceReview {
 const valid=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 if(!valid(from)||!valid(to)||from>to||!Array.isArray(values)||values.length>5)throw Error('REPORT_REFERENCE_REVIEW_INVALID');
 const groups=new Map<string,{occurrences:number;channels:Set<string>;dates:Set<string>}>();
 let inspectedReferences=0,uninspectedReferences=0,invalidUrls=0,unknownPublicationDates=0,withinPublicationPeriod=0,outsidePublicationPeriod=0;
 for(const view of values){
  if(view.status==='FAILED'||!['google','rss'].includes(view.source))continue;
  const p=view.payload as any,refs=view.source==='google'?p?.sources:p?.acquisition?.articles;if(!Array.isArray(refs))continue;
  uninspectedReferences+=Math.max(0,refs.length-200);
  for(const ref of refs.slice(0,200)){
   inspectedReferences++;const url=normalizeReportReferenceUrl(view.source==='google'?ref?.url:ref?.link);
   if(!url){invalidUrls++;continue;}
   let group=groups.get(url);if(!group){group={occurrences:0,channels:new Set(),dates:new Set()};groups.set(url,group);}
   group.occurrences++;group.channels.add(view.source);
   // Google grounding does not establish publication dates from model text.
   const timestamp=view.source==='rss'&&typeof ref?.publishedAt==='string'?Date.parse(ref.publishedAt):NaN;
   if(!Number.isFinite(timestamp)){unknownPublicationDates++;continue;}
   const date=new Date(timestamp).toISOString(),day=date.slice(0,10);group.dates.add(date);
   if(day>=from&&day<=to)withinPublicationPeriod++;else outsidePublicationPeriod++;
  }
 }
 const repeated=[...groups.entries()].filter(([,group])=>group.occurrences>1).sort(([a],[b])=>a.localeCompare(b));
 return {schemaVersion:'PANDILLAS_REFERENCE_REVIEW_V1',status:'REFERENCE_RECONCILIATION_ONLY',reviewStatus:'PENDING_REVIEW',publicationAllowed:false,
  inspectedReferences,uninspectedReferences,invalidUrls,uniqueNormalizedUrls:groups.size,repeatedUrlGroups:repeated.length,
  differingPublicationDateGroups:repeated.filter(([,group])=>group.dates.size>1).length,unknownPublicationDates,withinPublicationPeriod,outsidePublicationPeriod,
  periodBasis:'PROVIDED_PUBLICATION_DATE_UTC_NOT_EVENT_DATE',independentEvents:null,independentSources:null,
  repeatedGroups:repeated.slice(0,20).map(([url,group])=>({url,occurrences:group.occurrences,channels:[...group.channels].sort(),publicationDatesDiffer:group.dates.size>1,providedDates:[...group.dates].sort().slice(0,10),omittedProvidedDates:Math.max(0,group.dates.size-10)})),
  omittedRepeatedGroups:Math.max(0,repeated.length-20)};
}
