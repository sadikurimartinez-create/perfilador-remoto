"use client";
import Dexie,{type Table} from 'dexie';
import type {DraftProjectGeography} from '@/utils/canonicalProjectGeography';
import type {TerritorialEvidenceReference} from '@/utils/territorialEvidenceReference';
export type FieldDraftPhoto={id:string;file:File;captureSource:'CAMERA_IN_SITU'|'GALLERY_IMPORT';lat:number|null;lng:number|null;gpsSource:'EXIF_GPS'|'DEVICE_GPS'|'NO_GPS';gpsAccuracy:number|null;gpsTimestamp:number|null;geometryRole?:string;tipo?:string;territorialRef?:TerritorialEvidenceReference|null;saved?:boolean};
export type FieldProjectDraft={actorId:string;name:string;geometryType:'individual'|'lineal'|'poligono';geography:DraftProjectGeography;photos:FieldDraftPhoto[];projectId:string|null;updatedAt:number};
class FieldDraftDatabase extends Dexie{
 drafts!:Table<FieldProjectDraft,string>;
 constructor(){super('EigoFieldCaptureDrafts');this.version(1).stores({drafts:'actorId,updatedAt'});}
}
const db=new FieldDraftDatabase();
let writes:Promise<unknown>=Promise.resolve();
function serialized<T>(task:()=>Promise<T>){const next=writes.then(task,task);writes=next.catch(()=>undefined);return next;}
export function saveFieldProjectDraft(draft:FieldProjectDraft){return serialized(()=>db.drafts.put(draft));}
export async function readFieldProjectDraft(actorId:string){await writes;return db.drafts.get(actorId);}
export function deleteFieldProjectDraft(actorId:string){return serialized(()=>db.drafts.delete(actorId));}
export function parseFieldCoordinates(lat:string,lng:string){
 if(!lat.trim()||!lng.trim())return null;
 const point={lat:Number(lat),lng:Number(lng)};
 return Number.isFinite(point.lat)&&Number.isFinite(point.lng)&&Math.abs(point.lat)<=90&&Math.abs(point.lng)<=180?point:null;
}
