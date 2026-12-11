import 'server-only';
import {isExplicitInSituPhoto,deriveInSituPhotoOrchestrationItem} from './geoint/inSituPhotoCanonicalAdapter';
import type {ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
/** Classification through the existing field-photo contract, never independent
 * source authentication. Only original native fields enter the adapter. */
export function assessNativeSourceContract(reference:ReviewedInputRef,record:any){
 const result=(status:'NOT_CLASSIFIED'|'LIMITED'|'INELIGIBLE'|'CONTRACT_ELIGIBLE'|'CONFLICTING_METADATA',item?:ReturnType<typeof deriveInSituPhotoOrchestrationItem>)=>({
  status,method:item?'EXISTING_IN_SITU_PHOTO_ADAPTER' as const:null,
  authorityClassification:item?.source.authorityClassification??'UNKNOWN',integrityClassification:item?.source.integrityClassification??'UNKNOWN',
  eligibility:item?.eligibility??null,independentlyAuthenticated:false as const,admissionGranted:false as const,
 });
 if(reference.source!=='PHOTO'||!isExplicitInSituPhoto(record))return result('NOT_CLASSIFIED');
 const text=(v:unknown)=>typeof v==='string'?v:undefined;
 // Do not fill native ID, project, source evidence or geography from selection,
 // seals, local byte proof, normalizers or the authorized project projection.
 const item=deriveInSituPhotoOrchestrationItem({photoId:text(record.id)??'',expedienteId:text(record.expedienteId)??text(record.projectId),
  evidenceId:text(record.evidenceId),sourceEvidenceId:text(record.sourceEvidenceId),geographyId:text(record.geographyId),gpsSource:text(record.gpsSource),
  validado:record.validado===true,legacy:record.legacy===true});
 if(!item)return result('NOT_CLASSIFIED');
 const carriers=[record,record.epistemicIntegrity,record.epistemic].filter(Boolean);
 const tokens=carriers.flatMap(c=>[c.acquisitionMode,c.sourceIntegrityStatus,c.sourceStatus,c.sourceType,c.providerType]).filter(v=>typeof v==='string').map(v=>v.toUpperCase());
 if(carriers.some(c=>c.isSimulated===true||c.isDerived===true||c.isConnectivityOnly===true)||tokens.some(v=>['SIMULATED','MOCK','TEST','LEGACY','AI_GENERATED','DERIVED','CONNECTIVITY_ONLY','NON_AUTHORITATIVE','LEGACY_UNCLASSIFIED'].includes(v)))return result('CONFLICTING_METADATA',item);
 return result(item.eligibility==='ELIGIBLE'?'CONTRACT_ELIGIBLE':item.eligibility==='INELIGIBLE'?'INELIGIBLE':'LIMITED',item);
}
