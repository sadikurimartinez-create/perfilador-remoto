/** Internal persisted-byte binding, not proof of provider authority or admission.
 * No URL, R4 document asset or generated image can substitute for this binding. */
export function validateTacticalOriginal(record:any,projectId:string,locatorId:string){
 const fail=():never=>{throw Error('REPORT_TACTICAL_ORIGINAL_INVALID');};
 const binding=record?.tacticalOriginal;
 if(!binding)return null;
 const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
 if(!id(projectId)||!id(locatorId)||binding.schemaVersion!=='PANDILLAS_TACTICAL_ORIGINAL_V1'
  ||binding.projectId!==projectId||binding.locatorId!==locatorId||record.projectId!==projectId
  ||binding.kind!=='CAPTURED_ORIGINAL'||record.deleted||record.lifecycleDeletionPending)return fail();
 const f=binding.file;
 if(!f||!['image/png','image/jpeg'].includes(f.mimeType)||!Number.isSafeInteger(f.size)||f.size<1||f.size>20*1024*1024
  ||typeof f.sha256!=='string'||!/^[a-f0-9]{64}$/.test(f.sha256)
  ||typeof f.generation!=='string'||!/^[1-9][0-9]{0,29}$/.test(f.generation))return fail();
 const ext=f.mimeType==='image/png'?'png':'jpg';
 if(f.storagePath!==`projects/${projectId}/pandillas-tactical-originals/${locatorId}/${f.sha256}.${ext}`)return fail();
 return {storagePath:f.storagePath as string,sha256:f.sha256 as string,size:f.size as number,mimeType:f.mimeType as string,generation:f.generation as string};
}
