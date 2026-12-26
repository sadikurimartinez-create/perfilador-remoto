jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminBucket:jest.fn()}));
jest.mock('@/utils/institutionalPdfRenderer',()=>({readDocx:jest.fn()}));
import {getInstitutionalAdminBucket} from '../src/lib/firebaseAdmin';
import {readDocx} from '../src/utils/institutionalPdfRenderer';
import {prepareCycleDeliveryArtifact} from '../src/services/perfiladorCycleDeliveryArtifact';
import {cycleFixture} from './helpers/intelligenceCycleFixture';
import {canonicalCycleBinding} from '../src/utils/canonicalCycleDocument';
import {PDFDocument} from 'pdf-lib';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=(v:Buffer)=>'sha256:'+createHash('sha256').update(v).digest('hex');
function setup(){const f=cycleFixture(),bytes=Buffer.from('private-test-only-docx'),saved=new Map<string,Buffer>(),manifest:any={packageId:'package-qa',snapshotHash:'a'.repeat(64),analyticalCycleBinding:canonicalCycleBinding({cycle:f.cycle,bridge:f.bridge}),documentGovernance:{version:1,issuedAt:'2026-12-20T12:00:00Z',folio:'QA-201226-01-Per',authorName:'QA',classification:'Confidencial'},artifacts:{executiveReport:{storagePath:'qa-docx',sha256:sha(bytes),sizeBytes:bytes.length}}};
 (readDocx as jest.Mock).mockResolvedValue({blocks:[{kind:'IMAGE',visualId:'executive-territorial-map',data:readFileSync('tests/fixtures/p6/map-POLYGON.png')}]});
 (getInstitutionalAdminBucket as jest.Mock).mockReturnValue({file:(path:string)=>({getMetadata:async()=>[{size:bytes.length,metadata:{sha256:sha(bytes)}}],download:async()=>[path==='qa-docx'?bytes:saved.get(path)],save:async(value:Buffer)=>{if(saved.has(path))throw Object.assign(Error('exists'),{code:412});saved.set(path,Buffer.from(value));}})});return {...f,manifest,saved};}
test('briefing is derived without AI and retry preserves identical PDF bytes',async()=>{const f=setup(),first=await prepareCycleDeliveryArtifact(f.cycle,f.manifest,'BRIEFING',true),retry=await prepareCycleDeliveryArtifact(f.cycle,f.manifest,'BRIEFING',true);expect(first.artifact).toEqual(retry.artifact);expect(first.preview.lines[0]).toBe(f.output.dictamen_ejecutivo);expect((await PDFDocument.load(f.saved.get(first.artifact!.storagePath)!)).getPageCount()).toBe(1);expect(f.saved.size).toBe(1);},30000);
test('sanitized derivative keeps only independently supported urban content and an explicit review warning',async()=>{const f=setup(),preview=await prepareCycleDeliveryArtifact(f.cycle,f.manifest,'SANITIZED');expect(preview.preview.warning).toMatch(/revisión expresa/);expect(preview.preview.lines).toContain(f.output.premisas_e_inferencias[0].text+' Límite: '+f.output.premisas_e_inferencias[0].limitation);f.manifest.analyticalCycleBinding.documentaryEvidence[0].source='C5I';await expect(prepareCycleDeliveryArtifact(f.cycle,f.manifest,'SANITIZED')).rejects.toThrow('No hay hallazgos');});
test('changed accepted hash or source Word bytes blocks a derivative',async()=>{const f=setup();f.manifest.analyticalCycleBinding.outputHash='changed';await expect(prepareCycleDeliveryArtifact(f.cycle,f.manifest,'BRIEFING')).rejects.toThrow('CYCLE_PACKAGE_BINDING_REQUIRED');f.manifest.analyticalCycleBinding.outputHash=f.cycle.analysis!.outputHash;f.manifest.artifacts.executiveReport.sha256='sha256:'+'0'.repeat(64);await expect(prepareCycleDeliveryArtifact(f.cycle,f.manifest,'BRIEFING')).rejects.toThrow('CYCLE_DELIVERY_INTEGRITY');});
