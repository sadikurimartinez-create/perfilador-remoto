jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/institutionalReportSourceActions',()=>({getAuthorizedInstitutionalReportSource:jest.fn()}));
jest.mock('@/services/perfiladorWa5V1ProductPackage',()=>({authorizePerfiladorWa5V1Download:jest.fn()}));
import JSZip from 'jszip';
import {createInstitutionalTechnicalBacking,COMPACT_ANNEX_PROFILE} from '@/utils/institutionalTechnicalBacking';
import {isCompleteInstitutionalReportPackage} from '@/services/institutionalReportPackageService';
import {authorizeStoredReportDownload} from '@/services/institutionalReportDownloadService';
import {authorizePerfiladorWa5V1Download} from '@/services/perfiladorWa5V1ProductPackage';
import {redactInstitutionalExport} from '@/utils/institutionalExportRedaction';

test('repeated export keeps already reserved credential locators stable',()=>{
 const original={url:'https://example.invalid/p?token=PRIVATE_ONLY&alt=media',signature:'https://storage.invalid/p?X-Goog-Signature=PRIVATE_SIGN#image'};
 const first=redactInstitutionalExport(original);
 expect(redactInstitutionalExport(first)).toEqual(first);expect(JSON.stringify(first)).not.toContain('PRIVATE_');expect(original.url).toContain('PRIVATE_ONLY');
});

test('the consultation archive retains full text, all rows, zero/null and exclusions without exporting credentials',async()=>{
 const source={identity:{numeroExpediente:'QA-1',nombreExpediente:'Caso',fecha:'2026-12-22'},sections:[{sectionId:'scince',title:'Censo',status:'READY',content:['Texto íntegro con su limitación.'],facts:[{label:'Cero',value:0}],records:[{id:'r1',url:'https://example.invalid/photo?token=PRIVATE_TEST_ONLY',excluded:true}],tables:[{headers:['Campo','Valor'],rows:[['Observado',0],['Sin dato',null],['Texto','=FORMULA()']]}]}],technicalMetadata:{printProfile:COMPACT_ANNEX_PROFILE,originalCounts:{acquired:3,excluded:1,admitted:2}}},before=JSON.stringify(source);
 const archive=await JSZip.loadAsync(await createInstitutionalTechnicalBacking(source));
 const raw=await archive.file('institutional-trace.json')!.async('string'),data=JSON.parse(raw);
 expect(raw).not.toContain('PRIVATE_TEST_ONLY');expect(data.sections[0].records[0].excluded).toBe(true);
 expect(data.sections[0].tables).toEqual(source.sections[0].tables);expect(data.technicalMetadata.originalCounts).toEqual(source.technicalMetadata.originalCounts);
 expect(await archive.file('apartados/scince/contenido.txt')!.async('string')).toContain(source.sections[0].content[0]);
 expect(await archive.file('apartados/scince/tabla-1.csv')!.async('string')).toContain("'=FORMULA()");
 expect(JSON.stringify(source)).toBe(before);
});

function manifest(){
 const artifact=(key:string,kind:string,n:number)=>({kind,filename:key+'.'+(key==='technicalData'?'zip':key.endsWith('Pdf')?'pdf':'docx'),storagePath:'projects/qa/reports/edition/'+key,sha256:'sha256:'+String(n).repeat(64),sizeBytes:100,state:'STORED'});
 const artifacts={executiveReport:artifact('executiveReport','EXECUTIVE_REPORT',1),technicalAnnex:artifact('technicalAnnex','TECHNICAL_ANNEX',2),executivePdf:artifact('executivePdf','EXECUTIVE_PDF',3),technicalAnnexPdf:artifact('technicalAnnexPdf','TECHNICAL_ANNEX_PDF',4),technicalData:artifact('technicalData','TECHNICAL_DATA',5)};
 return {projectId:'qa',packageId:'edition',state:'GENERATED',formatContract:'DOCX_PDF',deliveryContract:'DUAL_DOCUMENT_V1',annexPrintProfile:COMPACT_ANNEX_PROFILE,artifacts,pdfParity:{status:'PASS',sourceDocxHashes:[artifacts.executiveReport.sha256,artifacts.technicalAnnex.sha256]}} as any;
}
test('a compact package cannot be complete without its distinct stored and hashed data archive',()=>{
 const m=manifest();expect(isCompleteInstitutionalReportPackage(m)).toBe(true);
 for(const patch of [{technicalData:undefined},{technicalData:{...m.artifacts.technicalData,state:'PENDING'}},{technicalData:{...m.artifacts.technicalData,sha256:''}},{technicalData:{...m.artifacts.technicalData,storagePath:m.artifacts.technicalAnnex.storagePath}}])expect(isCompleteInstitutionalReportPackage({...m,artifacts:{...m.artifacts,...patch}})).toBe(false);
 const old=manifest();delete old.annexPrintProfile;delete old.artifacts.technicalData;expect(isCompleteInstitutionalReportPackage(old)).toBe(true);
});
test('data download reauthorizes the case and verifies stored integrity before issuing a short-lived ZIP ticket',async()=>{
 const m=manifest(),authorize=jest.fn(async()=>({allowed:true})),signed=jest.fn(async()=>['https://storage.googleapis.com/test']),metadata=jest.fn(async()=>[{size:100,metadata:{sha256:m.artifacts.technicalData.sha256}}]),file=jest.fn(()=>({getMetadata:metadata,getSignedUrl:signed}));
 const deps:any={authorize,repository:()=>({get:async()=>m}),bucket:()=>({file}),now:()=>1000};
 const request={projectId:'qa',packageId:'edition',format:'ZIP' as const,product:'TECHNICAL' as const};
 expect(await authorizeStoredReportDownload('session',request,deps)).toMatchObject({format:'ZIP',sizeBytes:100});
 expect(authorize).toHaveBeenCalledWith({sessionToken:'session',projectId:'qa',action:'READ'});expect(file).toHaveBeenCalledWith(m.artifacts.technicalData.storagePath);
 expect(signed.mock.calls[0][0]).toMatchObject({responseType:'application/zip',expires:301000});expect(authorizePerfiladorWa5V1Download).not.toHaveBeenCalled();
 authorize.mockResolvedValueOnce({allowed:false});await expect(authorizeStoredReportDownload('session',request,deps)).rejects.toThrow('REPORT_DOWNLOAD_DENIED');
 metadata.mockResolvedValueOnce([{size:99,metadata:{sha256:m.artifacts.technicalData.sha256}}]);await expect(authorizeStoredReportDownload('session',request,deps)).rejects.toThrow('REPORT_PACKAGE_INTEGRITY_VIOLATION');
 await expect(authorizeStoredReportDownload('session',{...request,product:'EXECUTIVE'},deps)).rejects.toThrow('REPORT_DOWNLOAD_INVALID');
});
