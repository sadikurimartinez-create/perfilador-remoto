import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {createPandillasReportReviewedInputService} from './pandillasReportReviewedInputService';
import {reviewedMetadataHash} from './institutionalEvidenceReviewSeal';
import {validatePhotoAsset} from '@/modules/pandillas/photo-evidence/association';
import {detectMimeFromMagicBytes} from '@/utils/forensicFileIntegrity';
import type {ReviewedInputRef} from '@/modules/pandillas/pandillasReportReviewedInputContract';
import type {PhotoAsset} from '@/modules/pandillas/photo-evidence/contracts';
import {validateTacticalOriginal} from './pandillasReportTacticalOriginalContract';
type Dependencies={inputs:Pick<ReturnType<typeof createPandillasReportReviewedInputService>,'prepare'>;bucket:typeof getInstitutionalAdminBucket;now:()=>string};
const fail=():never=>{throw Error('REPORT_ORIGINAL_FILE_VERIFICATION_UNAVAILABLE');};
export type OriginalFileCheck={reference:ReviewedInputRef;status:'VERIFIED_ORIGINAL_BYTES';generation:string;sha256:string;bytes:number;mimeType:string;verifiedAt:string}|{reference:ReviewedInputRef;status:'SUPPORTED_FILE_BINDING_MISSING'};
/** Internal byte verifier. Uses governed PhotoAsset or explicit tactical paths; never follows URLs,
 * downloads derivatives, updates metadata, approves findings or admits geography. */
export function createPandillasReportOriginalFileVerificationService(overrides:Partial<Dependencies>={}){
 const deps={inputs:createPandillasReportReviewedInputService(),bucket:getInstitutionalAdminBucket,now:()=>new Date().toISOString(),...overrides};
 return {async verify(token:unknown,p:string,v:number,refs:ReviewedInputRef[],expectedActor?:string){try{
  const references=structuredClone(refs),source=await deps.inputs.prepare(token,p,v,references,expectedActor);
  if(source.projectId!==p||source.draftVersion!==v||source.metadataReviewVerified!==true||source.publicationAllowed!==false)fail();
  const baseline=reviewedMetadataHash(source),checks:OriginalFileCheck[]=[],pinned:Array<{path:string;generation:string;size:number;mimeType:string}>=[];
  let totalBytes=0;const verifiedAt=deps.now();if(!Number.isFinite(Date.parse(verifiedAt)))fail();
  for(const item of source.items){
   const r=item.record,asset=r.photoAsset as PhotoAsset|undefined;
   const tactical=item.reference.source==='TACTICAL_STREET_VIEW'?validateTacticalOriginal(r,p,item.reference.id):null;
   if(!tactical&&!asset){checks.push({reference:item.reference,status:'SUPPORTED_FILE_BINDING_MISSING'});continue;}
   if(!tactical){
   if(!['PHOTO','DOCUMENT_PHOTO'].includes(item.reference.source)||r.lifecycleDeletionPending||r.deleted)fail();
   validatePhotoAsset(asset!,p,item.reference.id);
   }
   const file=tactical??asset!.original;
   if(r.multimodalEvidence?.forensicIntegrity?.rawSha256!=null&&r.multimodalEvidence.forensicIntegrity.rawSha256!==file.sha256
    ||r.multimodalEvidence?.storageReference!=null&&r.multimodalEvidence.storageReference!==file.storagePath)fail();
   totalBytes+=file.size;if(totalBytes>20*1024*1024)fail();
   const latest=deps.bucket().file(file.storagePath),[before]=await latest.getMetadata(),generation=String(before.generation??'');
   if(!/^[1-9][0-9]{0,29}$/.test(generation)||String(before.size)!==String(file.size)||before.contentType!==file.mimeType)fail();
   if(tactical&&generation!==tactical.generation)fail();
   const original=deps.bucket().file(file.storagePath,{generation}),[fixed]=await original.getMetadata();
   if(String(fixed.generation)!==generation||String(fixed.size)!==String(file.size)||fixed.contentType!==file.mimeType)fail();
   const [bytes]=await original.download();
   if(bytes.length!==file.size||createHash('sha256').update(bytes).digest('hex')!==file.sha256||detectMimeFromMagicBytes(bytes)!==file.mimeType)fail();
   pinned.push({path:file.storagePath,generation,size:file.size,mimeType:file.mimeType});
   checks.push({reference:item.reference,status:'VERIFIED_ORIGINAL_BYTES',generation,sha256:file.sha256,bytes:file.size,mimeType:file.mimeType,verifiedAt});
  }
  async function revalidate(){try{
   const current=await deps.inputs.prepare(token,p,v,references,expectedActor);if(reviewedMetadataHash(current)!==baseline)fail();
   for(const f of pinned){const [m]=await deps.bucket().file(f.path).getMetadata();if(String(m.generation)!==f.generation||String(m.size)!==String(f.size)||m.contentType!==f.mimeType)fail();}
   if(reviewedMetadataHash(await deps.inputs.prepare(token,p,v,references,expectedActor))!==baseline)fail();
  }catch{return fail();}}
  await revalidate();
  return {schemaVersion:'PANDILLAS_ORIGINAL_FILE_CHECKS_V1' as const,projectId:p,draftVersion:v,sourceFingerprint:baseline,checks,
   allOriginalFilesVerified:checks.length>0&&checks.every(c=>c.status==='VERIFIED_ORIGINAL_BYTES'),lineageVerified:false as const,
   factualValidationPerformed:false as const,publicationAllowed:false as const,revalidate};
 }catch{return fail();}}};
}
