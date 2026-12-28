import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {resolveAuthorizedInstitutionalReportSource} from '@/services/institutionalReportSourceService';
import {AutomaticProductError} from '@/services/perfiladorAutomaticProductService';
import {perfiladorAiFailure} from '@/utils/perfiladorAiFailure';
import {registerNativeWaProductSource} from '@/services/perfiladorNativeWaSource';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=180;
/** Separate the bounded automatic analysis from classification and rendering:
 * a single click must not accumulate every model call in one HTTP deadline. */
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const headers={'Cache-Control':'private,no-store'};
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'INVALID_ORIGIN'},{status:403,headers});
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'SESSION_REQUIRED'},{status:401,headers});
 try{
  const reader=request.body?.getReader(),chunks:Uint8Array[]=[];let bytes=0;if(reader)for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>4096){await reader.cancel();throw Error('AUTOMATIC_PRODUCT_REQUEST_INVALID');}chunks.push(part.value);}const body=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');if(!body||Array.isArray(body)||Object.keys(body).some(k=>k!=='wa5Source'))throw Error('AUTOMATIC_PRODUCT_REQUEST_INVALID');
  if(body.wa5Source)return NextResponse.json(await registerNativeWaProductSource((await params).id,token,body.wa5Source),{headers});
  const source=await resolveAuthorizedInstitutionalReportSource({projectId:(await params).id,sessionToken:token,prepareAutomaticProduct:true});
  if(source.project.documentGovernance?.module!=='Per')throw new AutomaticProductError('AUTOMATIC_PRODUCT_IDENTITY_REQUIRED',[{field:'report-readiness-institutional',code:'INSTITUTIONAL_IDENTITY_REQUIRED',message:'Completa la identidad institucional del informe de Perfilador antes de generarlo.'}]);
  if(!source.project.serverAutomaticProduct)throw Error('AUTOMATIC_PRODUCT_REQUIRED');
  return NextResponse.json({status:'GENERATED',binding:source.project.serverAutomaticProduct.binding},{headers});
 }catch(error){
  if(error instanceof AutomaticProductError)return NextResponse.json({error:error.code,message:error.fields.map(f=>f.message).join('\n'),fields:error.fields,targetId:error.fields[0]?.field},{status:409,headers});
  const ai=perfiladorAiFailure(error);if(ai)return NextResponse.json(ai,{status:503,headers});
  const code=error instanceof Error&&/^[A-Z0-9_:]+$/.test(error.message)?error.message:'AUTOMATIC_PRODUCT_UNAVAILABLE';
  return NextResponse.json({error:code,message:'No se completó el procesamiento automático. Tus datos se conservan y no se emitió un informe incompleto.'},{status:/DENIED|ACCESS/.test(code)?403:409,headers});
 }
}
