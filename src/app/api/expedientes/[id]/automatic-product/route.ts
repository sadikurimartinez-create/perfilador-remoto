import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {resolveAuthorizedInstitutionalReportSource} from '@/services/institutionalReportSourceService';
import {AutomaticProductError} from '@/services/perfiladorAutomaticProductService';
import {perfiladorAiFailure} from '@/utils/perfiladorAiFailure';
import {registerNativeWaProductSource} from '@/services/perfiladorNativeWaSource';
import {randomUUID} from 'node:crypto';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
/** Separate the bounded automatic analysis from classification and rendering:
 * a single click must not accumulate every model call in one HTTP deadline. */
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const correlationId=randomUUID();let stage='REQUEST_VALIDATION';
 const headers={'Cache-Control':'private,no-store','X-Report-Correlation-Id':correlationId};
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'INVALID_ORIGIN'},{status:403,headers});
 const token=(await cookies()).get('ceipol_session')?.value;if(!token)return NextResponse.json({error:'SESSION_REQUIRED'},{status:401,headers});
 try{
  const reader=request.body?.getReader(),chunks:Uint8Array[]=[];let bytes=0;if(reader)for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>4096){await reader.cancel();throw Error('AUTOMATIC_PRODUCT_REQUEST_INVALID');}chunks.push(part.value);}const body=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');if(!body||Array.isArray(body)||Object.keys(body).some(k=>k!=='wa5Source'))throw Error('AUTOMATIC_PRODUCT_REQUEST_INVALID');
  if(body.wa5Source)return NextResponse.json(await registerNativeWaProductSource((await params).id,token,body.wa5Source),{headers});
  const source=await resolveAuthorizedInstitutionalReportSource({projectId:(await params).id,sessionToken:token,prepareAutomaticProduct:true},{diagnosticStage:value=>{stage=value;}});
  if(source.project.documentGovernance?.module!=='Per')throw new AutomaticProductError('AUTOMATIC_PRODUCT_IDENTITY_REQUIRED',[{field:'report-readiness-institutional',code:'INSTITUTIONAL_IDENTITY_REQUIRED',message:'Completa la identidad institucional del informe de Perfilador antes de generarlo.'}]);
  if(!source.project.serverAutomaticProduct)throw Error('AUTOMATIC_PRODUCT_REQUIRED');
  return NextResponse.json({status:'GENERATED',binding:source.project.serverAutomaticProduct.binding},{headers});
 }catch(error){
  if(error instanceof AutomaticProductError)return NextResponse.json({error:error.code,message:error.fields.map(f=>f.message).join('\n'),fields:error.fields,targetId:error.fields[0]?.field},{status:409,headers});
  const code=(error as any)?.name==='TimeoutError'?'AUTOMATIC_PRODUCT_TIMEOUT':error instanceof Error&&/^[A-Z0-9_:]+$/.test(error.message)?error.message:'AUTOMATIC_PRODUCT_UNAVAILABLE';
  // Log only bounded categories: never provider text, source content or credentials.
  console.error(JSON.stringify({event:'AUTOMATIC_PRODUCT_FAILED',correlationId,stage,code,
   validationCodes:[...new Set([...(Array.isArray((error as any)?.attempts)?(error as any).attempts:[]).map((a:any)=>a?.validationCode),...(Array.isArray((error as any)?.generationAudit?.rejections)?(error as any).generationAudit.rejections:[]).map((r:any)=>r?.code)].filter((code:unknown)=>typeof code==='string'&&/^[A-Z0-9_]{1,100}$/.test(code)))].slice(0,8),
   preparationStage:typeof (error as any)?.automaticProductStage==='string'&&( /^[A-Z_]{1,60}$/.test((error as any).automaticProductStage))?(error as any).automaticProductStage:undefined,
   dependencyCode:typeof (error as any)?.code==='number'?(error as any).code:undefined,
   inputBytes:Number.isSafeInteger((error as any)?.inputBytes)?(error as any).inputBytes:undefined,
   maximumInputBytes:Number.isSafeInteger((error as any)?.maximumInputBytes)?(error as any).maximumInputBytes:undefined}));
  const ai=perfiladorAiFailure(error);if(ai)return NextResponse.json({...ai,correlationId},{status:503,headers});
  return NextResponse.json({error:code,correlationId,message:(code==='AUTOMATIC_PRODUCT_TIMEOUT'?'La comprobación automática del análisis agotó su tiempo de espera. ':code==='FLOW_INPUTS_CHANGED'?'Los insumos del expediente cambiaron durante la preparación. Vuelve a solicitar el informe con la captura actual. ':'No se completó la preparación del informe. ')+'Referencia técnica: '+code+' · '+correlationId+'. Tus datos se conservan y no se emitió un informe incompleto.'},{status:code==='AUTOMATIC_PRODUCT_TIMEOUT'?503:/DENIED|ACCESS/.test(code)?403:409,headers});
 }
}
