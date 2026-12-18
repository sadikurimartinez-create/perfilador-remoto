jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/googleWebRuntime',()=>({createGoogleWebRuntime:()=>({project:'synthetic-project',model:'synthetic-model',auth:{getAccessToken:async()=>'synthetic-token'}})}));
jest.mock('@/lib/diagnosticAiTransport',()=>({requestDiagnosticAi:jest.fn()}));
import {WA_CAPTURE_FIELDS,WA_MANUAL_FIELDS,waDailyDue,waLocalDay,waParseDate,waDateIsCited,type WaFinding,type WaReviewSource} from '../src/modules/pandillas/whatsappReview';
import {planWaFieldChanges} from '../src/modules/pandillas/whatsappReviewPlan';
import {validateWaExtraction,waDigest,WA_EXTRACTION_SYSTEM,extractWaFindings,waExtractionSchema} from '../src/services/pandillasWhatsappExtraction';
import {requestDiagnosticAi} from '../src/lib/diagnosticAiTransport';
import {signWaWorkerRequest,verifyWaWorkerRequest} from '../src/services/pandillasWhatsappWorkerAuth';
const source:WaReviewSource={id:'11111111-1111-4111-8111-111111111111',providerMessageId:'synthetic-source',groupId:'22222222-2222-4222-8222-222222222222',groupName:'Grupo sintético',groupRef:'12345@g.us',eventKind:'MESSAGE',sourceSentAt:'2026-12-16T10:00:01.000Z',receivedAt:'2026-12-16T10:00:05.123Z',ingestedAt:'2026-12-16T10:00:07.456Z',rawSha256:'a'.repeat(64),text:'La pandilla Ejemplo tiene alias Los Ejemplo. Persona Prueba tiene 31 años. Riña el 16/12/2026 en Calle Uno.',media:[]};
const output=()=>({findings:[{kind:'INTEGRANTE',subject:'Persona Prueba',gangNames:[],summary:'El reporte menciona una persona; vínculo por confirmar.',limitations:'No se corroboró la identidad ni pertenencia.',fields:[{path:'edad',value:'31',quote:'Persona Prueba tiene 31 años.',sourceMessageId:source.id,assetId:''}]}],imageTranscripts:[]});
function finding():WaFinding{return {...validateWaExtraction(output(),[source])[0],id:'b'.repeat(64),version:1,status:'PENDING',createdAt:'2026-12-16T11:00:00Z',updatedAt:'2026-12-16T11:00:00Z',runId:'synthetic',model:'offline',fingerprint:'c'.repeat(64)};}
test('daily boundary is 05:00 Mexico City throughout the year, independent of host timezone',()=>{
 for(const month of ['01','07','12']){
  expect(waDailyDue(new Date(`2026-${month}-16T10:59:59Z`))).toBe(false);
  expect(waDailyDue(new Date(`2026-${month}-16T11:00:00Z`))).toBe(true);
 }
 expect(waLocalDay(new Date('2026-12-16T05:59:59Z'))).toBe('2026-12-15');
});
test('canonical fingerprints survive Firestore object key ordering',()=>{expect(waDigest({b:{z:1,a:2},a:[1,2]})).toBe(waDigest({a:[1,2],b:{a:2,z:1}}));});

test('provider schema binds source IDs and retries a nonliteral response without relaxing validation',async()=>{
 const schema=waExtractionSchema([source]);expect(schema.properties.findings.items.properties.fields.items.properties.sourceMessageId.enum).toEqual([source.id]);expect(schema.properties.findings.items.properties.fields.items.properties.value.type).toBe('STRING');
 const bad=output();bad.findings[0].fields[0].quote='Fabricated citation';
 const reply=(value:unknown)=>({response:new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]})),model:'synthetic-model'});
 const model=jest.mocked(requestDiagnosticAi);model.mockReset();model.mockResolvedValueOnce(reply(bad)).mockResolvedValueOnce(reply(output()));
 const result=await extractWaFindings([source],[],async()=>{});expect(result.findings).toHaveLength(1);expect(model).toHaveBeenCalledTimes(2);expect((model.mock.calls[1][0].body as any).systemInstruction.parts[0].text).toContain('WA_EXTRACTION_INVALID_CITATION');
 model.mockReset();model.mockImplementation(async()=>reply(bad));await expect(extractWaFindings([source],[],async()=>{})).rejects.toThrow('WA_EXTRACTION_INVALID_CITATION');
 model.mockReset();model.mockRejectedValueOnce(Error('POLYGON_NARRATIVE_HTTP_400')).mockResolvedValueOnce(reply(output()));expect((await extractWaFindings([source],[],async()=>{})).findings).toHaveLength(1);expect((model.mock.calls[0][0].body as any).generationConfig.responseSchema).toBeDefined();expect((model.mock.calls[1][0].body as any).generationConfig.responseSchema).toBeUndefined();
});
test('extracts cited literals without rewriting own source/arrival seconds',()=>{
 const result=validateWaExtraction(output(),[source]);expect(result[0].fields[0].value).toBe('31');expect(result[0].sources[0]).toEqual(source);
});
test.each(['peligrosidadCalculada','riesgoCriminogeno','blancoPrioritario','fotografiaUrl','sharedProfileId'])('model cannot propose controlled field %s',path=>{
 const value=output();value.findings[0].fields[0].path=path;expect(()=>validateWaExtraction(value,[source])).toThrow('WA_EXTRACTION_INVALID');
 expect(WA_MANUAL_FIELDS.INTEGRANTE).toContain(path);expect(WA_CAPTURE_FIELDS.INTEGRANTE[path]).toBeUndefined();
});
test.each(['__proto__','constructor'])('model cannot inject inherited object property %s',path=>{const value=output();value.findings[0].fields[0].path=path;expect(()=>validateWaExtraction(value,[source])).toThrow('WA_EXTRACTION_INVALID');});
test('fabricated values, fabricated citations and unrelated gang names are rejected',()=>{
 for(const change of ['value','quote','gang']){const value=output();if(change==='value')value.findings[0].fields[0].value='52';if(change==='quote')value.findings[0].fields[0].quote='Persona Prueba tiene 52 años.';if(change==='gang')value.findings[0].gangNames=['Pandilla inventada'];expect(()=>validateWaExtraction(value,[source])).toThrow('WA_EXTRACTION_INVALID');}
});
test('image transcription stays explicitly unverified and bound to a real image',()=>{
 const imageSource={...source,text:'',media:[{assetId:'33333333-3333-4333-8333-333333333333',mimeType:'image/jpeg',state:'READY',receivedAt:'2026-12-16T10:00:08.987Z',sourceSentAt:'2026-12-16T10:00:06Z'}]};
 const value:any=output();value.findings[0].fields[0].assetId=imageSource.media[0].assetId;value.imageTranscripts=[{sourceMessageId:source.id,assetId:imageSource.media[0].assetId,text:'Persona Prueba tiene 31 años.'}];
 expect(validateWaExtraction(value,[imageSource])[0].sources[0].imageTranscripts?.[0].text).toContain('31 años');
 value.imageTranscripts[0].assetId='44444444-4444-4444-8444-444444444444';expect(()=>validateWaExtraction(value,[imageSource])).toThrow('WA_EXTRACTION_INVALID');
 expect(WA_EXTRACTION_SYSTEM).toContain('No identifiques caras');
});
test('append plan preserves every unrelated field and requires explicit scalar replacement',()=>{
 const f=finding(),before={nombre:'Persona Prueba',edad:30,fotografiaUrl:'original',domicilios:[{id:'old',domicilio:'Original',principal:true}],rol:'Líder',custom:{historical:true}};
 const choice={fieldIds:['field-0'],mediaAssetIds:[],target:{mode:'EXISTING' as const,gangId:'g',memberMode:'EXISTING' as const}};
 expect(()=>planWaFieldChanges(f,choice,before)).toThrow('WA_REVIEW_REPLACEMENT_CONFIRMATION');
 const result=planWaFieldChanges(f,{...choice,replacements:['field-0']},before);
 expect(result.after).toEqual({...before,edad:31});expect(before.edad).toBe(30);
});
test('dates require real explicit calendar values, not a substituted receipt date',()=>{
 expect(waParseDate('16/12/2026')).toBe('2026-12-16');expect(waParseDate('31/02/2026')).toBeNull();expect(waParseDate('2026-12-16T05:00:00Z')).toBeNull();
 expect(waParseDate('viernes, 18 de diciembre de 2026')).toBe('2026-12-18');expect(waParseDate('18 dic. 2026')).toBe('2026-12-18');expect(waParseDate('31 de febrero de 2026')).toBeNull();expect(waParseDate('18 de diciembre')).toBeNull();
 expect(waDateIsCited('2026-12-18','El hecho se reportó el 18 de diciembre de 2026.')).toBe(true);expect(waDateIsCited('2026-12-18','El hecho se reportó el 18 de diciembre.')).toBe(false);expect(waDateIsCited('2026-12-18','Se recibió un reporte sin fecha.')).toBe(false);
});

test('a rejected field does not discard grounded fields or the original, and cannot be incorporated',()=>{
 const raw:any=output();raw.findings[0].fields.push({path:'blancoPrioritario',value:'Sí',quote:'31 años',sourceMessageId:source.id,assetId:''});
 const result=validateWaExtraction(raw,[source])[0];expect(result.fields.map(field=>field.path)).toEqual(['edad']);expect(result.limitations).toContain('captura manual');expect(result.sources).toEqual([source]);
 const age:any=output();age.findings[0].fields[0]={...age.findings[0].fields[0],value:31,sourceMessageId:'message-0',assetId:null};expect(validateWaExtraction(age,[source])[0].fields[0]).toMatchObject({value:'31',sourceMessageId:source.id});
 age.findings[0].fields[0].path='INTEGRANTE.edad';expect(validateWaExtraction(age,[source])[0].fields[0].path).toBe('edad');
});

test('an explicitly cited Spanish date is normalized without substituting source timestamps',()=>{
 const original={...source,text:source.text+' Nació el 18 de diciembre de 2000.'},raw:any=output();raw.findings[0].fields=[{path:'fechaNacimiento',value:'2000-12-18',quote:'Nació el 18 de diciembre de 2000.',sourceMessageId:source.id,assetId:''}];
 const result=validateWaExtraction(raw,[original])[0];expect(result.fields[0].value).toBe('2000-12-18');expect(result.sources[0]).toEqual(original);
 raw.findings[0].fields[0].value='2001-12-18';expect(()=>validateWaExtraction(raw,[original])).toThrow('WA_EXTRACTION_INVALID_DATE');
});
test('reported addresses become real additional domiciles and cannot be silently overwritten by the primary-address normalizer',()=>{
 const f=finding();f.fields=[{id:'address',path:'domicilioConocido',value:'Calle Dos 22',quote:'Calle Dos 22',sourceMessageId:source.id}];
 const before={nombre:'Persona Prueba',domicilioConocido:'Calle Uno 11',georreferencia:{lat:21.88,lng:-102.29},domicilios:[{id:'old',domicilio:'Calle Uno 11',principal:true,georreferencia:{lat:21.88,lng:-102.29}}]};
 const choice={fieldIds:['address'],mediaAssetIds:[],target:{mode:'EXISTING' as const,gangId:'g',memberMode:'EXISTING' as const}};
 const appended=planWaFieldChanges(f,choice,before).after;expect(appended.domicilios).toHaveLength(2);expect(appended.domicilioConocido).toBe('Calle Uno 11');expect(appended.georreferencia).toEqual(before.georreferencia);
 const primary=planWaFieldChanges(f,{...choice,replacements:['address']},before).after;expect(primary.domicilios).toHaveLength(2);expect(primary.domicilioConocido).toBe('Calle Dos 22');expect(primary.domicilios[0].domicilio).toBe('Calle Uno 11');expect(primary.domicilios[0].georreferencia).toEqual(before.georreferencia);
});
test('machine signature is short lived and separated from WhatsApp export signatures',()=>{
 const now=Date.parse('2026-12-16T11:00:00Z'),nonce='55555555-5555-4555-8555-555555555555',secret='s'.repeat(43),account='synthetic-account',timestamp=String(now);
 const headers=new Headers({'x-pandillas-wa-timestamp':timestamp,'x-pandillas-wa-nonce':nonce,'x-pandillas-wa-signature':signWaWorkerRequest(secret,account,timestamp,nonce)});
 expect(verifyWaWorkerRequest(headers,{mode:'TICK'},now,{WA5_HMAC_SECRET:secret,WA5_ACCOUNT_ID:account})).toBe(nonce);
 expect(()=>verifyWaWorkerRequest(headers,{mode:'TICK'},now+120001,{WA5_HMAC_SECRET:secret,WA5_ACCOUNT_ID:account})).toThrow('WA_REVIEW_WORKER_UNAUTHENTICATED');
 expect(()=>verifyWaWorkerRequest(headers,{mode:'TICK',action:'APPLY'},now,{WA5_HMAC_SECRET:secret,WA5_ACCOUNT_ID:account})).toThrow('WA_REVIEW_WORKER_UNAUTHENTICATED');
 expect(()=>verifyWaWorkerRequest(headers,{mode:'RUN'},now,{WA5_HMAC_SECRET:secret,WA5_ACCOUNT_ID:account})).toThrow('WA_REVIEW_WORKER_UNAUTHENTICATED');
 const runHeaders=new Headers(headers);runHeaders.set('x-pandillas-wa-signature',signWaWorkerRequest(secret,account,timestamp,nonce,'RUN'));expect(verifyWaWorkerRequest(runHeaders,{mode:'RUN'},now,{WA5_HMAC_SECRET:secret,WA5_ACCOUNT_ID:account})).toBe(nonce);
 expect(()=>verifyWaWorkerRequest(headers,{mode:'TICK'},now,{WA5_HMAC_SECRET:'x'.repeat(43),WA5_ACCOUNT_ID:account})).toThrow();
});
