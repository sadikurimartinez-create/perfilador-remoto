import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {resolveInstitutionalSessionIdentity} from '@/services/institutionalSessionIdentityService';
import {ProjectAccessError} from '@/types/institutionalProjectAccess';
import {listDossierAddressSettlements} from '@/services/pandillasDossierAddressCatalog';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(request:Request){
  try{
    await resolveInstitutionalSessionIdentity((await cookies()).get('ceipol_session')?.value);
    const query=new URL(request.url).searchParams;
    if([...query.keys()].some(key=>!['municipalityCode','limit','afterCvegeo'].includes(key)||query.getAll(key).length!==1))return reply({error:'INVALID_QUERY'},400);
    const municipalityCode=query.get('municipalityCode')??'',limit=query.get('limit')??'',afterCvegeo=query.get('afterCvegeo');
    if(!/^(00[1-9]|01[01])$/.test(municipalityCode)||!/^(?:[1-9][0-9]{0,2}|1000)$/.test(limit)
      ||afterCvegeo!==null&&(!/^01\d{11}$/.test(afterCvegeo)||afterCvegeo.slice(2,5)!==municipalityCode))return reply({error:'INVALID_QUERY'},400);
    return reply(listDossierAddressSettlements({municipalityCode,limit:Number(limit),...(afterCvegeo===null?{}:{afterCvegeo})}));
  }catch(error){
    const code=error instanceof ProjectAccessError?error.code:null;
    const status=code==='PROJECT_ACCESS_UNAUTHENTICATED'||code==='PROJECT_ACCESS_IDENTITY_NOT_FOUND'?401:code==='PROJECT_ACCESS_ROLE_UNSUPPORTED'?403:503;
    return reply({error:status===401?'UNAUTHENTICATED':status===403?'FORBIDDEN':'ADDRESS_CATALOG_UNAVAILABLE'},status);
  }
}
