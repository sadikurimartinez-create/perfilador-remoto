jest.mock('server-only',()=>({}),{virtual:true});
import {createHmac,createHash} from 'node:crypto';
import {whatsappOperations} from '../src/services/whatsappOperationsClient';
import {wa5Canonical} from '../src/services/wa5Client';
const original=process.env;beforeEach(()=>{process.env={...original,WA5_BRIDGE_URL:'https://collector.example/v1/wa5/curate-tasking',WA5_HMAC_SECRET:'a'.repeat(43),WA5_ACCOUNT_ID:'d9370657-cdef-4eb7-a50c-c2b92a5fe233',WA5_REQUESTED_BY:'test'};});afterEach(()=>{process.env=original;jest.restoreAllMocks();});
test('operational request signs its own route and preserves exact text/image timestamps',async()=>{
 const receivedAt='2026-12-05T18:02:17.123Z',payload={groups:[{id:'g'}],messages:[{receivedAt,sourceSentAt:'2026-12-05T18:02:09.000Z',media:[{receivedAt,sourceSentAt:'2026-12-05T18:02:11.000Z'}]}]};
 const fetcher=jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify(payload),{status:200}));
 expect(await whatsappOperations({action:'list',actorId:'1'})).toEqual(payload);
 const [url,options]=fetcher.mock.calls[0];expect(String(url)).toBe('https://collector.example/v1/wa-operations/query');
 const h=options!.headers as Record<string,string>,body=options!.body as string;
 const expected=createHmac('sha256','a'.repeat(43)).update(wa5Canonical(['WA5_HTTP_V1','POST','/v1/wa-operations/query',process.env.WA5_ACCOUNT_ID,'test',h['x-wa5-timestamp'],h['x-wa5-nonce'],createHash('sha256').update(body).digest('hex')])).digest('hex');
 expect(h['x-wa5-signature']).toBe(expected);expect(options!.cache).toBe('no-store');expect(h.cookie).toBeUndefined();expect(h.origin).toBeUndefined();
});
test('missing bridge configuration fails before network access',async()=>{delete process.env.WA5_HMAC_SECRET;const f=jest.spyOn(global,'fetch');await expect(whatsappOperations({action:'list'})).rejects.toThrow('WA_OPERATIONS_NOT_CONFIGURED');expect(f).not.toHaveBeenCalled();});
test('HTTP collector errors never become empty successful results',async()=>{jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{status:401}));await expect(whatsappOperations({action:'list'})).rejects.toThrow('WA_OPERATIONS_UNAVAILABLE');});
test('transport outages remain retryable without exposing connection details',async()=>{jest.spyOn(global,'fetch').mockRejectedValue(new Error('private-network-detail'));await expect(whatsappOperations({action:'list'})).rejects.toThrow('WA_OPERATIONS_UNAVAILABLE');});

test.each(['WHATSAPP_PAIRING_REQUIRED','WHATSAPP_CAPTURE_NOT_CONNECTED'])('capture error %s reaches the UI boundary without secrets',async code=>{
 jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify({code,message:'private-provider-details'}),{status:503}));
 await expect(whatsappOperations({action:'sweep'})).rejects.toThrow(code);
});
test('arbitrary provider details and malformed failures stay generic',async()=>{
 for(const body of [JSON.stringify({code:'PRIVATE_UNEXPECTED',message:'secret'}),'not-json']){
  jest.spyOn(global,'fetch').mockResolvedValue(new Response(body,{status:503}));
  await expect(whatsappOperations({action:'sweep'})).rejects.toThrow('WA_OPERATIONS_UNAVAILABLE');
 }
});
test('insecure public collector URL is rejected',async()=>{process.env.WA5_BRIDGE_URL='http://collector.example/v1/wa5/curate-tasking';await expect(whatsappOperations({action:'list'})).rejects.toThrow('WA_OPERATIONS_CONFIGURATION_INVALID');});
