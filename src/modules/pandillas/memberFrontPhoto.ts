import {memberGalleryKey} from './memberGallery';
import type {GangMember} from './pandillas.mapper';
export async function memberFrontPhotos(gangId:string,members:GangMember[]):Promise<Array<string|undefined>>{
 const response=await fetch('/api/pandillas/gang-gallery?'+new URLSearchParams({gangId,kind:'MEMBER_FRONT',allMembers:'1'}),{credentials:'same-origin',cache:'no-store'});
 if(!response.ok)throw Error('FRONT_PHOTO_UNAVAILABLE');const result=await response.json();if(!Array.isArray(result.images))throw Error('FRONT_PHOTO_UNAVAILABLE');
 const keys=await Promise.all(members.map(memberGalleryKey));return keys.map(key=>{if(keys.filter(value=>value===key).length!==1)return undefined;const rows=result.images.filter((row:any)=>row.memberKey===key&&typeof row.createdAt==='string'&&typeof row.id==='string'&&row.url===`/api/pandillas/gallery-image?${new URLSearchParams({gangId,id:row.id})}`).sort((a:any,b:any)=>(b.frontSelectionOrder||0)-(a.frontSelectionOrder||0)||b.createdAt.localeCompare(a.createdAt)||(b.captureOrder||0)-(a.captureOrder||0)||a.id.localeCompare(b.id));return rows[0]?.url;});
}
