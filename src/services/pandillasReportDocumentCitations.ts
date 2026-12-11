import 'server-only';
import {createHash} from 'crypto';
import type {ReportDocumentExtraction} from './pandillasReportDocumentExtraction';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';

export interface ReportDocumentCitationSelection {blockOrdinal:number;start:number;end:number}
export interface ReportDocumentCitationSource {documentId:string;revision:string;sourceSha256:string}
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
const fingerprint=(v:unknown)=>sha(JSON.stringify(v));
const hex=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=():never=>{throw Error('REPORT_DOCUMENT_CITATION_REJECTED');};
/** Pure selection of exact quotations from an internal extraction. Source and
 * extraction must be provided by the authorized versioned reader. Hashes prove
 * byte/text identity only; they do not establish authenticity or truth. Neither
 * caller-provided extraction nor this helper is an authorization boundary. */
export function buildReportDocumentCitations(source:ReportDocumentCitationSource,extraction:ReportDocumentExtraction,selections:ReportDocumentCitationSelection[]){
 if(!source||!reportContextId(source.documentId)||!reportContextId(source.revision)||!hex(source.sourceSha256)
  ||!extraction||extraction.sourceSha256!==source.sourceSha256||extraction.schemaVersion!=='PANDILLAS_DOCUMENT_EXTRACTION_V1'
  ||!['TEXT_EXTRACTED','PARTIAL_TEXT_REVIEW_REQUIRED'].includes(extraction.status)||extraction.reviewStatus!=='PENDING_REVIEW'
  ||extraction.canIncludeInFinalReport!==false||extraction.analysisPerformed!==false||!Array.isArray(extraction.blocks)||extraction.blocks.length>10000
  ||!Array.isArray(selections)||!selections.length||selections.length>20)fail();
 const kind=extraction.format==='TXT'&&extraction.extractionScope==='UTF8_LINES'?'LINE':extraction.format==='DOCX'&&extraction.extractionScope==='DOCX_MAIN_BODY_PARAGRAPHS'?'PARAGRAPH':extraction.format==='PDF'&&extraction.extractionScope==='PDF_PAGE_TEXT'?'PAGE':null;
 if(!kind||extraction.pageNumbersEstablished!==(kind==='PAGE'))fail();
 if(kind==='PAGE'&&(!Array.isArray(extraction.pdfPages)||!extraction.pdfPages.length||extraction.pdfPages.length>100||extraction.pdfPages.some((p,i)=>p.page!==i+1||!['TEXT_PRESENT','NO_EXTRACTABLE_TEXT_REVIEW_REQUIRED'].includes(p.status))))fail();
 let prior=0,total=0;const seen=new Set<string>();
 for(const [i,b]of extraction.blocks.entries()){
  if(!b||b.ordinal!==i+1||!b.locator||b.locator.kind!==kind||!Number.isSafeInteger(b.locator.number)||b.locator.number<=prior
   ||b.locator.page!==(kind==='PAGE'?b.locator.number:null)||typeof b.text!=='string'||!b.text.trim()||b.text.length>20000||!hex(b.sha256)||sha(b.text)!==b.sha256)fail();
  prior=b.locator.number;total+=Buffer.byteLength(b.text,'utf8');if(total>2*1024*1024)fail();
  if(kind==='PAGE'&&extraction.pdfPages?.[b.locator.number-1]?.status!=='TEXT_PRESENT')fail();
 }
 let quoted=0;
 const citations=selections.map(s=>{
  if(!s||Object.keys(s).sort().join(',')!=='blockOrdinal,end,start'||!Number.isSafeInteger(s.blockOrdinal)||!Number.isSafeInteger(s.start)||!Number.isSafeInteger(s.end))fail();
  const b=extraction.blocks[s.blockOrdinal-1];if(!b||s.start<0||s.end<=s.start||s.end>b.text.length||s.end-s.start>2000)fail();
  // Offsets are UTF-16 code units, but may not bisect a surrogate pair.
  const splits=(n:number)=>n>0&&n<b.text.length&&/[\uD800-\uDBFF]/.test(b.text[n-1])&&/[\uDC00-\uDFFF]/.test(b.text[n]);
  if(splits(s.start)||splits(s.end))fail();
  const quote=b.text.slice(s.start,s.end);if(!quote.trim())fail();quoted+=quote.length;if(quoted>12000)fail();
  const identity=[source.documentId,source.revision,source.sourceSha256,b.ordinal,b.sha256,b.locator,s.start,s.end,quote],id=fingerprint(identity);
  if(seen.has(id))fail();seen.add(id);
  return {citationId:id,documentId:source.documentId,documentRevision:source.revision,sourceSha256:source.sourceSha256,
   blockOrdinal:b.ordinal,blockSha256:b.sha256,locator:{...b.locator},offsetUnit:'UTF16_CODE_UNITS' as const,start:s.start,end:s.end,quote,quoteSha256:sha(quote),
   reviewStatus:'PENDING_REVIEW' as const,claimVerification:'NOT_PERFORMED' as const};
 });
 return {schemaVersion:'PANDILLAS_DOCUMENT_CITATIONS_V1' as const,citations,selectionFingerprint:fingerprint(citations.map(c=>c.citationId)),
  sourceExtractionStatus:extraction.status,ocrPerformed:extraction.ocrPerformed,canIncludeInFinalReport:false,relationshipsInferred:false,independentEvents:null,
  limitations:['Citas literales del texto extraído: requieren cotejo con el archivo original y revisión humana.',
   'Las huellas verifican identidad de contenido, no autenticidad, veracidad, culpabilidad o fecha del hecho.',
   'Los offsets pertenecen al texto extraído, no a posiciones visuales del archivo.']};
}
