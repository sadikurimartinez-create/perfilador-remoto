import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {createInegiDossierAddressService} from '@/services/pandillasInegiAddressService';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const service=createInegiDossierAddressService();
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'}});
export async function GET(request:Request){
 const query=new URL(request.url).searchParams;
 if([...query.keys()].some(key=>!['projectId','gangId','municipalityCode','cvegeo'].includes(key)||query.getAll(key).length!==1))return response({status:'ERROR',code:'INVALID_ADDRESS',candidates:[]},400);
 const projectId=query.get('projectId')||'',gangId=query.get('gangId')||undefined,municipalityCode=query.get('municipalityCode')||'',cvegeo=query.get('cvegeo')||'';
 if(!projectId||projectId.length>1500||gangId&&gangId.length>1500||!/^(00[1-9]|01[01])$/.test(municipalityCode)||!/^01\d{11}$/.test(cvegeo)||cvegeo.slice(2,5)!==municipalityCode)return response({status:'ERROR',code:'INVALID_ADDRESS',candidates:[]},400);
 const result=await service.suggest((await cookies()).get('ceipol_session')?.value,'',{projectId,...(gangId?{gangId}:{}),municipalityCode,cvegeo});
 return response(result,result.status==='RESOLVED'?200:result.code==='SESSION_INVALID'?401:result.code==='ACCESS_DENIED'?403:result.code==='RATE_LIMITED'?429:result.code==='TERRITORY_INVALID'?400:503);
}
