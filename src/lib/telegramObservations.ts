export interface TelegramObservation {
 id:string;updateId:number;messageId:number;chatId:string;chatType:string;chat:string;chatUsername:string|null;
 texto:string;fecha:string;editedAt:string|null;acquiredAt:string;sourceReference:string;sourceUrl:string|null;
 coordinates:{lat:number;lng:number}|null;spatialStatus:'POINT_PROVIDED'|'NOT_PROVIDED';reviewStatus:'PENDING_REVIEW';
}
export interface TelegramAcquisition {
 status:'SUCCESS'|'EMPTY'|'PARTIAL'|'NOT_CONFIGURED'|'DISABLED';query:string;acquiredAt:string;updatesReceived:number;validMessages:number;matchedMessages:number;invalid:number;duplicates:number;excludedPrivate:number;unsupported:number;queueMayHaveMore:boolean;
 scope:'BOT_DELIVERED_GROUPS_AND_CHANNELS_ONLY';historyComplete:false;updatesAcknowledged:false;
}
export type TelegramObservations=TelegramObservation[]&{acquisition:TelegramAcquisition};
const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const date=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>0&&Number.isFinite(new Date(value*1000).getTime())?new Date(value*1000).toISOString():null;
export function normalizeTelegramUpdates(updates:unknown[],query:string,acquiredAt=new Date().toISOString()):TelegramObservations{
 const acquisition:TelegramAcquisition={status:'EMPTY',query,acquiredAt,updatesReceived:updates.length,validMessages:0,matchedMessages:0,invalid:0,duplicates:0,excludedPrivate:0,unsupported:0,queueMayHaveMore:updates.length>=100,scope:'BOT_DELIVERED_GROUPS_AND_CHANNELS_ONLY',historyComplete:false,updatesAcknowledged:false};
 const terms=query.split(/\s+OR\s+/i).map(norm).filter(Boolean),unique=new Map<string,TelegramObservation>();
 for(const update of updates as any[]){
  const message=update?.message??update?.channel_post??update?.edited_message??update?.edited_channel_post;
  if(!message){acquisition.unsupported++;continue;}
  if(message.chat?.type==='private'){acquisition.excludedPrivate++;continue;}
  const text=typeof message.text==='string'?message.text:typeof message.caption==='string'?message.caption:'',publishedAt=date(message.date);
  if(!Number.isSafeInteger(update.update_id)||update.update_id<0||!Number.isSafeInteger(message.message_id)||message.message_id<=0||!Number.isSafeInteger(message.chat?.id)||!['group','supergroup','channel'].includes(message.chat?.type)||!text.trim()||!publishedAt||Date.parse(publishedAt)>Date.parse(acquiredAt)+300000){acquisition.invalid++;continue;}
  const username=typeof message.chat.username==='string'&&/^[A-Za-z0-9_]{5,32}$/.test(message.chat.username)?message.chat.username:null;
  const coordinates=typeof message.location?.latitude==='number'&&typeof message.location?.longitude==='number'&&Number.isFinite(message.location.latitude)&&Number.isFinite(message.location.longitude)&&Math.abs(message.location.latitude)<=90&&Math.abs(message.location.longitude)<=180?{lat:message.location.latitude,lng:message.location.longitude}:null;
  const chatId=String(message.chat.id),id=`telegram:${chatId}:${message.message_id}`,sourceUrl=username&&['supergroup','channel'].includes(message.chat.type)?`https://t.me/${username}/${message.message_id}`:null;
  const observation:TelegramObservation={id,updateId:update.update_id,messageId:message.message_id,chatId,chatType:message.chat.type,chat:typeof message.chat.title==='string'?message.chat.title:username??chatId,chatUsername:username,texto:text,fecha:publishedAt,editedAt:date(message.edit_date),acquiredAt,sourceReference:id,sourceUrl,coordinates,spatialStatus:coordinates?'POINT_PROVIDED':'NOT_PROVIDED',reviewStatus:'PENDING_REVIEW'};
  const prior=unique.get(id);if(prior){acquisition.duplicates++;if(observation.updateId>prior.updateId)unique.set(id,observation);}else unique.set(id,observation);
 }
 acquisition.validMessages=unique.size;
 const result=[...unique.values()].filter(item=>terms.some(term=>norm(item.texto).includes(term))) as unknown as TelegramObservations;
 acquisition.matchedMessages=result.length;acquisition.status=acquisition.invalid?'PARTIAL':result.length?'SUCCESS':'EMPTY';Object.defineProperty(result,'acquisition',{value:acquisition,enumerable:false});return result;
}
export function emptyTelegramObservations(query:string,status:'NOT_CONFIGURED'|'DISABLED'):TelegramObservations{const result=normalizeTelegramUpdates([],query);result.acquisition.status=status;return result;}
export function buildTelegramContext(data:any,budget=30000){
 let chars=0;const included:any[]=[];for(const message of data.messages??[]){const row={id:message.id,text:message.texto,chat:message.chat,chatId:message.chatId,publishedAt:message.fecha,editedAt:message.editedAt,sourceReference:message.sourceReference,url:message.sourceUrl,coordinates:message.coordinates,circleStatus:message.circleStatus};const size=JSON.stringify(row).length;if(chars+size>budget)continue;included.push(row);chars+=size;}
 return JSON.stringify({source:'TELEGRAM_BOT_DELIVERED_MESSAGES_UNVERIFIED_CONTEXT',acquisition:data.acquisition??{status:'FAILED',error:data.error},spatialWarning:'Solo puntos proporcionados por Telegram pueden contrastarse con el círculo. Las menciones textuales no acreditan ubicación ni relación con una pandilla.',messages:included,includedMessages:included.length,omittedMessages:(data.messages??[]).length-included.length,reviewStatus:'PENDING_REVIEW'});
}
