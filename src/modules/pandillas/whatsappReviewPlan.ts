import {WA_CAPTURE_FIELDS,waNormalize,waParseDate,type WaFinding,type WaReviewChoice,type WaReviewPreview} from './whatsappReview';
import {memberDomiciles,normalizeMemberDomiciles} from './memberDomiciles';
import {WA_MEMBER_PHOTO_KINDS} from './whatsappReviewPhotos';
export function validateWaChoice(finding:WaFinding,choice:WaReviewChoice){
 if(!choice||Object.keys(choice).some(k=>!['fieldIds','mediaAssetIds','replacements','target','memberPhotoCount','memberPhotos','photoContextId'].includes(k))||!Array.isArray(choice.fieldIds)||choice.fieldIds.length>35||new Set(choice.fieldIds).size!==choice.fieldIds.length||choice.fieldIds.some(id=>!finding.fields.some(f=>f.id===id))||!Array.isArray(choice.mediaAssetIds)||choice.mediaAssetIds.length>12||new Set(choice.mediaAssetIds).size!==choice.mediaAssetIds.length||choice.mediaAssetIds.some(id=>!finding.sources.some(s=>s.media.some(m=>m.assetId===id)))||!choice.fieldIds.length&&!choice.mediaAssetIds.length&&!choice.memberPhotoCount)throw Error('WA_REVIEW_INPUT_INVALID');
 if(choice.memberPhotoCount!==undefined&&(finding.kind!=='INTEGRANTE'||!Number.isSafeInteger(choice.memberPhotoCount)||choice.memberPhotoCount<0||choice.memberPhotoCount>80))throw Error('WA_REVIEW_INPUT_INVALID');
 if(choice.memberPhotos!==undefined){
  if(finding.kind!=='INTEGRANTE'||!Array.isArray(choice.memberPhotos)||choice.memberPhotos.length>80||choice.memberPhotoCount!==choice.memberPhotos.length||new Set(choice.memberPhotos.map(photo=>photo?.assetId)).size!==choice.memberPhotos.length||choice.memberPhotos.some(photo=>!photo||Object.keys(photo).sort().join()!=='assetId,kind,sourceMessageId'||!Object.hasOwn(WA_MEMBER_PHOTO_KINDS,photo.kind)||![photo.assetId,photo.sourceMessageId].every(value=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value)))||Object.keys(WA_MEMBER_PHOTO_KINDS).some(kind=>choice.memberPhotos!.filter(photo=>photo.kind===kind).length>10))throw Error('WA_REVIEW_INPUT_INVALID');
  if(choice.memberPhotos.length&&!(typeof choice.photoContextId==='string'&&/^[a-f0-9]{64}$/.test(choice.photoContextId)))throw Error('WA_REVIEW_INPUT_INVALID');
 }
 if(choice.photoContextId!==undefined&&(!choice.memberPhotos?.length||!/^[a-f0-9]{64}$/.test(choice.photoContextId)))throw Error('WA_REVIEW_INPUT_INVALID');
 if(choice.replacements!==undefined&&(!Array.isArray(choice.replacements)||new Set(choice.replacements).size!==choice.replacements.length||choice.replacements.some(id=>!choice.fieldIds.includes(id))))throw Error('WA_REVIEW_INPUT_INVALID');
 const target=choice.target;
 if(!target||Object.keys(target).some(k=>!['mode','gangId','custodyProjectId','eventId','memberMode','memberRecordId','memberFingerprint','sourceGangId','name','role','confirmDistinct'].includes(k))||!['EXISTING','CREATE','EVENT_ONLY'].includes(target.mode)||Object.entries(target).some(([key,value])=>key==='confirmDistinct'?typeof value!=='boolean':typeof value!=='string')||Object.values(target).some(v=>typeof v==='string'&&(v.length>512||/[\x00-\x1f]/.test(v)))||(target.name?.length??0)>240||(target.role?.length??0)>160)throw Error('WA_REVIEW_INPUT_INVALID');
 if(target.mode==='CREATE'&&finding.kind!=='PANDILLA'||target.mode==='EVENT_ONLY'&&finding.kind!=='EVENTO'||finding.kind==='INTEGRANTE'&&!['NEW','EXISTING','LINK'].includes(target.memberMode??''))throw Error('WA_REVIEW_INPUT_INVALID');
}
/** Pure append/explicit-replace plan. Unknown properties and existing arrays survive. */
export function planWaFieldChanges(finding:WaFinding,choice:WaReviewChoice,before:Record<string,any>){
 validateWaChoice(finding,choice);const after=structuredClone(before),differences:WaReviewPreview['differences']=[];
 for(const field of finding.fields.filter(f=>choice.fieldIds.includes(f.id))){
  const spec=Object.hasOwn(WA_CAPTURE_FIELDS[finding.kind],field.path)?WA_CAPTURE_FIELDS[finding.kind][field.path]:undefined;if(!spec)throw Error('WA_REVIEW_INPUT_INVALID');
  if(finding.kind==='INTEGRANTE'&&field.path==='domicilioConocido'){
   const old=memberDomiciles(after),rows=structuredClone(old);let index=rows.findIndex(row=>waNormalize(row.domicilio)===waNormalize(field.value));
   if(index<0){index=rows.length;rows.push({id:'wa-'+finding.id.slice(0,32)+'-'+field.id,domicilio:field.value,principal:!rows.some(row=>row.principal)});}
   if(choice.replacements?.includes(field.id))rows.forEach((row,i)=>{row.principal=i===index;});
   Object.assign(after,normalizeMemberDomiciles({...after,domicilios:rows}));
   differences.push({fieldId:field.id,label:'Domicilios: añadir sin borrar; sustituir cambia el principal',before:old,after:rows});continue;
  }
  const parts=field.path.split('.');let parent=after;for(const part of parts.slice(0,-1)){parent[part]={...(parent[part]??{})};parent=parent[part];}
  const key=parts[parts.length-1],old=parent[key];let next:any=field.value;
  if(spec.type==='date'){next=waParseDate(field.value);if(!next)throw Error('WA_REVIEW_INPUT_INVALID');}
  if(spec.type==='age')next=Number(field.value);
  if(spec.type==='list'||finding.kind==='PANDILLA'&&field.path==='ilicitos'){
   const values=Array.isArray(old)?[...old]:[];if(!values.some(v=>typeof v==='string'&&waNormalize(v)===waNormalize(field.value)))values.push(field.value);next=values;
  }else if(old!==undefined&&old!==null&&old!==''&&JSON.stringify(old)!==JSON.stringify(next)){
   if(!choice.replacements?.includes(field.id)){
    if(spec.type==='text'&&!['nombre','curp','telefono'].includes(field.path))next=String(old).includes(field.value)?old:String(old)+'\n'+field.value;
    else throw Error('WA_REVIEW_REPLACEMENT_CONFIRMATION');
   }
  }
  parent[key]=next;differences.push({fieldId:field.id,label:spec.label,before:old??null,after:next});
 }
 return {after,differences};
}
