jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(),getInstitutionalAdminBucket:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/services/institutionalIntelligenceTasking',()=>({executeInstitutionalTasking:jest.fn(),checkedTasking:jest.fn((record)=>record)}));
jest.mock('@/services/perfiladorOrderedContext',()=>({readOrderedFlowContext:jest.fn()}));
jest.mock('@/services/perfiladorStoredSweepImage',()=>({readStoredSweepImage:jest.fn(),assertStoredSweepImagesCurrent:jest.fn()}));
jest.mock('@/services/perfiladorContextGeneration',()=>({generatePerfiladorContext:jest.fn()}));
jest.mock('@/services/institutionalReportAdminRepository',()=>({AdminInstitutionalReportPackageRepository:jest.fn()}));
jest.mock('@/services/perfiladorCycleDeliveryArtifact',()=>({prepareCycleDeliveryArtifact:jest.fn()}));
jest.mock('@/services/institutionalReportReviewContextService',()=>({createInstitutionalReportReviewContextService:jest.fn()}));
jest.mock('@/services/institutionalReportDecisionBoundary',()=>({executeInstitutionalReportDecision:jest.fn()}));
jest.mock('@/services/institutionalReportSourceService',()=>({resolveAuthorizedInstitutionalReportSource:jest.fn()}));
jest.mock('@/services/perfiladorWa5V1Integration',()=>({readAcceptedPerfiladorWa5V1Private:jest.fn()}));
jest.mock('@/services/analyticalTechnicalAnnex',()=>({resolveAnalyticalTechnicalAnnex:jest.fn()}));
import {createHash} from 'node:crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '../src/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {executeInstitutionalTasking} from '../src/services/institutionalIntelligenceTasking';
import {readOrderedFlowContext} from '../src/services/perfiladorOrderedContext';
import {readStoredSweepImage} from '../src/services/perfiladorStoredSweepImage';
import {generatePerfiladorContext} from '../src/services/perfiladorContextGeneration';
import {AdminInstitutionalReportPackageRepository} from '../src/services/institutionalReportAdminRepository';
import {prepareCycleDeliveryArtifact} from '../src/services/perfiladorCycleDeliveryArtifact';
import {createInstitutionalReportReviewContextService} from '../src/services/institutionalReportReviewContextService';
import {executeInstitutionalReportDecision} from '../src/services/institutionalReportDecisionBoundary';
import {resolveAuthorizedInstitutionalReportSource} from '../src/services/institutionalReportSourceService';
import {readAcceptedPerfiladorWa5V1Private} from '../src/services/perfiladorWa5V1Integration';
import {resolveAnalyticalTechnicalAnnex} from '../src/services/analyticalTechnicalAnnex';
import {intelligenceCycleCommand,resolveAcceptedIntelligenceCycle,authorizeCycleDeliveryDownload,generateCanonicalCycleProposal} from '../src/services/perfiladorIntelligenceCycleService';
import {cycleFixture,at} from './helpers/intelligenceCycleFixture';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
import {cycleHash,documentaryEvidenceCards,buildAnalyticalBridge} from '../src/utils/perfiladorAnalyticalBridge';
import {canonicalCycleBinding} from '../src/utils/canonicalCycleDocument';
import {cycleRecommendations,cycleGaps} from '../src/utils/perfiladorCycleControls';
const projectId='cycle-qa',base='projects/'+projectId,command=(operation:string,input:any={})=>intelligenceCycleCommand(projectId,'TEST_ONLY_SESSION',operation,input);
const sha=(b:Buffer)=>'sha256:'+createHash('sha256').update(b).digest('hex');
function setup(){
 const f=cycleFixture(),db=adminFixture({[base]:{nombre:'QA',estado:'CERRADO',sentinel:'original-preserved'}}),files=new Map<string,{bytes:Buffer;metadata:any}>();
 (getInstitutionalAdminDb as jest.Mock).mockReturnValue(db.db);
 (authorizeInstitutionalProjectAccess as jest.Mock).mockImplementation(async({projectId:id}:any)=>({allowed:true,projectId:id,actor:{institutionalUserId:'qa',username:'QA',role:'ADMIN'},project:{name:'Área contextual QA'}}));
 (executeInstitutionalTasking as jest.Mock).mockResolvedValue({status:'CURRENT',current:f.tasking,reasons:['TASKING_PROJECT_READ_ONLY']});
 (readOrderedFlowContext as jest.Mock).mockImplementation(async()=>({records:structuredClone(f.records),fingerprint:f.fingerprint}));
 const signed=jest.fn(async()=>['https://storage.googleapis.com/test-only/file']);
 (getInstitutionalAdminBucket as jest.Mock).mockReturnValue({file:(path:string)=>({save:async(bytes:Buffer,options:any)=>{if(files.has(path))throw Object.assign(Error('immutable'),{code:412});files.set(path,{bytes:Buffer.from(bytes),metadata:options.metadata.metadata});},getMetadata:async()=>{const f=files.get(path);if(!f)throw Error('NOT_FOUND');return [{size:f.bytes.length,metadata:f.metadata}];},download:async()=>[files.get(path)!.bytes],getSignedUrl:signed})});
 (readStoredSweepImage as jest.Mock).mockResolvedValue({binding:{id:'photo-qa'},imageMimeType:'image/jpeg',imageBase64:'TEST_ONLY'});
 (generatePerfiladorContext as jest.Mock).mockResolvedValue({text:JSON.stringify(f.output),provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{},{}]});
 const artifacts:any={};for(const [i,key]of ['executiveReport','technicalAnnex','executivePdf','technicalAnnexPdf','technicalData'].entries()){const bytes=Buffer.from('distinct-qa-artifact-'+i),path=base+'/reports/qa/'+key;files.set(path,{bytes,metadata:{sha256:sha(bytes),projectId}});artifacts[key]={kind:key==='technicalData'?'TECHNICAL_DATA':key==='executiveReport'?'EXECUTIVE_REPORT':key==='executivePdf'?'EXECUTIVE_PDF':key==='technicalAnnex'?'TECHNICAL_ANNEX':'TECHNICAL_ANNEX_PDF',state:'STORED',storagePath:path,sha256:sha(bytes),sizeBytes:bytes.length,filename:key+'.qa'};}
 const manifest:any={projectId,packageId:'package-qa',version:1,state:'GENERATED',snapshotHash:'f'.repeat(64),formatContract:'DOCX_PDF',deliveryContract:'DUAL_DOCUMENT_V1',artifacts,pdfParity:{status:'PASS',sourceDocxHashes:[artifacts.executiveReport.sha256,artifacts.technicalAnnex.sha256]},documentGovernance:{classification:'Confidencial'},analyticalCycleBinding:canonicalCycleBinding({cycle:f.cycle,bridge:f.bridge})};
 (AdminInstitutionalReportPackageRepository as jest.Mock).mockImplementation(()=>({get:async()=>manifest,list:async()=>[manifest]}));
 (prepareCycleDeliveryArtifact as jest.Mock).mockResolvedValue({digest:'preview-qa',preview:{title:'QA',lines:['Literal accepted output'],map:null},artifact:undefined});
 const seedCycle=(state='ACCEPTED')=>{const value={...f.cycle,state,inputFingerprint:cycleHash({base:f.fingerprint,followup:[]})};db.seed(base+'/intelligence_cycle_state/current',{id:value.id,version:1});db.seed(base+'/intelligence_cycle_versions/'+value.id,value);const bytes=Buffer.from(JSON.stringify({bridge:f.bridge}));files.set(`${base}/intelligence-cycle/${value.id}/${value.analysis!.bridgeRef}.json`,{bytes,metadata:{projectId,sha256:sha(bytes)}});return value;};
 const issue=()=>{db.seed(base+'/reportCertifications/cert-qa',{projectId,status:'CERTIFIED',documentArtifactHash:artifacts.executiveReport.sha256});db.seed(base+'/reportPublications/pub-qa',{projectId,status:'PUBLISHED',certificationId:'cert-qa',documentArtifactReference:artifacts.executiveReport.storagePath,documentArtifactHash:artifacts.executiveReport.sha256});};
 return {...f,db,files,seedCycle,manifest,issue,signed};
}
beforeEach(()=>jest.clearAllMocks());

test('canonical generation preserves the precise omitted-layer field error through transport wrapping',async()=>{
 const f=setup(),records=[...f.records,{id:'denue-qa',step:'denue',path:'denue/fixture',kind:'PERSISTED_SOURCE',content:JSON.stringify({count:17,scope:'Directorio; no flujo observado'})}],cards=documentaryEvidenceCards(records as any,'Área contextual QA'),tasking=structuredClone(f.tasking);
 tasking.payload.collection_plan.push({...tasking.payload.collection_plan[0],source:'DENUE'});
 const fingerprint=cycleHash(records),evaluation={...f.evaluation,inputFingerprint:fingerprint,choices:{...f.evaluation.choices,cardIds:cards.map(c=>c.id)}},bridge=buildAnalyticalBridge(projectId,tasking,cards,[evaluation],fingerprint,at),output=structuredClone(f.output);
 output.brechas_verificacion=bridge.bundle.intelligence_gaps.slice(0,2).map(g=>({...f.output.brechas_verificacion[0],gap_code:g.code,source:g.source}));
 (generatePerfiladorContext as jest.Mock).mockImplementation(async(_parts,options)=>{
   const text=JSON.stringify(output);
   try { options.validateText(text); } catch { throw Error('GOOGLE_AI_UNAVAILABLE'); }
   return {text,provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{}]};
 });
 await expect(generateCanonicalCycleProposal({tasking,cards} as any,bridge,async()=>{})).rejects.toMatchObject({field:'analysis'});
 expect(generatePerfiladorContext).toHaveBeenCalledTimes(2);
 expect((generatePerfiladorContext as jest.Mock).mock.calls[1][0][0].text).toContain('DENUE');
 expect(f.db.get(base)).toEqual({nombre:'QA',estado:'CERRADO',sentinel:'original-preserved'});
});

test('a real transport or billing failure is not overwritten by a field diagnostic',async()=>{
 const f=setup(),failure=Error('TEST_ONLY_BILLING_DISABLED');
 (generatePerfiladorContext as jest.Mock).mockResolvedValueOnce({text:JSON.stringify(f.output),provider:'TEST_ONLY',model:'TEST_ONLY',providerAttempts:[{}]}).mockRejectedValueOnce(failure);
 await expect(generateCanonicalCycleProposal({tasking:f.tasking,cards:f.cards} as any,f.bridge,async()=>{})).rejects.toBe(failure);
 expect(generatePerfiladorContext).toHaveBeenCalledTimes(2);
});
test('visual synthesis accepts more than six selected photographs and preserves collection identity',async()=>{
 const f=setup(),ref=f.bridge.bundle.curated_evidence[0].evidence_ref;
 const cards=Array.from({length:9},(_,i)=>({...f.cards[0],id:ref.slice(ref.indexOf(':')+1),source:ref.split(':')[0],visualId:'image-'+i,visualCollection:i===8?'documents':'photos'}));
 await generateCanonicalCycleProposal({tasking:f.tasking,cards} as any,f.bridge,async()=>{});
 expect(readStoredSweepImage).toHaveBeenCalledTimes(9);expect(readStoredSweepImage).toHaveBeenCalledWith(projectId,'image-8','documents');
 const parts=(generatePerfiladorContext as jest.Mock).mock.calls[0][0];expect(parts.filter((p:any)=>p.inlineData)).toHaveLength(9);
});
test('native factual counts allow Mexican thousands formatting and source labels without accepting invented amounts',async()=>{const {assertDocumentaryNumerics}=await import('../src/services/perfiladorIntelligenceCycleService');const bundle={curated_evidence:[{summary:'Total de registros: 1183. Unidades: 835.'}]},output={dictamen_ejecutivo:'C5I conserva 1,183 registros y DENUE 835 unidades.',premisas_e_inferencias:[],hipotesis_evaluadas:[]};expect(()=>assertDocumentaryNumerics(output,bundle)).not.toThrow();for(const text of ['Se registran 1,184 reportes.','Se registran 1,18 reportes.','Se contabilizan 10km de recorrido.'])expect(()=>assertDocumentaryNumerics({...output,dictamen_ejecutivo:text},bundle)).toThrow('CYCLE_UNSUPPORTED_NUMERIC_CLAIM');});
test('source drift blocks accepted resolution without deleting the previous analysis',async()=>{const f=setup(),c=f.seedCycle();expect((await resolveAcceptedIntelligenceCycle(projectId,'TEST_ONLY_SESSION'))!.cycle.analysis!.output).toEqual(f.output);(readOrderedFlowContext as jest.Mock).mockResolvedValue({records:f.records,fingerprint:'changed'});await expect(resolveAcceptedIntelligenceCycle(projectId,'TEST_ONLY_SESSION')).rejects.toThrow('Cambiaron las fuentes');expect(f.db.get(base+'/intelligence_cycle_versions/'+c.id).analysis.output).toEqual(f.output);});
test('operational revisions do not change the immutable accepted source snapshot',async()=>{const f=setup(),c=f.seedCycle();const initial=await resolveAcceptedIntelligenceCycle(projectId,'TEST_ONLY_SESSION');f.db.seed(base+'/intelligence_cycle_versions/'+c.id,{...c,state:'EN_SEGUIMIENTO',revision:10,updatedAt:'2026-12-25T12:00:00Z'});expect(await resolveAcceptedIntelligenceCycle(projectId,'TEST_ONLY_SESSION')).toEqual(initial);});
test('revoked publication invalidates even an otherwise authorized download',async()=>{const f=setup();f.seedCycle();f.issue();const d={...f.delivery,packageHash:f.manifest.snapshotHash,expiresAt:'2099-01-01T00:00:00Z'};f.db.seed(base+'/intelligence_cycle_deliveries/'+d.id,d);f.db.seed(base+'/reportPublications/pub-qa',{status:'REVOKED'});await expect(authorizeCycleDeliveryDownload(projectId,'TEST_ONLY_SESSION',d.id,'PDF')).rejects.toThrow('certificación y emisión');expect(f.signed).not.toHaveBeenCalled();});


// The general review was retired by the six-stage product contract. Native
// proposal, historical admission and download guards above remain tested.
test.each(['START','CONFIRM_SOURCE_PLAN','EVALUATE','ANALYZE','ACCEPT','IMPORT_ACCEPTED_WA5','AUTHORIZE_DELIVERY','REVOKE_DELIVERY','FEEDBACK','NEW_CYCLE','DECIDE_PACKAGE'])('retired operation %s cannot mutate the case, its archive or evaluations',async operation=>{const f=setup(),before=f.db.entries();await expect(intelligenceCycleCommand(projectId,'TEST_ONLY_SESSION',operation,{})).rejects.toThrow('ANALYTICAL_REVIEW_RETIRED');expect(f.db.entries()).toEqual(before);expect(generatePerfiladorContext).not.toHaveBeenCalled();});
