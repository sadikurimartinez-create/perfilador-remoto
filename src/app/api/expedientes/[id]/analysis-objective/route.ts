import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {executeInstitutionalAnalysisObjective} from '@/services/institutionalAnalysisObjective';
type Context={params:Promise<{id:string}>};
export async function GET(_req:Request,context:Context){try{
 const {id}=await context.params,objective=await executeInstitutionalAnalysisObjective({session:(await cookies()).get('ceipol_session')?.value,projectId:id,operation:'READ'});
 return NextResponse.json({objective},{headers:{'Cache-Control':'no-store'}});
}catch(error){return NextResponse.json({error:'ANALYSIS_OBJECTIVE_READ_UNAVAILABLE'},{status:error instanceof Error&&error.message==='ANALYSIS_OBJECTIVE_ACCESS_DENIED'?403:503});}}
export async function PUT(req:Request,context:Context){
 if(req.headers.get('sec-fetch-site')==='cross-site'||(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin))return NextResponse.json({error:'ANALYSIS_OBJECTIVE_ORIGIN_DENIED'},{status:403});
 try{const {id}=await context.params,body=await req.json(),objective=await executeInstitutionalAnalysisObjective({session:(await cookies()).get('ceipol_session')?.value,projectId:id,operation:'SAVE',text:body.text,expectedVersion:body.expectedVersion});
  return NextResponse.json({objective},{headers:{'Cache-Control':'no-store'}});
 }catch(error){const message=error instanceof Error?error.message:'';return NextResponse.json({error:message==='ANALYSIS_OBJECTIVE_VERSION_CONFLICT'?message:'ANALYSIS_OBJECTIVE_SAVE_NOT_CONFIRMED'},{status:message==='ANALYSIS_OBJECTIVE_VERSION_CONFLICT'?409:message==='ANALYSIS_OBJECTIVE_INPUT_INVALID'?400:message==='ANALYSIS_OBJECTIVE_ACCESS_DENIED'?403:503});}
}
