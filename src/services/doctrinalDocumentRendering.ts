import 'server-only';
import {PDFDocument} from 'pdf-lib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {executiveWord} from '../utils/doctrinalExecutiveWordRenderer';
import {annexWord} from '../utils/doctrinalAnnexWordRenderer';
import {validateLayout} from '../utils/doctrinalPhysicalValidation';
import type {Converted,Layout,Product} from '../types/doctrinalProductPackage';
const run=promisify(execFile);
// Local Word supplies layout for the same object it exports. No caller strings are executed.
export async function convertNative(bytes:Buffer,p:Product):Promise<Converted>{
 if(process.platform!=='win32')throw Error('NATIVE_WORD_UNAVAILABLE');
 const dir=await mkdtemp(path.join(tmpdir(),'perfilador-word-'));
 const script=`$ErrorActionPreference='Stop'
 $started=Get-Date
 $w=$null
 try {
 $w=New-Object -ComObject Word.Application
 Add-Type -Namespace Native -Name WordWindow -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint process);'
 [uint32]$wordProcessId=0
 [void][Native.WordWindow]::GetWindowThreadProcessId([IntPtr]$w.Hwnd,[ref]$wordProcessId)
 $instance=Get-Process -Id $wordProcessId
 if($instance.StartTime -lt $started -or $instance.ProcessName -ne 'WINWORD' -or $w.Documents.Count -ne 0){throw 'DEDICATED_WORD_REQUIRED'}
 [IO.File]::WriteAllText((Join-Path $env:TEMP_RENDER_DIR 'instance'),"$wordProcessId $($instance.StartTime.ToUniversalTime().Ticks)")
 $w.Visible=$false
 $w.DisplayAlerts=0
 $w.AutomationSecurity=3
 $d=$w.Documents.Open((Join-Path $env:TEMP_RENDER_DIR 'input.docx'),$false,$true)
 $d.Repaginate()
 $pages=$d.ComputeStatistics(2)
 $obj=0
 if($d.Bookmarks.Exists('objectText')){$obj=$d.Bookmarks.Item('objectText').Range.ComputeStatistics(1)}
 $anchors=@()
 $caps=@()
 for($i=0;$d.Bookmarks.Exists("section$i");$i++){$anchors+= $d.Bookmarks.Item("section$i").Range.Information(3)}
 for($i=0;$d.Bookmarks.Exists("caption$i");$i++){$caps+= $d.Bookmarks.Item("caption$i").Range.ComputeStatistics(1)}
 $d.ExportAsFixedFormat((Join-Path $env:TEMP_RENDER_DIR 'output.pdf'),17)
 $rector=0
 if($d.Bookmarks.Exists('rectorMap')){$rector=$d.Bookmarks.Item('rectorMap').Range.Information(3)}
 @{engine="Word $($w.Version)";font='Arial';pages=$pages;objectLines=$obj;anchorPages=$anchors;captions=$caps;rectorPage=$rector}|ConvertTo-Json -Compress
 }finally{if($d){$d.Close(0)};if($w -and (Test-Path -LiteralPath (Join-Path $env:TEMP_RENDER_DIR 'instance'))){$w.Quit()}}`;
 let nativeError:unknown;
 try{
  await writeFile(path.join(dir,'input.docx'),bytes);
  const r=await run('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{env:{...process.env,TEMP_RENDER_DIR:dir},windowsHide:true,timeout:90000});
  const layout:Layout=JSON.parse(r.stdout.trim());
  const inspect=`(async()=>{const {getDocument}=await import(process.argv[1]);
   const pdf=await getDocument({data:new Uint8Array(require('fs').readFileSync(process.argv[2])),isEvalSupported:false,useSystemFonts:false}).promise;
   if(Object.keys(await pdf.getAttachments()||{}).length)throw Error('PDF_ATTACHMENT');
   const pages=[];for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);pages.push((await page.getTextContent()).items.map(x=>x.str||'').join(' '));}
   process.stdout.write(JSON.stringify({pages,metadata:await pdf.getMetadata()}));await pdf.destroy();
  })().catch(e=>{console.error(e.message);process.exitCode=1})`;
  const inspected=await run(process.execPath,['-e',inspect,pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href,path.join(dir,'output.pdf')],{timeout:30000,maxBuffer:16*1024*1024,windowsHide:true});
  const result=JSON.parse(inspected.stdout.slice(inspected.stdout.indexOf('{"pages":'))) as {pages:string[];metadata:unknown};
  const clean=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const texts=result.pages.map(clean),all=texts.join('');
  for(const t of texts)if(!t.includes(clean(p.identity.classification))||!t.includes(clean(p.identity.folio)))throw Error('MISSING_PAGE_IDENTITY');
  for(const page of p.pages)for(const phrase of [page.title,...page.lines,...page.visuals.map(v=>v.caption)])if(!all.includes(clean(phrase))&&!texts.some(t=>t.includes(clean(phrase)))) {
   // A paragraph spanning pages has headers/footers inserted at the break.
   const words=phrase.split(/\s+/);for(let j=0;j<words.length;j+=5)if(!all.includes(clean(words.slice(j,j+5).join(' '))))throw Error('CONTENT_PARITY');
  }
  if(p.kind==='A'){
   if(p.pages[0].lines.some(t=>!texts[0].includes(clean(t))))throw Error('OPENING_OVERFLOW');
   for(const page of result.pages){
    const body=page.replaceAll(p.identity.classification,'').replaceAll(p.identity.institution,'').replaceAll(p.identity.folio,'').replace(/[\s\d·|]+/g,'');
    if(body.length<12)throw Error('EMPTY_EXECUTIVE_PAGE');
   }
   if(/\b[a-f0-9]{64}\b|doc_b|original_text|institutionalTrace/i.test(JSON.stringify(result)))throw Error('PRIVATE_PDF_CONTENT');
  }
  return {layout,pdf:await readFile(path.join(dir,'output.pdf'))};
 }catch(error){nativeError=error;throw error;}
 finally{
  if(nativeError){
   const stopOwned=`$f=Join-Path $env:TEMP_RENDER_DIR 'instance'
   if(Test-Path -LiteralPath $f){$owned=([IO.File]::ReadAllText($f)).Split(' ');$p=Get-Process -Id ([int]$owned[0]) -ErrorAction SilentlyContinue
   if($p -and $p.ProcessName -eq 'WINWORD' -and $p.StartTime.ToUniversalTime().Ticks -eq [long]$owned[1]){$p.Kill();$null=$p.WaitForExit(4000)}}`;
   await run('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(stopOwned,'utf16le').toString('base64')],{windowsHide:true,timeout:15000,env:{...process.env,TEMP_RENDER_DIR:dir}}).catch(()=>undefined);
  }
  try{await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:250});}
  catch(cleanup){throw new AggregateError(nativeError?[nativeError,cleanup]:[cleanup],'NATIVE_RENDER_CLEANUP_BLOCKED');}
 }
}
export async function renderPhysical(p:Product,convert=convertNative){
 const word=await (p.kind==='A'?executiveWord(p):annexWord(p));
 const {layout,pdf}=await convert(word,p);
 const document=await PDFDocument.load(pdf);
 const state=validateLayout(p,layout,document.getPageCount());
 return {state,word,pdf,layout};
}
