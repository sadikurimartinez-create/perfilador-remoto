function panoramaIdentity(item:any){
 const m={...(item?.googleIntelligenceEvidence?.metadata?.streetView||{}),...(item?.streetViewMetadata||{})};
 let id=m.panoId||m.panoramaId||m.pano_id||item?.panoramaId||item?.metadata?.panoramaId;
 let heading=m.heading??item?.heading??item?.geometry?.heading??0;
 if(!id){try{const url=new URL(item?.previewUrl||item?.url||item?.imagen||item?.file_url||'', 'https://local.invalid');id=url.searchParams.get('pano');heading=url.searchParams.get('heading')??heading;}catch{}}
 return {id,date:m.captureDate||item?.captureDate||item?.metadata?.captureDate,heading:((Number(heading)%360)+360)%360};
}
export function knownSweepImage(pano:{panoramaId:string;captureDate:string},heading:number,images:any[]){
 return images.some(item=>{if(item.deleted)return false;const old=panoramaIdentity(item),angle=((heading%360)+360)%360;
  return old.id===pano.panoramaId&&Math.abs(((old.heading-angle+540)%360)-180)<.5&&(!old.date||old.date==='FECHA_NO_DISPONIBLE'||old.date===pano.captureDate||(typeof old.date==='string'&&pano.captureDate.startsWith(old.date)));
 });
}
export async function controlledSweepCaptureIdentity(projectId:string,panoramaKey:string,implementation:Pick<Crypto,'subtle'>=globalThis.crypto){
 if(!implementation?.subtle)throw Error('El navegador necesita una conexión segura para identificar la captura.');
 const bytes=await implementation.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([projectId,panoramaKey])));
 const hash=Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,'0')).join('');
 return {findingId:'geoint-'+hash,sourceEvidenceId:'sv-evidence-'+hash,traceabilityId:'trace-geoint-'+hash};
}
