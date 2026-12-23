import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {authorizeStoredReportDownload} from '@/services/institutionalReportDownloadService';
export const runtime='nodejs';export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'REPORT_DOWNLOAD_DENIED'},{status:403,headers});
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'REPORT_DOWNLOAD_UNAUTHENTICATED'},{status:401,headers});
 try{const text=await request.text();if(new TextEncoder().encode(text).length>4096)throw Error();const body=JSON.parse(text);if(!['format|packageId|projectId','format|packageId|product|projectId'].includes(Object.keys(body).sort().join('|')))throw Error();return NextResponse.json(await authorizeStoredReportDownload(token,body),{headers});}
 catch{return NextResponse.json({error:'REPORT_DOWNLOAD_UNAVAILABLE'},{status:409,headers});}
}

function nativeDownloadError(status:number,message:string){
 return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><title>Descarga del informe</title><body><h1>No se pudo iniciar la descarga</h1><p>'+message+'</p><p>El informe continúa guardado en el historial.</p><a href="'+(status===401?'/login':'/')+'">'+(status===401?'Iniciar sesión':'Volver a la plataforma')+'</a></body></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'}});
}
/** Native navigation carries only the stored identifiers. Binary files bypass Server Actions and function response-size limits. */
export async function GET(request:Request){
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin)return nativeDownloadError(403,'No se permite descargar desde otro sitio.');
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return nativeDownloadError(401,'Tu sesión terminó. Inicia sesión para descargar el informe.');
 try{
  const keys=[...url.searchParams.keys()].sort();if(!['format|packageId|projectId','format|packageId|product|projectId'].includes(keys.join('|'))||url.search.length>4096)throw Error('REPORT_DOWNLOAD_INVALID');
  const input={projectId:url.searchParams.get('projectId')!,packageId:url.searchParams.get('packageId')!,format:url.searchParams.get('format')! as 'PDF'|'WORD'|'ZIP',...(url.searchParams.has('product')?{product:url.searchParams.get('product')! as 'EXECUTIVE'|'TECHNICAL'}:{})};
  const ticket=await authorizeStoredReportDownload(token,input),target=new URL(ticket.url);if(target.protocol!=='https:'||target.hostname!=='storage.googleapis.com')throw Error('REPORT_DOWNLOAD_INVALID');
  const response=NextResponse.redirect(target,303);for(const[key,value]of Object.entries(headers))response.headers.set(key,value);response.headers.set('Referrer-Policy','no-referrer');return response;
 }catch(error){const code=error instanceof Error&&/^REPORT_[A-Z_]+$/.test(error.message)?error.message:'REPORT_DOWNLOAD_UNAVAILABLE';console.error('[REPORT DOWNLOAD] code='+code);return nativeDownloadError(409,'No fue posible obtener el archivo. Regresa al historial e intenta nuevamente.');}
}
