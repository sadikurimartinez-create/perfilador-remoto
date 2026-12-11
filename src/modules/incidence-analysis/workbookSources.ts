import 'server-only';
import {AnalysisError,type AnalysisAttachment} from './model';
import {inspectAnalysisXlsx} from './xlsxTable';
import {extractAnalysisAttachment} from './extraction';
import type {SourceSnapshot} from './executionTypes';
/** Each worksheet retains its own schema, role, locators and original file hash. */
export async function readWorkbookAnalysisSources(attachment:AnalysisAttachment,bytes:Buffer,from:string,to:string):Promise<SourceSnapshot[]>{
 const inventory=await inspectAnalysisXlsx(bytes);
 if(!inventory.sheets.length)throw new AnalysisError('INVALID_TABLE');
 const sources:SourceSnapshot[]=[],populated=inventory.sheets.filter(sheet=>sheet.rows>0),empty=inventory.sheets.filter(sheet=>sheet.rows===0);
 if(!populated.length)throw new AnalysisError('INVALID_TABLE');
 for(const sheet of populated){
  const role=attachment.role==='CONTEXT'?'CONTEXT':sheet.suggestedRole;
  const separateCoverage=populated.length>1&&role==='EVENTS';
  const source=await extractAnalysisAttachment({...attachment,sheetName:sheet.name,role,...(separateCoverage?{coverageFrom:undefined,coverageTo:undefined}:{})},bytes,from,to);
  if(inventory.sheets.length>1){source.id+=':sheet:'+encodeURIComponent(sheet.name);source.name+=' — '+sheet.name;}
  source.limitations=source.limitations.map(value=>value.startsWith('XLSX: hoja ')?'Excel: hoja '+sheet.name+'. Se revisaron todas las hojas con datos del libro, conservadas por separado. Se usan valores guardados, sin recalcular fórmulas.':value);
  if(empty.length)source.limitations.push('Hojas revisadas sin filas de datos: '+empty.map(sheet=>sheet.name).join(', ')+'.');
  if(separateCoverage&&attachment.coverageFrom&&attachment.coverageTo)source.limitations.push('Cobertura declarada del libro: '+attachment.coverageFrom+' a '+attachment.coverageTo+'. No se atribuye esa cobertura completa a cada hoja; se conservan sus fechas observadas.');
  sources.push(source);
 }
 return sources;
}
