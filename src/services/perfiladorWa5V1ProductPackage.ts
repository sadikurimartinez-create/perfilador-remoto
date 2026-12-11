import 'server-only';
import {createHash} from 'node:crypto';
import {getInstitutionalAdminBucket,getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {readAcceptedPerfiladorWa5V1Private} from './perfiladorWa5V1Integration';
import {buildWa5DoctrinalEdition} from './perfiladorWa5DoctrinalEdition';
import {prepareDoctrinalPackage} from './doctrinalProductPackage';
import {digest} from './doctrinalAcceptedAnalysis';
import {projectExecutive} from '@/utils/doctrinalExecutiveProjection';
import {renderWa5PortableProduct} from './perfiladorWa5PortableRenderer';
import {PDFDocument} from 'pdf-lib';
import {requireConfirmedIntelligenceTasking} from './institutionalIntelligenceTasking';
import {taskingCanonical} from '@/utils/intelligenceTasking';
import type {Authority,Backing,Edition} from '@/types/doctrinalProductPackage';

type Input={projectId:string;session:string|undefined;analysisRef:string;classification:string;audience:string};
type Artifact={kind:'EXECUTIVE_REPORT'|'EXECUTIVE_PDF'|'TECHNICAL_ANNEX'|'TECHNICAL_ANNEX_PDF';storagePath:string;sha256:string;sizeBytes:number;filename:string};
export type Wa5V1ProductManifest={schema:'WA5_V1_DOCTRINAL_PACKAGE_V1';packageId:string;projectId:string;analysisRef:string;version:1;state:'GENERATED';
  classification:string;audience:string;taskingVersion:number;geographyRevision:string;sourceFingerprint:string;
  editionDigest:string;backingDigest:string;acceptanceDigest:string;acceptedBy:string;generatedAt:string;
  layoutValidation:'PDF_PHYSICAL_WORD_STRUCTURAL_V1';pdfPages:number;handlingCode:number;
  artifacts:{executiveReport:Artifact;executivePdf:Artifact;technicalAnnex:Artifact;technicalAnnexPdf:Artifact}};
const sha=(v:Buffer)=>'sha256:'+createHash('sha256').update(v).digest('hex');
const safeFilename=(v:string)=>v.replace(/[^A-Za-z0-9._-]/g,'_').slice(0,100);
const path=(projectId:string,analysisRef:string,key:string)=>`projects/${projectId}/reports/wa5-v1/${analysisRef}/v1/${key}`;

async function context(input:Input,date:string){
  const [privateData,source]=await Promise.all([
    readAcceptedPerfiladorWa5V1Private(input),
    resolveAuthorizedInstitutionalReportSource({projectId:input.projectId,sessionToken:input.session}),
  ]);
  if(source.projectId!==input.projectId||source.project.documentGovernance?.classification!==input.classification)throw Error('WA5_V1_CLASSIFICATION_CHANGED');
  const {edition,backing}=await buildWa5DoctrinalEdition({projectId:input.projectId,analysisRef:input.analysisRef,
    output:privateData.analysis.output,tasking:privateData.tasking,project:source.project,author:source.actor.displayName,
    classification:input.classification,audience:input.audience,registry:privateData.registry,backing:privateData.waBacking,date,version:1});
  return {privateData,source,edition,backing};
}

export async function previewPerfiladorWa5V1Edition(input:Input){
  const grant=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:input.session,action:'WRITE'});
  if(!grant.allowed||!['ADMIN','SUPER_ADMIN'].includes(grant.actor.role))throw Error('WA5_V1_EDITION_REVIEW_DENIED');
  const value=await context(input,new Date().toISOString().slice(0,10)),executive=projectExecutive(value.edition);
  if(!executive||executive.pages.length<8||executive.pages.length>12)throw Error('WA5_V1_EDITORIAL_INSUFFICIENCY');
  return {analysisRef:input.analysisRef,editionDigest:digest(value.edition),classification:input.classification,audience:input.audience,
    pageCount:executive.pages.length,pages:executive.pages.map(page=>({title:page.title,lines:page.lines,
      visuals:page.visuals.map(v=>({kind:v.kind,caption:v.caption,png:v.kind==='RECTOR'?v.png:undefined}))})),
    warning:'Los reportes WA conservan su carácter no validado. La confianza ALTO no está acreditada por reenvíos.'};
}

/** A distinct human acceptance binds the complete editorial edition and private backing. */
export async function acceptPerfiladorWa5V1Edition(input:Input&{confirm:true;expectedEditionDigest:string}){
  if(!input.confirm||!input.session)throw Error('WA5_V1_EDITION_ACCEPTANCE_REQUIRED');
  const access=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:input.session,action:'WRITE'});
  if(!access.allowed||!['ADMIN','SUPER_ADMIN'].includes(access.actor.role))throw Error('WA5_V1_EDITION_REVIEW_DENIED');
  const acceptedAt=new Date().toISOString(),date=acceptedAt.slice(0,10),value=await context(input,date),projected=projectExecutive(value.edition);
  if(!projected||projected.pages.length<8||projected.pages.length>12)throw Error('WA5_V1_EDITORIAL_INSUFFICIENCY');
  if(input.expectedEditionDigest!==digest(value.edition))throw Error('WA5_V1_EDITION_CHANGED_AFTER_REVIEW');
  const stored={schema:'WA5_V1_EDITION_ACCEPTANCE_V1',projectId:input.projectId,analysisRef:input.analysisRef,
    editionDigest:digest(value.edition),backingDigest:digest(value.backing),sourceFingerprint:value.source.sourceFingerprint,
    taskingVersion:value.privateData.tasking.version,geographyRevision:value.privateData.tasking.bindings.geography_revision,
    classification:input.classification,audience:input.audience,acceptedBy:`user:${access.actor.institutionalUserId}`,
    acceptedAt,status:'ACCEPTED'};
  const ref=getInstitutionalAdminDb().doc(`projects/${input.projectId}/wa5_v1_edition_acceptances/${input.analysisRef}`);
  try{await ref.create(stored);}catch(error){const prior=(await ref.get()).data();if(!prior||prior.status!=='ACCEPTED'||prior.editionDigest!==stored.editionDigest||prior.backingDigest!==stored.backingDigest||prior.acceptedBy!==stored.acceptedBy)throw error;}
  return {analysisRef:input.analysisRef,editionDigest:stored.editionDigest,status:'ACCEPTED' as const,pagesPlanned:projected.pages.length};
}

async function acceptedEdition(input:Input){
  if(!input.session)throw Error('WA5_V1_EDITION_ACCEPTANCE_REQUIRED');
  const ref=getInstitutionalAdminDb().doc(`projects/${input.projectId}/wa5_v1_edition_acceptances/${input.analysisRef}`);
  const acceptance=(await ref.get()).data();
  if(!acceptance||acceptance.schema!=='WA5_V1_EDITION_ACCEPTANCE_V1'||acceptance.status!=='ACCEPTED'||
     acceptance.analysisRef!==input.analysisRef||acceptance.classification!==input.classification||acceptance.audience!==input.audience)
    throw Error('WA5_V1_EDITION_ACCEPTANCE_REQUIRED');
  const value=await context(input,String(acceptance.acceptedAt).slice(0,10));
  if(acceptance.sourceFingerprint!==value.source.sourceFingerprint||acceptance.taskingVersion!==value.privateData.tasking.version||
     acceptance.geographyRevision!==value.privateData.tasking.bindings.geography_revision||
     acceptance.editionDigest!==digest(value.edition)||acceptance.backingDigest!==digest(value.backing))throw Error('WA5_V1_EDITION_STALE');
  return {acceptance,...value};
}

async function authority(input:Input,edition:Edition,acceptance:Record<string,any>):Promise<Authority>{
  const access=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:input.session,action:'GENERATE_REPORT'});
  const write=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:input.session,action:'WRITE'});
  const fresh=await acceptedEdition(input);
  if(!access.allowed||!write.allowed||access.actor.institutionalUserId!==write.actor.institutionalUserId||
     acceptance.editionDigest!==digest(fresh.edition)||acceptance.backingDigest!==digest(fresh.backing))throw Error('WA5_V1_AUTHORITY_CHANGED');
  for(const custodian of fresh.privateData.registry.source_refs.flatMap(row=>row.custodians)){
    const grant=await authorizeInstitutionalProjectAccess({projectId:custodian,sessionToken:input.session,action:'READ'});
    if(!grant.allowed||grant.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('WA5_V1_CUSTODY_DENIED');
  }
  return {actor:`user:${access.actor.institutionalUserId}`,mayReadExecutive:true,mayReadBacking:['ADMIN','SUPER_ADMIN'].includes(write.actor.role),
    reviewerAuthorized:['ADMIN','SUPER_ADMIN'].includes(write.actor.role),current:edition.binding,
    acceptance:{binding:edition.binding,editionDigest:acceptance.editionDigest,backingDigest:acceptance.backingDigest,
      reviewer:acceptance.acceptedBy,acceptedAt:acceptance.acceptedAt,status:'ACCEPTED'}};
}

export async function generatePerfiladorWa5V1Products(input:Input){
  const value=await acceptedEdition(input);
  const packageId=`wa5v1-${input.analysisRef}`;
  const ref=getInstitutionalAdminDb().doc(`projects/${input.projectId}/wa5_v1_packages/${packageId}`);
  const existing=(await ref.get()).data() as Wa5V1ProductManifest|undefined;
  if(existing){
    await authority(input,value.edition,value.acceptance);
    if(existing.schema!=='WA5_V1_DOCTRINAL_PACKAGE_V1'||existing.editionDigest!==digest(value.edition)||
      existing.backingDigest!==digest(value.backing)||existing.sourceFingerprint!==value.source.sourceFingerprint||
      existing.classification!==input.classification||existing.audience!==input.audience)throw Error('WA5_V1_PACKAGE_IMMUTABILITY');
    return {status:'GENERATED' as const,manifest:existing};
  }
  const prepared=await prepareDoctrinalPackage(input.projectId,input.session,{
    authority:()=>authority(input,value.edition,value.acceptance),
    edition:async()=>value.edition,backing:async()=>value.backing,render:renderWa5PortableProduct,
  });
  if(prepared.state!=='PREPARED')return {status:'EDITORIAL_INSUFFICIENCY' as const,artifactsGenerated:false};
  const now=new Date().toISOString(),name=safeFilename(value.edition.identity.folio),buffer=prepared.files;
  const pdfPages=(await PDFDocument.load(buffer.executivePdf)).getPageCount();
  if(pdfPages<8||pdfPages>12)throw Error('WA5_V1_EDITORIAL_PAGE_COUNT');
  const entries=[['executiveReport','EXECUTIVE_REPORT',buffer.executiveWord,'docx'],['executivePdf','EXECUTIVE_PDF',buffer.executivePdf,'pdf'],
    ['technicalAnnex','TECHNICAL_ANNEX',buffer.technicalWord,'docx'],['technicalAnnexPdf','TECHNICAL_ANNEX_PDF',buffer.technicalPdf,'pdf']] as const;
  const artifacts={} as Wa5V1ProductManifest['artifacts'];
  for(const [key,kind,bytes,ext] of entries)artifacts[key]={kind,storagePath:path(input.projectId,input.analysisRef,`${key}.${ext}`),
    sha256:sha(bytes),sizeBytes:bytes.length,filename:`${name}-v1-${key}.${ext}`};
  const manifest:Wa5V1ProductManifest={schema:'WA5_V1_DOCTRINAL_PACKAGE_V1',packageId,projectId:input.projectId,
    analysisRef:input.analysisRef,version:1,state:'GENERATED',classification:input.classification,audience:input.audience,
    taskingVersion:value.privateData.tasking.version,geographyRevision:value.privateData.tasking.bindings.geography_revision,
    sourceFingerprint:value.source.sourceFingerprint,editionDigest:digest(value.edition),backingDigest:digest(value.backing),
    acceptanceDigest:prepared.manifest.acceptance,acceptedBy:value.acceptance.acceptedBy,generatedAt:now,
    layoutValidation:'PDF_PHYSICAL_WORD_STRUCTURAL_V1',pdfPages,handlingCode:value.edition.identity.handling,artifacts};
  for(const [key,,bytes,ext] of entries){
    await authority(input,value.edition,value.acceptance);
    const artifact=artifacts[key],file=getInstitutionalAdminBucket().file(artifact.storagePath);
    try{await file.save(bytes,{resumable:false,preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:ext==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',metadata:{sha256:artifact.sha256,analysisRef:input.analysisRef}}});}
    catch(error:any){if(![409,412].includes(Number(error?.code)))throw error;const [old]=await file.download();
      // A previous attempt may have persisted this blob before its manifest. Use the
      // immutable bytes already under custody, never replace them on a retry.
      artifact.sha256=sha(old);artifact.sizeBytes=old.length;}
  }
  await authority(input,value.edition,value.acceptance);
  try{await ref.create(manifest);}catch(error){const old=(await ref.get()).data() as Wa5V1ProductManifest|undefined;
    if(!old||old.editionDigest!==manifest.editionDigest||old.backingDigest!==manifest.backingDigest||
      old.sourceFingerprint!==manifest.sourceFingerprint)throw error;
    return {status:'GENERATED' as const,manifest:old};}
  return {status:'GENERATED' as const,manifest};
}

/** Called before the historical package lookup; returns null only when this is not a V1 package. */
export async function authorizePerfiladorWa5V1Download(token:string,input:{projectId:string;packageId:string;format:'PDF'|'WORD';product?:'EXECUTIVE'|'TECHNICAL'}){
  if(!/^wa5v1-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.packageId))return null;
  const snapshot=await getInstitutionalAdminDb().doc(`projects/${input.projectId}/wa5_v1_packages/${input.packageId}`).get();
  if(!snapshot.exists)return null;
  const manifest=snapshot.data() as Wa5V1ProductManifest;
  if(!manifest||manifest.schema!=='WA5_V1_DOCTRINAL_PACKAGE_V1'||manifest.state!=='GENERATED'||
    manifest.projectId!==input.projectId||manifest.packageId!==input.packageId||`wa5v1-${manifest.analysisRef}`!==input.packageId||
    manifest.version!==1||manifest.pdfPages<8||manifest.pdfPages>12||manifest.layoutValidation!=='PDF_PHYSICAL_WORD_STRUCTURAL_V1')
    throw Error('WA5_V1_PACKAGE_INVALID');
  const request={projectId:input.projectId,session:token,analysisRef:manifest.analysisRef,classification:manifest.classification,audience:manifest.audience};
  const read=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:token,action:'READ'});
  if(!read.allowed)throw Error('WA5_V1_ACCESS_DENIED');
  const tasking=await requireConfirmedIntelligenceTasking(input.projectId,token);
  const root=`projects/${input.projectId}`;
  const [projectSnap,analysisSnap,analysisAcceptanceSnap,editionAcceptanceSnap]=await Promise.all([
    getInstitutionalAdminDb().doc(root).get(),
    getInstitutionalAdminDb().doc(`${root}/intelligence_exploitation_v1/${manifest.analysisRef}`).get(),
    getInstitutionalAdminDb().doc(`${root}/intelligence_exploitation_v1_acceptances/${manifest.analysisRef}`).get(),
    getInstitutionalAdminDb().doc(`${root}/wa5_v1_edition_acceptances/${manifest.analysisRef}`).get(),
  ]);
  if(!projectSnap.exists||projectSnap.data()?.documentGovernance?.classification!==manifest.classification)
    throw Error('WA5_V1_CLASSIFICATION_CHANGED');
  const analysis=analysisSnap.data(),analysisAcceptance=analysisAcceptanceSnap.data(),editionAcceptance=editionAcceptanceSnap.data();
  if(!analysis||!analysisAcceptance||!editionAcceptance||analysisAcceptance.status!=='ACCEPTED'||editionAcceptance.status!=='ACCEPTED'||
     analysis.outputDigest!==createHash('sha256').update(taskingCanonical(analysis.output)).digest('hex')||
     analysisAcceptance.outputDigest!==analysis.outputDigest||analysisAcceptance.technicalRegistryRef!==analysis.technicalRegistryRef||
     editionAcceptance.editionDigest!==manifest.editionDigest||editionAcceptance.backingDigest!==manifest.backingDigest||
     tasking.version!==manifest.taskingVersion||tasking.bindings.geography_revision!==manifest.geographyRevision||
     tasking.payload.audience_destination.unit!==manifest.audience||editionAcceptance.classification!==manifest.classification)
    throw Error('WA5_V1_PACKAGE_STALE');
  if(input.product==='TECHNICAL'){
    const value=await acceptedEdition(request),current=await authority(request,value.edition,value.acceptance);
    if(!current.mayReadBacking||!current.reviewerAuthorized||manifest.acceptanceDigest!==digest(current.acceptance)||
       manifest.sourceFingerprint!==value.source.sourceFingerprint)throw Error('WA5_V1_CUSTODY_DENIED');
  }
  const key=input.product==='TECHNICAL'?(input.format==='PDF'?'technicalAnnexPdf':'technicalAnnex'):(input.format==='PDF'?'executivePdf':'executiveReport');
  const artifact=manifest.artifacts[key];
  if(!artifact||!artifact.storagePath.startsWith(`projects/${input.projectId}/reports/wa5-v1/${manifest.analysisRef}/v1/`)||
     !/^sha256:[a-f0-9]{64}$/.test(artifact.sha256)||artifact.sizeBytes<1)throw Error('WA5_V1_PACKAGE_INVALID');
  const file=getInstitutionalAdminBucket().file(artifact.storagePath),[metadata]=await file.getMetadata();
  if(Number(metadata.size)!==artifact.sizeBytes||metadata.metadata?.sha256!==artifact.sha256)throw Error('WA5_V1_PACKAGE_INTEGRITY');
  const mime=input.format==='PDF'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const [url]=await file.getSignedUrl({version:'v4',action:'read',expires:Date.now()+300000,responseType:mime,
    responseDisposition:`attachment; filename="${safeFilename(artifact.filename)}"`});
  return {url,filename:artifact.filename,format:input.format,sizeBytes:artifact.sizeBytes};
}
