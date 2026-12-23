import JSZip from 'jszip';
import {redactInstitutionalExport} from './institutionalExportRedaction';
import {canonicalDataZip} from './institutionalDataArchive';
/** The technical Word carries the same complete auditable data as its PDF.
 * An embedded package part avoids printing JSON or discarding source detail. */
export async function embedInstitutionalTechnicalBacking(bytes:Uint8Array,value:unknown):Promise<Uint8Array>{
  const zip=await JSZip.loadAsync(bytes),fixed=new Date('2000-01-02T12:00:00Z');
  const exportValue=redactInstitutionalExport(value);
  const backing=typeof window==='undefined'?await (await import('./institutionalNativeDataArchive')).canonicalDataZipNative(exportValue):canonicalDataZip(exportValue);
  zip.file('institutional-backing.zip',backing,{date:fixed});
  const path='[Content_Types].xml',entry=zip.file(path);if(!entry)throw Error('REPORT_TECHNICAL_BACKING_INVALID');
  let types=await entry.async('string');if(!/Extension="zip"/.test(types))types=types.replace('</Types>','<Default Extension="zip" ContentType="application/zip"/></Types>');zip.file(path,types,{date:fixed});
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
