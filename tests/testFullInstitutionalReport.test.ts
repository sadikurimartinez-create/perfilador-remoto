jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/institutionalReportSourceActions',()=>({getAuthorizedInstitutionalReportSource:jest.fn()}));
jest.mock('@/utils/crimeIncidenceInstitutionalPayloadBridge',()=>({enrichInstitutionalPayloadWithCrimeIncidenceVisuals:jest.fn(async p=>p)}));
import {readFileSync} from 'fs';
import {resolve} from 'path';
import JSZip from 'jszip';
import {p6Fixture} from './p6InstitutionalFixture';
import {rebuildAuthorizedInstitutionalPackage} from '../src/services/institutionalReportPackageService';
import {documentFolio,DOCUMENT_GOVERNANCE_POLICY} from '../src/utils/documentGovernance';
import {uniqueInstitutionalParagraphs} from '../src/utils/institutionalEditorialPolish';
import {canonicalDataZipNative} from '../src/utils/institutionalNativeDataArchive';
import {canonicalSemanticValue} from '../src/utils/institutionalDocumentSemanticIntegrity';
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib';
import {buildReportDocumentaryInventory} from '../src/utils/reportDocumentaryInventory';
import {materializeDocumentaryOriginals} from '../src/services/institutionalDocumentaryOriginals';
import {cycleFixture} from './helpers/intelligenceCycleFixture';
import {attachCanonicalCycleDocument} from '../src/utils/canonicalCycleDocument';

test('print normalization removes exact repeated paragraphs and preserves distinct qualifications',()=>{
 const text='Objetivo humano.\n\nDecisión que apoyará: prevención.\n\nLímite de la fuente.\n\nDecisión que apoyará: prevención.\n\nLímite diferente.';
 expect(uniqueInstitutionalParagraphs(text)).toBe('Objetivo humano.\n\nDecisión que apoyará: prevención.\n\nLímite de la fuente.\n\nLímite diferente.');
 expect(text.match(/Decisión que apoyará/g)).toHaveLength(2);
});

test('native backing preserves every canonical source value including shared subtrees',async()=>{
 const record={source:'fuente original',values:[0,null,5],note:'ámbito y fecha originales'},value={first:record,second:record,versions:[{...record,note:'versión anterior'}]};
 const zip=await JSZip.loadAsync(await canonicalDataZipNative(value));
 expect(await zip.file('institutional-trace.json')!.async('string')).toBe(canonicalSemanticValue(value));
});

test('Perfilador projects an 8–12 page executive and preserves complete source material in the separate annex',async()=>{
 const f=p6Fixture('POLYGON',{objectiveOnly:true}),at=f.data.generatedAt;
 const governance={policy:DOCUMENT_GOVERNANCE_POLICY,module:'Per' as const,initials:'QA',sequence:1,createdAt:at,issuedAt:at,version:1,classification:'Confidencial' as const,authorId:'qa',authorName:'Analista QA',requestId:'qa-full-report',folio:documentFolio('QA',at,1,'Per')};
 const attached=await PDFDocument.create();attached.addPage([100,100]);const originalBytes=await attached.save();
 const documentaryInventory=buildReportDocumentaryInventory({documents:[{id:'original-pdf',type:'application/pdf',name:'Anexo original.pdf',context:'Contexto íntegro del anexo original para el analista.',storagePath:'projects/'+f.data.projectId+'/documents/original.pdf'}]},f.data.projectId);
 const data={...f.data,numeroExpediente:governance.folio,documentGovernance:governance,documentaryInventory};
 // P6 provides admitted document/visual models; this test exercises their final
 // composition, not source authorization or a new admission decision.
 f.document.identity.numeroExpediente=governance.folio;
 const models={institutionalReportInput:data,executiveModel:f.executive,visualComposition:f.composition,documentModel:f.document,principalTerritorialMapSpec:f.mapSpec};
 const before=JSON.stringify(data),source:any={projectId:data.projectId,project:data,actor:{uid:'user:qa',displayName:'Analista QA'},sourceFingerprint:'sha256:'+'a'.repeat(64),action:'GENERATE_REPORT'};
 const emblems={sspe:readFileSync(resolve('tests/fixtures/p6/logo-ssp.png')),ceipol:readFileSync(resolve('tests/fixtures/p6/logo-ceipol.png')),module:readFileSync(resolve('tests/fixtures/p6/logo-ceipol.png')),watermark:readFileSync(resolve('tests/fixtures/p6/logo-ceipol.png'))};
 const built=await rebuildAuthorizedInstitutionalPackage(source,{originals:(items,id)=>materializeDocumentaryOriginals(items,id,async()=>originalBytes),now:()=>at,models:async()=>({...models,projectId:data.projectId,generatedAt:at,numeroExpediente:governance.folio}),visuals:async()=>({visualAssetsById:{...structuredClone(f.assets),'executive-territorial-map':structuredClone(f.assets['principal-territorial-map'])}}),documentEmblems:emblems});
 const zip=await JSZip.loadAsync(await built.reportBlob.arrayBuffer()),xml=await zip.file('word/document.xml')!.async('string');
 expect(xml).toContain('INFORME EJECUTIVO OPERATIVO');
 expect(xml).not.toContain('0. Hipótesis inicial y trazabilidad');
 const annexZip=await JSZip.loadAsync(await built.annexBlob.arrayBuffer()),annexXml=await annexZip.file('word/document.xml')!.async('string');
 expect(built.generationContext.annexModel.technicalMetadata.printProfile).toBe('CONSULTATION_WITH_COMPLETE_BACKING_V1');
 expect(built.technicalDataBlob?.type).toBe('application/zip');
 expect(Buffer.from(await built.technicalDataBlob!.arrayBuffer())).toEqual(await annexZip.file('institutional-backing.zip')!.async('nodebuffer'));
 const backing=await JSZip.loadAsync(await built.technicalDataBlob!.arrayBuffer());
 expect(await backing.file('originales/documentary-documents-original-pdf.bin')!.async('uint8array')).toEqual(originalBytes);
 expect(annexXml).toContain('Contexto íntegro del anexo original para el analista.');
 const pdf=await PDFDocument.load(await built.pdfArtifacts.annex.arrayBuffer());
 const embedded=pdf.catalog.lookup(PDFName.of('Names'),PDFDict).lookup(PDFName.of('EmbeddedFiles'),PDFDict).lookup(PDFName.of('Names'),PDFArray);
 let pdfBacking:Uint8Array|undefined;
 for(let i=0;i<embedded.size();i+=2){const name:any=pdf.context.lookup(embedded.get(i));if(name.decodeText()==='Datos-completos.zip'){
   const spec=pdf.context.lookup(embedded.get(i+1),PDFDict),stream=spec.lookup(PDFName.of('EF'),PDFDict).lookup(PDFName.of('F'),PDFRawStream);pdfBacking=decodePDFRawStream(stream).decode();}}
 expect(pdfBacking).toEqual(new Uint8Array(await built.technicalDataBlob!.arrayBuffer()));
 const complete=JSON.parse(await backing.file('institutional-trace.json')!.async('string'));
 expect(complete.sections).toEqual(built.generationContext.annexModel.sections);
 expect(backing.file('LEEME.txt')).not.toBeNull();
 expect(annexXml).not.toContain('Párrafo íntegro en respaldo');
 for(const p of models.documentModel.visualPlacements)expect(xml.includes(p.visualId)||annexXml.includes(p.visualId)).toBe(true);
 expect(built.generationContext.documentModel.technicalMetadata.operationalSelection.profile).toBe('DOCTRINAL_8_12_V1');
 expect(built.generationContext.annexModel.technicalMetadata.completeSourceDocumentModel.sections.find((s:any)=>s.sectionId==='priority-findings')?.content).toEqual(models.documentModel.sections.find(s=>s.sectionId==='priority-findings')?.content);
 const pages=(await PDFDocument.load(await built.pdfArtifacts.executive.arrayBuffer())).getPageCount();
 expect(pages).toBeGreaterThanOrEqual(8);expect(pages).toBeLessThanOrEqual(12);
 expect(Buffer.from(await built.reportBlob.arrayBuffer()).equals(Buffer.from(await built.annexBlob.arrayBuffer()))).toBe(false);
 expect(built.pdfArtifacts.parity.status).toBe('PASS');
 expect(built.pdfArtifacts.executive.size).toBeGreaterThan(1000);
 expect(JSON.stringify(data)).toBe(before);
},240000);

test('the common accepted analysis feeds the paired PDF/Word and stays complete in the technical archive',async()=>{
 const f=p6Fixture('POLYGON',{objectiveOnly:true}),admission=cycleFixture(f.data.projectId),at=f.data.generatedAt;
 const governance={policy:DOCUMENT_GOVERNANCE_POLICY,module:'Per' as const,initials:'QA',sequence:2,createdAt:at,issuedAt:at,version:2,classification:'Confidencial' as const,authorId:'qa',authorName:'QA · prueba sin emisión',requestId:'qa-common-cycle',folio:documentFolio('QA',at,2,'Per')};
 const value={cycle:admission.cycle,bridge:admission.bridge},data={...f.data,numeroExpediente:governance.folio,documentGovernance:governance,serverCanonicalCycle:value};
 f.document.identity.numeroExpediente=governance.folio;attachCanonicalCycleDocument(f.document,value);
 const models={institutionalReportInput:data,executiveModel:f.executive,visualComposition:f.composition,documentModel:f.document,principalTerritorialMapSpec:f.mapSpec};
 const source:any={projectId:data.projectId,project:data,actor:{uid:'user:qa',displayName:'QA'},sourceFingerprint:'sha256:'+'a'.repeat(64),action:'GENERATE_REPORT'};
 const emblems={sspe:readFileSync(resolve('tests/fixtures/p6/logo-ssp.png')),ceipol:readFileSync(resolve('tests/fixtures/p6/logo-ceipol.png')),module:readFileSync(resolve('tests/fixtures/p6/logo-ceipol.png')),watermark:readFileSync(resolve('tests/fixtures/p6/logo-ceipol.png'))};
 const built=await rebuildAuthorizedInstitutionalPackage(source,{now:()=>at,models:async()=>({...models,projectId:data.projectId,generatedAt:at,numeroExpediente:governance.folio}),visuals:async()=>({visualAssetsById:{...structuredClone(f.assets),'executive-territorial-map':structuredClone(f.assets['principal-territorial-map'])}}),documentEmblems:emblems});
 const docx=await JSZip.loadAsync(await built.reportBlob.arrayBuffer()),xml=await docx.file('word/document.xml')!.async('string');
 expect(xml).toContain(admission.output.dictamen_ejecutivo);
 expect(xml).toContain('Verificar la continuidad de la acera');
 expect(built.generationContext.documentModel.technicalMetadata.analyticalCycleBinding.outputHash).toBe(admission.cycle.analysis!.outputHash);
 const zip=await JSZip.loadAsync(await built.technicalDataBlob!.arrayBuffer()),backing=JSON.parse(await zip.file('institutional-trace.json')!.async('string'));
 expect(backing.technicalMetadata.acceptedCanonicalAnalyticalBacking.cycle.analysis.output).toEqual(admission.output);
 const pages=(await PDFDocument.load(await built.pdfArtifacts.executive.arrayBuffer())).getPageCount();expect(pages).toBeGreaterThanOrEqual(8);expect(pages).toBeLessThanOrEqual(12);
},240000);
