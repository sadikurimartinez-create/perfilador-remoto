import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {proposeMemberSheet,exportMemberSheet} from '@/services/pandillasMemberSheetService';
import {documentVersionId} from '@/utils/documentGovernance';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=180;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff'};
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'MEMBER_SHEET_DENIED'},{status:403,headers});
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'MEMBER_SHEET_UNAUTHENTICATED'},{status:401,headers});
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw Error('MEMBER_SHEET_INVALID');const reader=request.body?.getReader();if(!reader)throw Error('MEMBER_SHEET_INVALID');const chunks:Uint8Array[]=[];let size=0;try{for(;;){const item=await reader.read();if(item.done)break;size+=item.value.length;if(size>4096){await reader.cancel();throw Error('MEMBER_SHEET_INVALID');}chunks.push(item.value);}}finally{reader.releaseLock();}const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!body||typeof body!=='object'||Array.isArray(body))throw Error('MEMBER_SHEET_INVALID');
 if(body.action==='PROPOSE'&&['action,gangId,memberKey','action,gangId,memberKey,restart'].includes(Object.keys(body).sort().join())&&(body.restart===undefined||typeof body.restart==='boolean'))return NextResponse.json(await proposeMemberSheet(token,body.gangId,body.memberKey,body.restart===true),{headers});
 if(body.action!=='EXPORT'||Object.keys(body).sort().join()!=='action,classification,fingerprint,format,gangId,memberKey,proposalId,reason,requestId')throw Error('MEMBER_SHEET_INVALID');
 const result=await exportMemberSheet(token,body),extension=body.format==='PDF'?'pdf':'docx';return new Response(Buffer.from(result.bytes),{headers:{...headers,'Content-Type':extension==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':`attachment; filename="${documentVersionId(result.governance)}-Ficha-integrante.${extension}"`}});
 }catch(error){const code=error instanceof Error&&/^(?:MEMBER_SHEET_|CLASSIFICATION_REASON_REQUIRED|DOCUMENT_INITIALS_|DOCUMENT_AUTHOR_|DOCUMENT_CLASSIFICATION_REQUIRED)/.test(error.message)?error.message:'MEMBER_SHEET_UNAVAILABLE';return NextResponse.json({error:code},{status:code.includes('DENIED')?403:409,headers});}}
