"use server";
import {SHARED_MEMBER_ERRORS} from '@/services/pandillasSharedMemberService';
import { cookies } from 'next/headers';
import { readInstitutionalCollection } from './institutionalCollectionActions';
import { mutateInstitutionalGang } from '@/services/institutionalGangBoundary';
import type { InstitutionalGangMutationOptions, NominalTerritoryRequest } from '@/services/institutionalGangBoundary';
export async function saveInstitutionalGang(data:Record<string,any>,options?:InstitutionalGangMutationOptions,territoryRequest?:NominalTerritoryRequest){
 try{return await mutateInstitutionalGang((await cookies()).get('ceipol_session')?.value,{operation:'SAVE',projectId:data.projectId,id:data.id,data,...(options===undefined?{}:{options}),...(territoryRequest===undefined?{}:{territoryRequest})});}
 catch(error){
  // Expected domain failures must cross the Server Action boundary as data:
  // Next.js replaces thrown production messages with an opaque render digest.
  const code=error instanceof Error?error.message:'';
  const known=[...SHARED_MEMBER_ERRORS,'GANG_WHATSAPP_EVIDENCE_FORBIDDEN','GANG_EXECUTIVE_COLONY_REQUIRED','GANG_EXECUTIVE_PIN_INVALID','GANG_EXECUTIVE_PIN_OUTSIDE_COLONY','MEMBER_MANUAL_ADDRESS_INVALID','MEMBER_DOMICILES_MODE_INVALID','MEMBER_PRIORITY_INVALID','GANG_INFORMATION_RESERVATION_INVALID','MEMBER_BIRTHDATE_INVALID','MEMBER_DOMICILES_INVALID','MEMBER_DOMICILES_COORDINATES_INVALID','MEMBER_DOMICILES_INEGI_INVALID','MEMBER_PRIORITY_REASON_REQUIRED','MEMBER_IDENTITY_VERSION_CONFLICT','MEMBER_IDENTITY_CHANGED','GANG_ACCESS_DENIED','GANG_DELETE_ADMIN_REQUIRED','GANG_PROJECT_UNAVAILABLE','GANG_CROSS_PROJECT','GANG_INPUT_INVALID',
   'PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_ROLE_UNSUPPORTED','PROJECT_ACCESS_REVOKED','PROJECT_ACCESS_UNAVAILABLE',
   'PANDILLAS_VERSION_CONFLICT','PANDILLAS_TARGET_NOT_FOUND','PANDILLAS_TARGET_ID_REQUIRED','PANDILLAS_EXPECTED_VERSION_REQUIRED',
   'INFLUENCE_SELECTION_INVALID','INFLUENCE_GEOMETRY_UNAVAILABLE','INFLUENCE_METADATA_FORBIDDEN','NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED'];
  const domain=/^(?:PANDILLAS|GANG|MEMBER|PROJECT|FIREBASE|INFLUENCE|NOMINAL|R4|PRIVATE_DOSSIER)_[A-Z0-9_]{1,100}$/.test(code)?code:null;
  const sdkCode=typeof (error as {code?:unknown})?.code==='number'?(error as {code:number}).code:null;
  const category=/Cannot use.*undefined|undefined.*Firestore/i.test(code)?'FIRESTORE_UNDEFINED_VALUE':/transactions require all reads/i.test(code)?'FIRESTORE_READ_AFTER_WRITE':/permission.denied|insufficient permissions/i.test(code)?'FIRESTORE_PERMISSION_DENIED':/invalid.*(data|document|value)/i.test(code)?'FIRESTORE_INVALID_VALUE':error instanceof TypeError?'TYPE_ERROR':'UNCLASSIFIED';
  const frames=error instanceof Error?(error.stack??'').split(/\r?\n/).slice(1,5).map(line=>line.match(/[\\/]([^\\/()\s]+\.[cm]?[jt]s):(\d+):(\d+)/)?.slice(1).join(':')).filter(Boolean):[];
  console.warn('[PANDILLAS_SAVE_RESULT]',known.includes(code)?code:'PANDILLAS_WRITE_UNCONFIRMED',{domain,sdkCode,category,frames});
  return {mutationStatus:known.includes(code)?'REJECTED' as const:'UNCONFIRMED' as const,code:known.includes(code)?code:'PANDILLAS_WRITE_UNCONFIRMED'};
 }
}
export async function deleteInstitutionalGang(id:string){const records=await readInstitutionalCollection('pandillas');const record=records.find(item=>item.id===id);if(!record)throw new Error('GANG_READ_ACCESS_REQUIRED');await mutateInstitutionalGang((await cookies()).get('ceipol_session')?.value,{operation:'DELETE',projectId:record.projectId,id});}
