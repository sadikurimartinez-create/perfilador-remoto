jest.mock('server-only',()=>({}),{virtual:true});
import {p6Fixture} from './p6InstitutionalFixture';
import {Packer} from 'docx';
import {prepareNativeCanonicalDigest,canonicalSemanticDigest} from '../src/utils/canonicalSemanticDigest';
import {renderInstitutionalPdfFromDocx,institutionalAnnexRequiredVisualIds} from '../src/utils/institutionalPdfRenderer';
test.each((['INDIVIDUAL','CORRIDOR','POLYGON'] as const).flatMap(type=>[false,true].map(objectiveOnly=>[type,objectiveOnly] as const)))('Perfilador %s Word/PDF preserve source models with objective-only=%s',async(type,objectiveOnly)=>{
 await prepareNativeCanonicalDigest();const f=p6Fixture(type,{objectiveOnly}),number=f.document.identity.numeroExpediente,project=f.data.projectId;
 for(const [kind,rendered,model] of [['EXECUTIVE_REPORT',f.word,f.document],['TECHNICAL_ANNEX',f.annexWord,f.annex]] as const){
  const before=canonicalSemanticDigest(model,true),bytes=await Packer.toBuffer(rendered.document);
  const trace={kind,projectId:project,numeroExpediente:number,documentModel:model,semanticIntegrity:f.document.semanticIntegrity,requiredVisualIds:kind==='EXECUTIVE_REPORT'?f.document.semanticIntegrity.requiredVisualIds:institutionalAnnexRequiredVisualIds(f.annex,f.document.semanticIntegrity.requiredVisualIds),renderedVisualIds:rendered.renderAudit.renderedVisualIds,missingVisualAssetIds:rendered.renderAudit.missingVisualAssetIds,state:'GENERATED' as const,certified:false as const,published:false as const};
  const pdf=await renderInstitutionalPdfFromDocx(bytes,trace);expect(bytes.subarray(0,2).toString()).toBe('PK');expect((await pdf.blob.text()).startsWith('%PDF-')).toBe(true);expect(pdf.parity.status).toBe('PASS');if(objectiveOnly&&kind==='EXECUTIVE_REPORT'){expect(pdf.parity.textBlocks.join(' ')).toContain('Describir condiciones del entorno');expect(pdf.parity.textBlocks.join(' ')).not.toContain('Existe un acceso documentado.');}expect(pdf.parity.textBlocks).toContain('Número de expediente: '+number);expect(pdf.parity.sourceDocxSha256).toMatch(/^sha256:[a-f0-9]{64}$/);expect(canonicalSemanticDigest(model,true)).toBe(before);
  await expect(renderInstitutionalPdfFromDocx(bytes,{...trace,numeroExpediente:'FORGED'})).rejects.toThrow('MODEL_IDENTITY_PARITY_REQUIRED');
 }
},180000);
