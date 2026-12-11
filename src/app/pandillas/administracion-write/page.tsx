import {cookies,headers} from 'next/headers';
import {notFound,redirect} from 'next/navigation';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {PandillasWriteAssistance} from '@/modules/pandillas/components/PandillasWriteAssistance';
export const dynamic='force-dynamic';
export default async function WriteAssistancePage(){
 if(process.env.NODE_ENV!=='development'||process.env.WRITE_HTTP_APPROVED!=='true'||! /^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/.test((await headers()).get('host')??''))notFound();
 const actor=await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value).catch(()=>null);
 if(!actor)redirect('/login');
 return <PandillasWriteAssistance actor={{id:actor.institutionalUserId,username:actor.username}}/>;
}
