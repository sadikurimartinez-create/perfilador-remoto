import JSZip from 'jszip';
import {redactInstitutionalExport} from './institutionalExportRedaction';
import {canonicalDataZip} from './institutionalDataArchive';
import {canonicalJsonChunks} from './canonicalJsonChunks';
export const COMPACT_ANNEX_PROFILE='CONSULTATION_WITH_COMPLETE_BACKING_V1' as const;
const csv=(rows:unknown[][])=>new TextEncoder().encode('\uFEFF'+rows.map(row=>row.map(value=>{const text=String(value??'');return '"'+(typeof value==='string'&&/^\s*[=+@-]/.test(text)?"'"+text:text).replace(/"/g,'""')+'"';}).join(',')).join('\r\n'));
/** Complete data and ordinary CSV/text views share the same immutable source. */
export async function createInstitutionalTechnicalBacking(value:unknown,originals:import('@/services/institutionalDocumentaryOriginals').DocumentaryOriginal[]=[]):Promise<Uint8Array>{
  const exported=redactInstitutionalExport(value) as any;
  if(exported?.technicalMetadata?.printProfile!==COMPACT_ANNEX_PROFILE)return typeof window==='undefined'?await (await import('./institutionalNativeDataArchive')).canonicalDataZipNative(exported):canonicalDataZip(exported);
  if(typeof window!=='undefined')throw Error('REPORT_NATIVE_ARCHIVE_SERVER_REQUIRED');
  const entries:Array<{name:string;chunks:Iterable<Uint8Array>}>=[];
  const add=(name:string,bytes:Uint8Array)=>entries.push({name,chunks:[bytes]});
  if(originals.length){
    for(const original of originals){if(!/^originales\/documentary-(?:documents|intelligence_cycle_evidence)-[A-Za-z0-9_%.-]+\.bin$/.test(original.name))throw Error('DOCUMENTARY_ARCHIVE_PATH_INVALID');add(original.name,original.bytes);}
    add('originales/indice.csv',csv([['Archivo','Registro','Nombre del registro (original cuando consta)','Tipo MIME','SHA-256','Bytes'],...originals.map(o=>[o.name,o.itemId,o.sourceName,o.mimeType,o.sha256,o.bytes.byteLength])]));
  }
  add('LEEME.txt',new TextEncoder().encode([
    'RESPALDO COMPLETO DEL ANEXO TECNICO',
    'Expediente: '+exported.identity.numeroExpediente+' — '+exported.identity.nombreExpediente,
    'Fecha del documento: '+exported.identity.fecha,
    'Conserva la clasificación y las restricciones del informe. No distribuir sin autorización.',
    'El PDF/Word es la vista de consulta. Este ZIP conserva los datos completos de la misma edición.',
    'indice.csv localiza cada apartado; apartados/ contiene sus tablas, campos y textos íntegros.',
    'institutional-trace.json conserva el modelo completo, fuentes, exclusiones, linaje, inventarios y hashes.',
    'La presencia de un registro o propuesta no acredita revisión, aceptación, certificación ni difusión.',
    'Credenciales y tokens de descarga se reservan; los originales permanecen en su custodia.',
  ].join('\r\n')));
  add('indice.csv',csv([['Apartado','Estado','Registros','Campos','Tablas','Gráficas'],...exported.sections.map((s:any)=>[s.sectionId,s.status,s.records.length,s.facts.length,s.tables.length,s.charts?.length??0])]));
  for(const s of exported.sections){
    const prefix='apartados/'+String(s.sectionId).replace(/[^a-z0-9-]/gi,'_');
    add(prefix+'/contenido.txt',new TextEncoder().encode([s.title,...s.content].join('\r\n\r\n')));
    add(prefix+'/campos.csv',csv([['Campo','Valor'],...s.facts.map((f:any)=>[f.label,f.value])]));
    s.tables.forEach((t:any,i:number)=>add(prefix+'/tabla-'+(i+1)+'.csv',csv([t.headers,...t.rows])));
    add(prefix+'/fichas.json',new TextEncoder().encode(JSON.stringify(s.records,null,2)));
  }
  entries.push({name:'institutional-trace.json',chunks:canonicalJsonChunks(exported,'semantic',32768,true)});
  return (await import('./institutionalNativeDataArchive')).zipDataStreamsNative(entries);
}
/** The technical Word carries the same complete auditable data as its PDF.
 * An embedded package part avoids printing JSON or discarding source detail. */
export async function embedInstitutionalTechnicalBacking(bytes:Uint8Array,value:unknown,archive?:Uint8Array):Promise<Uint8Array>{
  const zip=await JSZip.loadAsync(bytes),fixed=new Date('2000-01-02T12:00:00Z');
  const backing=archive??await createInstitutionalTechnicalBacking(value);
  zip.file('institutional-backing.zip',backing,{date:fixed});
  const path='[Content_Types].xml',entry=zip.file(path);if(!entry)throw Error('REPORT_TECHNICAL_BACKING_INVALID');
  let types=await entry.async('string');if(!/Extension="zip"/.test(types))types=types.replace('</Types>','<Default Extension="zip" ContentType="application/zip"/></Types>');zip.file(path,types,{date:fixed});
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
