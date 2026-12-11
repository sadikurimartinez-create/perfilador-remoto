import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {executePerfiladorWorkflowReadiness} from '@/services/perfiladorWorkflowReadiness';
export const dynamic='force-dynamic';
type Context={params:Promise<{id:string}>};
const failure=(error:unknown)=>{const code=error instanceof Error?error.message:'';return NextResponse.json({error:['WORKFLOW_SOURCE_CHANGED','WORKFLOW_MINIMUM_PENDING','WORKFLOW_INPUT_INVALID','WORKFLOW_ACCESS_DENIED','WORKFLOW_READ_ONLY'].includes(code)?code:'WORKFLOW_NOT_CONFIRMED'},{status:code==='WORKFLOW_SOURCE_CHANGED'?409:code==='WORKFLOW_INPUT_INVALID'||code==='WORKFLOW_MINIMUM_PENDING'?400:code==='WORKFLOW_ACCESS_DENIED'||code==='WORKFLOW_READ_ONLY'?403:503,headers:{'Cache-Control':'no-store'}});};
export async function GET(_req:Request,context:Context){try{return NextResponse.json(await executePerfiladorWorkflowReadiness({projectId:(await context.params).id,session:(await cookies()).get('ceipol_session')?.value,operation:'READ'}),{headers:{'Cache-Control':'no-store'}});}catch(error){return failure(error);}}
export async function POST(req:Request,context:Context){
 if(req.headers.get('sec-fetch-site')==='cross-site'||req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'WORKFLOW_ORIGIN_DENIED'},{status:403});
 try{const raw=await req.text();if(raw.length>1024)throw Error('WORKFLOW_INPUT_INVALID');const body=JSON.parse(raw);if(!body||Object.keys(body).some(k=>!['step','basis'].includes(k)))throw Error('WORKFLOW_INPUT_INVALID');return NextResponse.json(await executePerfiladorWorkflowReadiness({projectId:(await context.params).id,session:(await cookies()).get('ceipol_session')?.value,operation:'CONFIRM',step:body.step,basis:body.basis}),{headers:{'Cache-Control':'no-store'}});}catch(error){return failure(error);}
}
