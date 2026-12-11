import 'server-only';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { AnalysisError } from './model';

const normalized=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const dateNames=['fecha','date','fechaincidente','fechahecho'];
const incidentNames=['incidente','delito','offence','incidenttype','tipo','descincidente'];
const hourNames=['hora','hour','time','horaderecepcion','horaderecido','horaderecibido'];
export const XLSX_EXPANDED_LIMIT=64*1024*1024;
type CellRow={index:number;cells:Map<number,XLSX.CellObject>};
type SheetTable={name:string;rows:CellRow[];headers:string[]};
function sparseSheet(name:string,sheet:XLSX.WorkSheet):SheetTable {
  const rows=new Map<number,Map<number,XLSX.CellObject>>();let valueSize=0,cells=0;
  // Excel dimensions include styles on empty rows; never iterate !ref.
  for(const address in sheet){const cell=sheet[address];
    if(address.startsWith('!')||cell.v===undefined||cell.v===null||cell.v==='')continue;
    const position=XLSX.utils.decode_cell(address);

    if(++cells>2000000)throw new AnalysisError('SOURCE_VALUE_LIMIT',413);
    valueSize+=Buffer.byteLength(String(cell.v),'utf8');
    if(valueSize>40*1024*1024)throw new AnalysisError('SOURCE_VALUE_LIMIT',413);
    if(!rows.has(position.r))rows.set(position.r,new Map());
    rows.get(position.r)!.set(position.c,cell);
  }
  const ordered=[...rows].sort(([a],[b])=>a-b).map(([index,cells])=>({index,cells}));
  const first=ordered[0],headers:string[]=[];
  if(first)for(const [column,cell]of first.cells)headers[column]=String(cell.v).trim();
  return {name,rows:ordered,headers};
}
function cellValue(cell:XLSX.CellObject,header:string,date1904:boolean):unknown {
  const key=normalized(header),value=cell.v;
  if(typeof value==='number'&&dateNames.includes(key)){
    const date=XLSX.SSF.parse_date_code(value,{date1904});
    if(!date)throw new AnalysisError('EVENT_ROW_INVALID');
    return String(date.y).padStart(4,'0')+'-'+String(date.m).padStart(2,'0')+'-'+String(date.d).padStart(2,'0');
  }
  if(typeof value==='number'&&hourNames.includes(key)&&value>=0&&value<1){
    const seconds=Math.min(86399,Math.round(value*86400));
    return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  if(typeof value==='number'&&['latitud','lat','latitude','longitud','lng','lon','longitude'].includes(key))return value;
  if(cell.t==='e')return cell.w??String(value??'');
  // Read stored/displayed values only. Never recalculate formulas.
  return cell.w??value??'';
}
async function loadAnalysisXlsx(bytes:Buffer,sheetName?:string){
  const legacy=bytes.subarray(0,8).equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
  let zip:JSZip|undefined;if(!legacy)try{zip=await JSZip.loadAsync(bytes);}catch{throw new AnalysisError('INVALID_TABLE');}
  let expanded=legacy?bytes.length:0,count=0;
  for(const entry of Object.values(zip?.files||{})){
    if(entry.dir)continue;
    const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
    if(++count>2000||typeof size!=='number'||(expanded+=size)>XLSX_EXPANDED_LIMIT)throw new AnalysisError('SOURCE_EXPANSION_LIMIT');
  }
  let book:XLSX.WorkBook;try{book=XLSX.read(bytes,{type:'buffer',cellDates:false,cellFormula:false,cellHTML:false,cellStyles:false,sheetStubs:false});}catch{throw new AnalysisError('INVALID_TABLE');}

  if(sheetName&&!book.SheetNames.includes(sheetName))throw new AnalysisError('XLSX_SHEET_NOT_FOUND');
  const sheets=(sheetName?[sheetName]:book.SheetNames).map(name=>sparseSheet(name,book.Sheets[name]));
  return {book,sheets,expanded};
}
const eventSheet=(sheet:SheetTable)=>{const names=sheet.headers.map(normalized);return names.some(name=>dateNames.includes(name))&&names.some(name=>incidentNames.includes(name));};
export async function inspectAnalysisXlsx(bytes:Buffer){
  const {sheets}=await loadAnalysisXlsx(bytes);
  const available=sheets.filter(sheet=>sheet.rows.length).map(sheet=>{
    const names=sheet.headers.map(normalized),eventTable=eventSheet(sheet);
    const identified=names.some(name=>['folio','id','idincidente','idevento'].includes(name));
    const aggregate=names.some(name=>['total','count','conteo','tasa','porcentaje'].includes(name));
    return {name:sheet.name,rows:Math.max(0,sheet.rows.length-1),eventTable,suggestedRole:eventTable&&identified&&!aggregate?'EVENTS' as const:'CONTEXT' as const};
  });
  const candidates=available.filter(sheet=>sheet.eventTable),recommended=candidates.length===1?candidates[0]:available.length===1?available[0]:undefined;
  return {sheets:available,recommendedSheet:recommended?.name||null,suggestedRole:recommended?.suggestedRole||(available.some(sheet=>sheet.suggestedRole==='EVENTS')?'EVENTS' as const:'CONTEXT' as const)};
}
export async function readAnalysisXlsx(bytes:Buffer,role:'EVENTS'|'CONTEXT',sheetName?:string){
  const {book,sheets,expanded}=await loadAnalysisXlsx(bytes,sheetName);
  const nonempty=sheets.filter(sheet=>sheet.rows.length);
  const events=nonempty.filter(eventSheet),candidates=role==='EVENTS'?events:nonempty;
  const chosen=sheetName?sheets[0]:candidates.length===1?candidates[0]:events.length===1?events[0]:undefined;
  if(!chosen)throw new AnalysisError(candidates.length>1?'XLSX_SHEET_SELECTION_REQUIRED':role==='EVENTS'?'EVENT_COLUMNS_REQUIRED':'DOCUMENT_REVIEW_REQUIRED');
  const headers:string[]=[],used=new Set<string>();
  const width=chosen.rows.reduce((max,row)=>Math.max(max,...row.cells.keys()),-1)+1;
  for(let column=0;column<width;column++){
    const original=chosen.headers[column]||'Columna '+(column+1);let name=original;
    if(used.has(name))name=original+' [columna '+(column+1)+']';
    headers[column]=name;used.add(name);
  }
  const date1904=book.Workbook?.WBProps?.date1904===true;
  const table=chosen.rows.slice(1).map(row=>{
    const values:Record<string,unknown>={};
    for(const [column,cell]of row.cells){
      const header=headers[column];
      if(!header)throw new AnalysisError('INVALID_TABLE');
      values[header]=cellValue(cell,header,date1904);
    }
    return values;
  });
  const rowOrdinals=chosen.rows.slice(1).map(row=>row.index+1);
  return {table,rowOrdinals,sheet:chosen.name,expandedBytes:expanded,ignoredSheets:book.SheetNames.filter(name=>name!==chosen.name)};
}
