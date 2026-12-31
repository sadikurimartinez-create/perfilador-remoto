import type {WaReviewMedia,WaReviewSource} from './whatsappReview';

export const WA_PHOTO_CONTEXT_MS=5*60*1000;
export type WaPhotoMessage=Pick<WaReviewSource,'id'|'groupId'|'text'|'receivedAt'|'sourceSentAt'|'media'>&Partial<Pick<WaReviewSource,'providerMessageId'|'eventKind'|'groupName'>>;
export type WaPhotoCandidate=WaReviewMedia&{
 sourceMessageId:string;groupId:string;groupName:string;messageText:string;messageTextTruncated?:boolean;
 providerMessageId?:string;relation:'SAME'|'BEFORE'|'AFTER'|'SIMULTANEOUS';
};
export type WaPhotoContext={contextId:string;candidates:WaPhotoCandidate[];notice:string};

/** Candidate proximity is never an identity/affiliation determination. Walk only
 * consecutive image messages; an intervening text message ends each direction. */
export function selectWaPhotoCandidates(sources:WaReviewSource[],messages:WaPhotoMessage[]):WaPhotoCandidate[]{
 const candidates=new Map<string,WaPhotoCandidate>();
 const add=(message:WaPhotoMessage,anchor:WaReviewSource,relation:WaPhotoCandidate['relation'])=>{
  for(const media of message.media){
   if(!/^image\/(jpeg|png|webp|gif)$/.test(media.mimeType)||media.state==='AWAITING_BYTES'||candidates.has(media.assetId))continue;
   candidates.set(media.assetId,{...media,sourceMessageId:message.id,groupId:message.groupId,groupName:anchor.groupName,messageText:message.text.slice(0,4000),...(message.text.length>4000?{messageTextTruncated:true}:{}),...(message.providerMessageId?{providerMessageId:message.providerMessageId}:{}),relation});
  }
 };
 // Originals take precedence when an asset appears in more than one message.
 for(const source of sources)if(source.eventKind!=='REVOKE')add(source,source,'SAME');
 for(const anchor of sources){
  if(anchor.eventKind==='REVOKE')continue;
  const timestamp=Date.parse(anchor.sourceSentAt);
  if(!Number.isFinite(timestamp))continue;
  const byId=new Map(messages.filter(message=>message.groupId===anchor.groupId&&message.eventKind!=='REVOKE'&&Number.isFinite(Date.parse(message.sourceSentAt))&&Math.abs(Date.parse(message.sourceSentAt)-timestamp)<=WA_PHOTO_CONTEXT_MS).map(message=>[message.id,message]));
  byId.set(anchor.id,anchor);
  const ordered=[...byId.values()].sort((a,b)=>Date.parse(a.sourceSentAt)-Date.parse(b.sourceSentAt)||a.id.localeCompare(b.id)),index=ordered.findIndex(message=>message.id===anchor.id);
  for(const direction of [-1,1])for(let offset=1;offset<=6;offset++){
   const message=ordered[index+direction*offset];if(!message||!message.media.some(media=>/^image\//.test(media.mimeType)))break;
   // Same-second order is ambiguous, so do not imply it is known.
   const time=Date.parse(message.sourceSentAt);add(message,anchor,time===timestamp?'SIMULTANEOUS':time<timestamp?'BEFORE':'AFTER');
  }
 }
 return [...candidates.values()].slice(0,80);
}
