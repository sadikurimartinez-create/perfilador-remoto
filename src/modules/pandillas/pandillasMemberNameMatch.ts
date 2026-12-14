import type {GangEntity,GangMember} from './pandillas.mapper';
import {legacyMemberFingerprint} from './photo-evidence/identity';
export type ExistingMemberLink={sourceGangId:string;expectedSourceVersion:number|null;memberFingerprint:string};
export type MemberNameMatch={key:string;nombre:string;alias:string;source:ExistingMemberLink;memberships:Array<{gangId:string;gangName:string;rol:string}>;alreadyInCurrentGang:boolean};
export const normalizedMemberName=(value:string)=>(typeof value==='string'?value:'').slice(0,240).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
function similarity(a:string,b:string):number {
 if(a===b)return 1;if(!a||!b)return 0;
 let previous=Array.from({length:b.length+1},(_,index)=>index);
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next.push(Math.min(next[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1)));previous=next;}
 return 1-previous[b.length]/Math.max(a.length,b.length);
}
/** Approximate retrieval only. A score never establishes a person's identity. */
export function memberNameSimilarity(query:string,name:string):number {
 const q=normalizedMemberName(query),n=normalizedMemberName(name);if(q.length<3||!n)return 0;
 if(q===n)return 1;
 const wanted=q.split(' '),available=n.split(' '),unused=new Set(available.map((_,index)=>index));let total=0;
 for(const token of wanted){let best=0,index=-1;for(const candidate of unused){const value=token===available[candidate] ? 1 : token.length>=2&&available[candidate].startsWith(token) ? 0.88 : similarity(token,available[candidate]);if(value>best){best=value;index=candidate;}}if(index>=0)unused.delete(index);total+=best;}
 const tokenScore=total/wanted.length;
 return Math.max(similarity(q,n),tokenScore*(wanted.length>1 ? 0.98 : 0.94));
}
export async function findMemberNameMatches(gangs:GangEntity[],query:string,currentGangId:string):Promise<MemberNameMatch[]> {
 const rows=new Map<string,{score:number;match:MemberNameMatch}>();
 for(const gang of gangs){
  if(!gang.id||gang.id.startsWith('static-gang-'))continue;
  for(const member of gang.integrantes??[]){
   const score=Math.max(memberNameSimilarity(query,member.nombre??''),memberNameSimilarity(query,member.alias??''));
   if(score<.72)continue;
   const fingerprint=await legacyMemberFingerprint(member),key=member.sharedProfileId??gang.id+':'+fingerprint;
   const existing=rows.get(key),membership={gangId:gang.id,gangName:gang.nombre,rol:member.rol||member.estatusPandilla||'Sin registrar'};
   if(existing){existing.match.memberships.push(membership);existing.match.alreadyInCurrentGang ||= gang.id===currentGangId;continue;}
   rows.set(key,{score,match:{key,nombre:member.nombre,alias:member.alias,source:{sourceGangId:gang.id,expectedSourceVersion:gang.updatedAt??null,memberFingerprint:fingerprint},memberships:[membership],alreadyInCurrentGang:gang.id===currentGangId}});
  }
 }
 return [...rows.values()].sort((a,b)=>b.score-a.score||a.match.nombre.localeCompare(b.match.nombre,'es')).slice(0,15).map(row=>row.match);
}
export function selectedExistingMemberDraft(member:GangMember,source:ExistingMemberLink):Partial<GangMember>{
 const {memberRecordId,galleryIdentityKey,sharedProfileId,sharedProfileVersion,gangMemberships,requestedGangMemberships,requestedExistingMember,previousMemberFingerprint,newMemberRecord,rol,estatusPandilla,...content}=member;
 return {...content,rol:'',estatusPandilla:'Otro',requestedExistingMember:source};
}
