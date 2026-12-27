jest.mock('server-only',()=>({}),{virtual:true});
import {Packer} from 'docx';
import JSZip from 'jszip';
import {createHash} from 'crypto';
import {buildReportDocumentaryInventory} from '@/utils/reportDocumentaryInventory';
import {buildExecutiveGeointTechnicalAnnexModel} from '@/utils/executiveGeointTechnicalAnnexModel';
import {renderExecutiveGeointTechnicalAnnexWordDocument} from '@/utils/executiveGeointTechnicalAnnexWordRenderer';
import {institutionalAnnexRequiredVisualIds,renderInstitutionalPdfFromDocx} from '@/utils/institutionalPdfRenderer';
import {COMPACT_ANNEX_PROFILE,createInstitutionalTechnicalBacking} from '@/utils/institutionalTechnicalBacking';
import {materializeDocumentaryOriginals,documentaryObjectPath} from '@/services/institutionalDocumentaryOriginals';
import {institutionalReportFailure} from '@/utils/institutionalReportFailure';
import {p6Fixture} from './p6InstitutionalFixture';

function inventory(type:string){return buildReportDocumentaryInventory({album:Array.from({length:17},(_,i)=>({id:'capture-'+i,projectId:'exp',url:'data:image/png;base64,TEST',
  isGeometry:i<9,geometryRole:i<9?type:'NONE',comentario:'CONTEXT_START_'+i+' '+(i===16?'texto de contexto completo '.repeat(240):'contexto aportado ')+'CONTEXT_END_'+i,
  createdAt:1798282212345,...(i===15?{replacedByInitialPhotoId:'replacement'}:{})})),documents:[{id:'standalone',type:'image/png',context:'INDEPENDENT_IMAGE_CONTEXT',url:'data:image/png;base64,TEST',createdAt:1798282214567},
  {id:'attachment',type:'application/pdf',name:'Anexo original.pdf',context:'COMPLETE_ATTACHMENT_CONTEXT',storagePath:'projects/exp/documents/file.pdf'}]},'exp');}

test.each(['INDIVIDUAL','CORRIDOR','POLYGON'] as const)('all captures and full contexts reach PDF and Word for %s, without an editorial cap',async type=>{
  const f=p6Fixture(type),items=inventory(type),before=JSON.stringify(items);f.data.documentaryInventory=items;
  const annex=buildExecutiveGeointTechnicalAnnexModel(f.data,f.executive,f.composition,f.document);
  annex.technicalMetadata.printProfile=COMPACT_ANNEX_PROFILE;annex.technicalMetadata.completeSourceDocumentModel=f.document;
  const captures=annex.sections.find(s=>s.sectionId==='documentary-captures')!.records;
  expect(captures).toHaveLength(18);
  // Same raster bytes with distinct source records/contexts must remain distinct.
  const assets={...f.assets};for(const r of captures)assets[r.recordId]=f.assets.photo;
  const rendered=renderExecutiveGeointTechnicalAnnexWordDocument(annex,{exportMode:'DRAFT',printProfile:COMPACT_ANNEX_PROFILE,visualAssetsById:assets});
  const raw=await Packer.toBuffer(rendered.document),xml=await (await JSZip.loadAsync(raw)).file('word/document.xml')!.async('string');
  const pdf=await renderInstitutionalPdfFromDocx(raw,{kind:'TECHNICAL_ANNEX',projectId:f.data.projectId,numeroExpediente:annex.identity.numeroExpediente,documentModel:annex,
    semanticIntegrity:annex.technicalMetadata.semanticIntegrity,requiredVisualIds:institutionalAnnexRequiredVisualIds(annex,[]),renderedVisualIds:rendered.renderAudit.renderedVisualIds,missingVisualAssetIds:[],state:'GENERATED',certified:false,published:false});
  for(let i=0;i<17;i++){expect(xml).toContain('CONTEXT_START_'+i);expect(xml).toContain('CONTEXT_END_'+i);expect(pdf.parity.textBlocks.join(' ')).toContain('CONTEXT_END_'+i);}
  expect(xml).toContain('INDEPENDENT_IMAGE_CONTEXT');expect(xml).toContain('COMPLETE_ATTACHMENT_CONTEXT');
  for(const r of captures)expect(pdf.parity.visualIds).toContain(r.recordId);
  expect(captures.find(r=>r.technicalIds.documentarySourceId==='capture-0')!.registeredAt).toBe('2026-12-26T10:50:12.345Z');
  expect(JSON.stringify(items)).toBe(before);
},120000);

test('only the same source record is deduplicated; deleted sources stay deleted and ownership fails closed',()=>{
  const photo={id:'one',projectId:'exp',url:'x',comentario:'first'},second={...photo,id:'two',comentario:'second'};
  const rows=buildReportDocumentaryInventory({album:[photo,second,{...photo,id:'deleted',deleted:true},{...photo,id:'pending',lifecycleDeletionPending:true}],photoEvidence:[photo],documents:[]},'exp');
  expect(rows.map(r=>r.sourceId)).toEqual(['one','two']);
  expect(()=>buildReportDocumentaryInventory({album:[{...photo,projectId:'other'}]},'exp')).toThrow('CROSS_PROJECT');
});
test('follow-up descriptions and hashes are preserved without making a PDF a photograph',()=>{
 const items=buildReportDocumentaryInventory({institutionalCycleEvidence:[{id:'followup',mimeType:'application/pdf',description:'Verificación declarada por el analista, pendiente de contrastar.',sha256:'a'.repeat(64),storagePath:'projects/exp/intelligence-cycle/evidence/file.pdf'}]},'exp');
 expect(items[0]).toMatchObject({kind:'ATTACHMENT',collection:'intelligence_cycle_evidence',context:'Verificación declarada por el analista, pendiente de contrastar.',sha256:'a'.repeat(64)});
});

test('original attachments are bounded, hash verified and preserved byte-for-byte in the data archive and Word',async()=>{
  const bytes=Buffer.from('original attachment, never executed'),item=inventory('INDIVIDUAL').find(i=>i.sourceId==='attachment')!;
  item.sha256=createHash('sha256').update(bytes).digest('hex');
  const originals=await materializeDocumentaryOriginals([item],'exp',async()=>bytes);
  const model:any={identity:{numeroExpediente:'QA',nombreExpediente:'No emisión'},sections:[],technicalMetadata:{printProfile:COMPACT_ANNEX_PROFILE}};
  const archive=await createInstitutionalTechnicalBacking(model,originals),zip=await JSZip.loadAsync(archive);
  expect(Buffer.from(await zip.file(originals[0].name)!.async('uint8array')).equals(bytes)).toBe(true);
  expect(await zip.file('originales/indice.csv')!.async('string')).toContain(item.sha256);
  await expect(materializeDocumentaryOriginals([{...item,sha256:'0'.repeat(64)}],'exp',async()=>bytes)).rejects.toMatchObject({fields:[{field:'attachment',itemId:'attachment',code:'ASSET_UNAVAILABLE'}]});
  await expect(materializeDocumentaryOriginals([item],'exp',async()=>new Uint8Array())).rejects.toThrow('COVERAGE_INCOMPLETE');
});

test('original readers reject cross-project paths, traversal and foreign buckets',()=>{
  const item=inventory('INDIVIDUAL').find(i=>i.sourceId==='attachment')!;
  expect(documentaryObjectPath(item,'exp','bucket')).toBe('projects/exp/documents/file.pdf');
  for(const path of ['projects/other/a.pdf','projects/exp/../a.pdf','projects/exp//a.pdf'])expect(()=>documentaryObjectPath({...item,storagePath:path},'exp','bucket')).toThrow('UNAUTHORIZED');
  expect(()=>documentaryObjectPath({...item,storagePath:undefined,reference:'https://example.com/private.pdf'},'exp','bucket')).toThrow('UNAUTHORIZED');
});

test('a missing capture blocks generation and reports the specific attachment without a silent omission',()=>{
  const f=p6Fixture(),items=inventory('INDIVIDUAL');f.data.documentaryInventory=items;
  const annex=buildExecutiveGeointTechnicalAnnexModel(f.data,f.executive,f.composition,f.document);
  annex.technicalMetadata.printProfile=COMPACT_ANNEX_PROFILE;annex.technicalMetadata.completeSourceDocumentModel=f.document;
  expect(()=>renderExecutiveGeointTechnicalAnnexWordDocument(annex,{exportMode:'DRAFT',printProfile:COMPACT_ANNEX_PROFILE,visualAssetsById:f.assets})).toThrow('ANNEX_REQUIRED_ASSET_MISSING:documentary-documents-standalone');
  const failure=institutionalReportFailure('REPORT_VISUAL_COVERAGE_INCOMPLETE',409,undefined,[{field:'attachment',itemId:'attachment',code:'ASSET_UNAVAILABLE'}]);
  expect(failure.message).toContain('Anexo attachment');expect(failure.fields).toHaveLength(1);
});
