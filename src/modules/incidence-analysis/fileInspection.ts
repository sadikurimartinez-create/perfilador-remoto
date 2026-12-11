import 'server-only';
import Papa from 'papaparse';
import JSZip from 'jszip';
import {inspectAnalysisXlsx} from './xlsxTable';
import {AnalysisError} from './model';
import type {FileInspection} from './workflow';
import {mediaKind,miningMediaMagic,miningDocumentMagic,isMiningWorkbook} from './filePolicy';
import {isPagedDocument} from './documentReadingCache';
import {readUniversalText} from './universalText';
const normalized=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export async function inspectAnalysisFile(name:string,bytes:Buffer):Promise<FileInspection>{
  const extension=name.split('.').at(-1)?.toLowerCase()||'',format=extension.toUpperCase();
  const media=miningMediaMagic(bytes)||mediaKind(name);if(media)return {format:media,description:'Grabación audiovisual: se leerá completa por intervalos con sus marcas de tiempo. Las transcripciones y descripciones se incorporan como contexto, no como eventos acreditados.',suggestedRole:'CONTEXT',sheets:[],recommendedSheet:null,processingKind:'MEDIA'};
  const document=miningDocumentMagic(bytes);if(document||isPagedDocument(name))return {format:document||format,description:'Documento conservado con su original verificable; se leen todas sus páginas, texto y recursos visuales por tareas reanudables.',suggestedRole:'CONTEXT',sheets:[],recommendedSheet:null,processingKind:'DOCUMENT'};
  if(isMiningWorkbook(name)){
    const inventory=await inspectAnalysisXlsx(bytes);
    let visuals=false;try{const zip=await JSZip.loadAsync(bytes);visuals=Object.values(zip.files).some(e=>!e.dir&&/^(?:xl\/(?:media|embeddings)\/|xl\/charts\/chart\d+\.xml$|Pictures\/)/.test(e.name));}catch{/* Legacy XLS is not a ZIP container. */}
    return {...inventory,format,description:'Libro Excel con '+inventory.sheets.length+(inventory.sheets.length===1?' hoja con datos.':' hojas con datos.')+' Se revisan todas las hojas con datos, separando los registros de eventos del contexto documental.',...(visuals?{processingKind:'DOCUMENT' as const}:{})};
  }
  if(['csv','cvs','tsv','json','jsonl','ndjson'].includes(extension)){
    let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('windows-1252').decode(bytes);}
    let table:Record<string,unknown>[];
    if(extension==='json'||extension==='jsonl'||extension==='ndjson'){
      let parsed:unknown;try{parsed=extension==='json'?JSON.parse(text):text.split(/\r?\n/).filter(line=>line.trim()).map(line=>JSON.parse(line));}catch{throw new AnalysisError('INVALID_TABLE');}
      if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))parsed=[parsed];
      if(!Array.isArray(parsed)||parsed.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw new AnalysisError('INVALID_TABLE');
      table=parsed;
    }else{
      const parsed=Papa.parse<Record<string,unknown>>(text,{header:true,skipEmptyLines:'greedy',...(extension==='tsv'?{delimiter:'\t'}:{})});
      if(parsed.errors.length||parsed.meta.renamedHeaders&&Object.keys(parsed.meta.renamedHeaders).length)throw new AnalysisError('INVALID_TABLE');
      table=parsed.data;
    }
    const headers=[...new Set(table.flatMap(row=>Object.keys(row)))].map(normalized);
    const date=headers.some(header=>['fecha','date','fechaincidente','fechahecho'].includes(header));
    const offence=headers.some(header=>['incidente','delito','offence','incidenttype','descincidente'].includes(header));
    const identified=headers.some(header=>['id','folio','idincidente','idevento'].includes(header));
    const coordinates=headers.some(header=>['lat','latitud','latitude'].includes(header))&&headers.some(header=>['lon','lng','longitud','longitude'].includes(header));
    const aggregate=headers.some(header=>['total','count','conteo','tasa','porcentaje'].includes(header));
    return {format,description:'Tabla '+format+' con '+table.length+(table.length===1?' fila y ':' filas y ')+headers.length+(headers.length===1?' columna.':' columnas.'),sheets:[],recommendedSheet:null,suggestedRole:date&&offence&&(identified||coordinates)&&!aggregate?'EVENTS':'CONTEXT'};
  }
  const plain=readUniversalText(bytes),known=/\.(txt|md|pdf|docx|pptx|png|jpe?g|jpge|webp)$/i.test(name);
  return {format:format||'TEXTO',description:plain?'Texto completo en '+plain.encoding+'; se conserva como contexto sin ejecutar su contenido.':known?'Documento '+format+': '+name+'.':'Original conservado; su formato binario requiere un conversor compatible. No se presentará como contenido analizado.',sheets:[],recommendedSheet:null,suggestedRole:'CONTEXT',...(!plain&&!known?{processingStatus:'CONVERSION_REQUIRED' as const}:{})};
}
