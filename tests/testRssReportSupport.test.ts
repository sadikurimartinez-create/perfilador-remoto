import {createHash} from 'node:crypto';
import {Packer} from 'docx';
import JSZip from 'jszip';
import {attachAcceptedRssReportSupport} from '../src/utils/rssReportSupport';
import {renderAnnexConsultation} from '../src/utils/technicalAnnexConsultationRenderer';
import {Paragraph} from 'docx';
import {cycleFixture} from './helpers/intelligenceCycleFixture';
function fixture(){
 const f=cycleFixture(),id='rss:'+createHash('sha256').update('https://press.example/report').digest('hex');
 f.bridge.bundle.curated_evidence[0].source='OSINT';
 const record={id:'cifa:rss:'+id,content:{schema:'PERFILADOR_RSS_DOCUMENTARY_REFERENCE_V1',id,title:'Publicación documental de prueba',description:'Extracto de la fuente original, pendiente de corroboración independiente.',source:'Editorial de prueba',sourceReference:'https://press.example/report',publishedAt:'2026-08-25T10:29:17.000Z',acquiredAt:'2026-12-28T15:00:10.000Z',nativeCaptureRefs:['projects/'+f.cycle.projectId+'/rss_captures/'+'a'.repeat(64)],nativeArchiveRefs:[],excerptTruncated:true}};
 const admission={cycle:f.cycle,bridge:f.bridge,nativeBacking:{schema:'RSS_CUSTODIAL_BACKING_V1',records:[record],reviewDecisionCreated:false}};
 const annex:any={identity:{projectId:f.cycle.projectId,numeroExpediente:'QA-RSS',nombreExpediente:'Prueba sintética'},technicalInventory:{osintCount:0},executiveReportReference:{principalMapId:'map'},technicalMetadata:{completeSourceDocumentModel:{visualPlacements:[]}},sections:[{sectionId:'osint',title:'Fuentes abiertas',status:'NO DISPONIBLE EN EL EXPEDIENTE',content:['NO DISPONIBLE EN EL EXPEDIENTE'],records:[],facts:[],tables:[]}]};
 return {f,admission,annex};
}
test('selected RSS sources retain full excerpts, native references and distinct publication/reception dates in the technical annex',()=>{
 const {admission,annex}=fixture();attachAcceptedRssReportSupport(annex,admission);attachAcceptedRssReportSupport(annex,admission);
 expect(annex.sections[0].records).toHaveLength(1);expect(annex.technicalInventory.osintCount).toBe(1);
 const r=annex.sections[0].records[0];expect(r.technicalIds).toMatchObject({publishedAt:'2026-08-25T10:29:17.000Z',acquiredAt:'2026-12-28T15:00:10.000Z'});expect(r.limitations.join(' ')).toContain('extracto es parcial');expect(admission.nativeBacking.reviewDecisionCreated).toBe(false);
});
test('pending analysis, cross-case sources and an unadmitted OSINT layer cannot become report support',()=>{
 let x=fixture();x.admission.cycle.state='PENDING_REVIEW';expect(()=>attachAcceptedRssReportSupport(x.annex,x.admission)).toThrow('CYCLE_ANALYSIS_ACCEPTANCE_REQUIRED');
 x=fixture();x.admission.nativeBacking.records[0].content.nativeCaptureRefs=['projects/other/rss_captures/'+ 'a'.repeat(64)];expect(()=>attachAcceptedRssReportSupport(x.annex,x.admission)).toThrow('RSS_REPORT_SOURCE_BINDING_INVALID');
 x=fixture();x.admission.bridge.bundle.curated_evidence[0].source='FIELD';expect(()=>attachAcceptedRssReportSupport(x.annex,x.admission)).toThrow('RSS_REPORT_OSINT_ADMISSION_REQUIRED');
});
test('the compact Word/PDF shared physical representation contains the RSS localizer instead of leaving its source only in a ZIP',async()=>{
 const {admission,annex}=fixture();attachAcceptedRssReportSupport(annex,admission);
 const helpers={para:(text:string)=>new Paragraph(text),renderAsset:()=>[new Paragraph('map-asset-fixture')],visibleRecordLabel:(s:string)=>s},nodes=renderAnnexConsultation(annex,{map:{data:new Uint8Array([1])}} as any,[],[],helpers);
 const {Document}=await import('docx'),docx=await Packer.toBuffer(new Document({sections:[{children:nodes}]})),zip=await JSZip.loadAsync(docx),xml=await zip.file('word/document.xml')!.async('string');
 expect(xml).toContain('Editorial de prueba');expect(xml).toContain('Publicación documental de prueba');expect(xml).toContain('25/08/2026, 04:29:17');expect(xml).toContain('28/12/2026, 09:00:10');expect(xml).toContain('apartados/osint/fichas.json');
});
