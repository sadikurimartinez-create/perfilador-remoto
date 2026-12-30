jest.mock('server-only',()=>({}),{virtual:true});
import {Packer} from 'docx';
import JSZip from 'jszip';
import {readFileSync} from 'node:fs';
import {p6Fixture} from './p6InstitutionalFixture';
import {prepareNativeCanonicalDigest} from '../src/utils/canonicalSemanticDigest';
import {projectOperationalExecutive} from '../src/utils/operationalExecutiveProjection';
import {operationalTerritorialReading} from '../src/utils/operationalTerritorialReading';
import {renderExecutiveGeointWordDocument} from '../src/utils/executiveGeointWordRenderer';
import {readDocx,renderInstitutionalPdfFromDocx} from '../src/utils/institutionalPdfRenderer';

test.each(['NOT_AVAILABLE','READY'])('DENUE context neither depends on retired review nor invents a mobility observation (%s)',status=>{
 const input:any={hypothesis:{purposeKind:'ANALYSIS_OBJECTIVE',objective:{text:'Analizar los accesos y la movilidad peatonal.'}},denuePois:[{id:'store'}],denueAnalyticalDocument:{status,unit:{traceability:['native-reference']}}};
 const before=JSON.stringify(input),text=operationalTerritorialReading(input).join('\n');
 expect(text).toContain('DENUE: la ubicación y la actividad registrada');
 expect(text).toContain('debe contrastarse con observaciones fechadas');
 expect(text).toContain('no acreditan afluencia, obstrucciones ni criminalidad');
 expect(text).not.toMatch(/PPC|no constan relaciones|admitidas por/);
 expect(JSON.stringify(input)).toBe(before);
});

test('the actual executive Word/PDF includes a linked index with real destination pages and retains the original model',async()=>{
 await prepareNativeCanonicalDigest();
 const f=p6Fixture('POLYGON',{objectiveOnly:true});
 f.assets['executive-territorial-map']=f.assets['principal-territorial-map'];
 const original=JSON.stringify(f.document),projected=projectOperationalExecutive(f.document,f.assets,f.annex);
 const logo=readFileSync('tests/fixtures/p6/logo-ssp.png');
 const governance:any={policy:'UNIFIED_DOCUMENT_IDENTITY_V1',folio:'QA-060926-01-Per',module:'Per',initials:'QA',sequence:1,createdAt:'2026-09-06T12:00:00Z',issuedAt:'2026-09-06T12:00:00Z',version:1,classification:'Confidencial',authorId:'test-only',authorName:'QA',requestId:'test-only'};
 projected.model.identity.numeroExpediente=governance.folio;
 const rendered=renderExecutiveGeointWordDocument(projected.model,{chapterLayout:'DOCTRINAL_V1',documentGovernance:governance,documentEmblems:{sspe:logo,ceipol:logo,module:logo},visualAssetsById:f.assets});
 const bytes=await Packer.toBuffer(rendered.document),zip=await JSZip.loadAsync(bytes),xml=await zip.file('word/document.xml')!.async('string');
 expect(xml).toContain('Índice');
 for(const page of projected.selection.pages!){expect(xml).toContain('PAGEREF report_doctrinal_'+page.number);expect(xml).toContain('w:anchor="report_doctrinal_'+page.number+'"');}
 const parsed=await readDocx(bytes),index=parsed.blocks.filter((b:any)=>b.kind==='PARAGRAPH'&&b.tocTarget);
 expect(index).toHaveLength(8);
 const pdf=await renderInstitutionalPdfFromDocx(bytes,{kind:'EXECUTIVE_REPORT',projectId:f.data.projectId,numeroExpediente:governance.folio,documentModel:projected.model,semanticIntegrity:projected.model.semanticIntegrity,requiredVisualIds:projected.model.semanticIntegrity!.requiredVisualIds,renderedVisualIds:rendered.renderAudit.renderedVisualIds,missingVisualAssetIds:rendered.renderAudit.missingVisualAssetIds,state:'GENERATED',certified:false,published:false});
 expect(pdf.parity.status).toBe('PASS');expect(pdf.parity.pageCount).toBe(9);
 expect(pdf.parity.textBlocks).toContain('Índice');expect(JSON.stringify(f.document)).toBe(original);
},180000);
