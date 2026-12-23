jest.mock('server-only',()=>({}),{virtual:true});
const mockList=jest.fn(),mockCertify=jest.fn(async()=>({status:'CERTIFIED'})),mockSnapshot=jest.fn();
const mockDb=jest.fn(()=>{throw Error('NO_DATABASE_READ_EXPECTED');});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>mockDb()}));
jest.mock('@/services/institutionalReportAdminRepository',()=>({AdminInstitutionalReportPackageRepository:class{list=mockList;}}));
jest.mock('@/services/institutionalReportDecisionAdminRepository',()=>({AdminInstitutionalCertificationRepository:class{},AdminInstitutionalPublicationRepository:class{}}));
jest.mock('@/services/institutionalReportCertificationService',()=>({InstitutionalReportCertificationService:class{certifyInstitutionalReport=mockCertify;}}));
jest.mock('@/services/institutionalReportPublicationService',()=>({InstitutionalReportPublicationService:class{}}));
jest.mock('@/services/institutionalReportDecisionSnapshot',()=>({assertInstitutionalDecisionSnapshot:(...args:any[])=>mockSnapshot(...args)}));
import {executeInstitutionalReportDecision} from '@/services/institutionalReportDecisionBoundary';

test.each(['REQUEST_CERTIFICATION','CERTIFY','REQUEST_PUBLICATION','PUBLISH'])('the data ZIP cannot be substituted for a report in %s',async operation=>{
 const artifact=(key:string,kind:string,n:number)=>({kind,filename:key+(key==='technicalData'?'.zip':'.pdf'),storagePath:'projects/qa/'+key,sha256:'sha256:'+String(n).repeat(64),sizeBytes:100,state:'STORED'});
 const artifacts={executiveReport:artifact('executiveReport','EXECUTIVE_REPORT',1),technicalAnnex:artifact('technicalAnnex','TECHNICAL_ANNEX',2),executivePdf:artifact('executivePdf','EXECUTIVE_PDF',3),technicalAnnexPdf:artifact('technicalAnnexPdf','TECHNICAL_ANNEX_PDF',4),technicalData:artifact('technicalData','TECHNICAL_DATA',5)};
 mockList.mockResolvedValue([{projectId:'qa',packageId:'edition',state:'GENERATED',formatContract:'DOCX_PDF',deliveryContract:'DUAL_DOCUMENT_V1',annexPrintProfile:'CONSULTATION_WITH_COMPLETE_BACKING_V1',artifacts,pdfParity:{status:'PASS',sourceDocxHashes:[artifacts.executiveReport.sha256,artifacts.technicalAnnex.sha256]}}]);
 await expect(executeInstitutionalReportDecision(operation,{documentArtifactReference:artifacts.technicalData.storagePath,documentArtifactHash:artifacts.technicalData.sha256},{institutionalUserId:'qa',username:'QA',role:'ADMIN'} as any,'qa')).rejects.toThrow('REPORT_DECISION_SERVER_PACKAGE_REQUIRED');
 expect(mockSnapshot).not.toHaveBeenCalled();expect(mockCertify).not.toHaveBeenCalled();expect(mockDb).not.toHaveBeenCalled();
});
