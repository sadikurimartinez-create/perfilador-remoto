import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {validatePerfiladorDataEpoch} from '@/utils/perfiladorDataEpoch';
export const runtime='nodejs';export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
export async function GET(){try{
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'AUTHENTICATION_REQUIRED'},{status:401,headers});
 const actor=await resolveInstitutionalSessionIdentity(token),record=(await getInstitutionalAdminDb().doc('institutionalMaintenance/perfilador-data-reset').get()).data();
 const result=validatePerfiladorDataEpoch({schema:'PERFILADOR_DATA_RESET_V1',epoch:record?.epoch??'',active:record?.active===true,retiredProjectHashes:record?.retiredProjectHashes??[]});
 const fresh=await resolveInstitutionalSessionIdentity(token);if(fresh.institutionalUserId!==actor.institutionalUserId)throw Error('ACTOR_CHANGED');
 return NextResponse.json(result,{headers});
}catch{return NextResponse.json({error:'PERFILADOR_RESET_STATE_UNAVAILABLE'},{status:503,headers});}}
