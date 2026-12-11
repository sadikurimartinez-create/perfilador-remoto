import 'server-only';
import {createPandillasReportSelectedFinalPackageService} from './pandillasReportSelectedFinalPackageService';
import {InstitutionalReportPackageService} from './institutionalReportPackageService';
import {AdminInstitutionalReportPackageRepository,AdminInstitutionalReportPackageStorage} from './institutionalReportAdminRepository';

export function createPandillasReportSelectedFinalPersistenceService(deps:{
 packages:Pick<ReturnType<typeof createPandillasReportSelectedFinalPackageService>,'prepare'>;
 persistence?:(context:any,revalidate:()=>Promise<any>)=>Pick<InstitutionalReportPackageService,'persistGeneratedPackage'>;
}){
 const persistence=deps.persistence??((context,revalidate)=>new InstitutionalReportPackageService(
  new AdminInstitutionalReportPackageRepository(context),new AdminInstitutionalReportPackageStorage(),()=>new Date().toISOString(),revalidate));
 return {async persist(...args:Parameters<typeof deps.packages.prepare>){try{
  const prepared=await deps.packages.prepare(...args);
  if(prepared.status==='BLOCKED')return prepared;
  if(prepared.projectId!==args[1]||prepared.draftVersion!==args[2]||prepared.scope!=='SELECTED_EXISTING_FINAL_INPUTS_ONLY'
   ||prepared.stored!==false||prepared.certified!==false||prepared.published!==false)throw Error();
  const source=await prepared.revalidate(),scope=source.reportScope;
  if(scope?.kind!==prepared.scope||scope.draftVersion!==prepared.draftVersion||scope.contentFingerprint!==prepared.contentFingerprint||!/^sha256:[a-f0-9]{64}$/.test(scope.originalSourceFingerprint))throw Error();
  const manifest=await persistence(prepared.packageInput.generationContext,prepared.revalidate).persistGeneratedPackage(prepared.packageInput);
  if(manifest.state!=='GENERATED'||manifest.projectId!==prepared.projectId||manifest.generationScope?.kind!==scope.kind
   ||manifest.generationScope.draftVersion!==scope.draftVersion||manifest.generationScope.contentFingerprint!==scope.contentFingerprint)throw Error();
  return {status:'SELECTED_PACKAGE_STORED' as const,scope:prepared.scope,draftVersion:prepared.draftVersion,manifest,artifacts:{
   executiveReport:prepared.packageInput.reportBlob,technicalAnnex:prepared.packageInput.annexBlob,
   executivePdf:prepared.packageInput.pdfArtifacts.executive,technicalAnnexPdf:prepared.packageInput.pdfArtifacts.annex}};
 }catch(cause){const error=Error('REPORT_SELECTED_FINAL_PERSISTENCE_UNAVAILABLE');Object.defineProperty(error,'cause',{value:cause,enumerable:false});throw error;}}};
}
