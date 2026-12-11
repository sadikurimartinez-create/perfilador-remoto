import 'server-only';
import {createHash} from 'crypto';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
/** Snapshot identity only, never permission to certify/publish or source admission. */
export function assertInstitutionalDecisionSnapshot(manifest:any,seals:any,input:any,projectId:string,currentSourceFingerprint?:string,currentSelectedSourceFingerprint?:string){
 const fail=():never=>{throw Error('REPORT_DECISION_SNAPSHOT_MISMATCH');};
 const hash=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
 if(!seals||manifest.projectId!==projectId||seals.projectId!==projectId||seals.packageId!==manifest.packageId
  ||seals.inputHash!==hash(input.institutionalReportInput)||seals.modelHash!==hash(input.institutionalDocumentModel))return fail();
 const scope=manifest.generationScope;
 if(!scope){if(seals.generationScope!==undefined||currentSourceFingerprint!==undefined&&seals.sourceFingerprint!==currentSourceFingerprint)return fail();return;}
 if(Object.keys(scope).sort().join()!=='contentFingerprint,draftVersion,kind,originalSourceFingerprint'
  ||scope.kind!=='SELECTED_EXISTING_FINAL_INPUTS_ONLY'||!Number.isSafeInteger(scope.draftVersion)||scope.draftVersion<1
  ||!/^[a-f0-9]{64}$/.test(scope.contentFingerprint)||!/^sha256:[a-f0-9]{64}$/.test(scope.originalSourceFingerprint)
  ||canonicalSemanticValue(seals.generationScope)!==canonicalSemanticValue(scope)
  ||canonicalSemanticValue(manifest.lineage?.contract?.selectionScope)!==canonicalSemanticValue(scope)
  ||currentSelectedSourceFingerprint!==scope.originalSourceFingerprint)return fail();
 const derived='sha256:'+createHash('sha256').update(JSON.stringify([scope.originalSourceFingerprint,scope.kind,scope.contentFingerprint])).digest('hex');
 if(seals.sourceFingerprint!==derived||manifest.lineage?.contract?.authorizedSourceFingerprint!==derived)return fail();
}
