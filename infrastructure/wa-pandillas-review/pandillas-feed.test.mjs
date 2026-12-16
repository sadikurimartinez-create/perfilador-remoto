import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {wa4Fixture} from './helpers/wa4-fixture.mjs';
import {pandillasFeed} from '../src/wa4/pandillas-feed.mjs';
let f,collector;
test.before(async()=>{f=await wa4Fixture();});
test.after(async()=>{await f?.close();});
test.beforeEach(async()=>{
 await f.reset();collector=randomUUID();
 await f.pool.query("INSERT INTO wa_ingest.collectors(id,account_id,label) VALUES($1,$2,'Synthetic collector')",[collector,f.accountId]);
 await f.pool.query('INSERT INTO wa_ingest.pandillas_review_feed(account_id,starts_at) VALUES($1,clock_timestamp()-interval \'24 hours\')',[f.accountId]);
});
async function message(options={}){
 const id=await f.message(options),batch=randomUUID();
 await f.pool.query('INSERT INTO wa_ingest.ingest_batches(id,account_id,collector_id,batch_id,body_sha256,acknowledgement,committed_at) VALUES($1,$2,$3,$1,$4,$5,clock_timestamp())',[batch,f.accountId,collector,Buffer.alloc(32,1),{}]);
 await f.pool.query('INSERT INTO wa_ingest.batch_messages(account_id,batch_id,message_id,observed_raw_sha256) SELECT account_id,$2,id,raw_sha256 FROM wa_ingest.raw_messages WHERE id=$1',[id,batch]);return id;
}
const get=()=>pandillasFeed(f.webPool,f.accountId,{action:'pandillas-feed',actorId:'synthetic',through:new Date(Date.now()+1000).toISOString(),limit:6});
const receipt=row=>({messageId:row.id,rawSha256:row.rawSha256,receiptId:createHash('sha256').update(row.id).digest('hex')});
const ack=receipts=>pandillasFeed(f.webPool,f.accountId,{action:'pandillas-feed-ack',actorId:'synthetic',receipts});
test('more than 50 messages drain in pages without date-watermark loss or altering originals',async()=>{
 const ids=[];for(let i=0;i<61;i++)ids.push(await message({offset:i}));
 const seen=[];
 for(let i=0;i<12;i++){
  const {body}=await get();if(!body.records.length){assert.equal(body.pending,0);break;}
  assert(body.records.length<=6);assert(body.records.every(row=>new Date(row.receivedAt).getUTCDate()===3));
  seen.push(...body.records.map(row=>row.id));await ack(body.records.map(receipt));
 }
 assert.equal(new Set(seen).size,61);assert(ids.every(id=>seen.includes(id)));assert.equal((await get()).body.pending,0);
 assert.equal(Number((await f.pool.query('SELECT count(*) FROM wa_ingest.raw_messages')).rows[0].count),61);
});
test('late committed input older than receipt/source dates is included and each image keeps its seconds',async()=>{
 const text=await message({offset:1}),image=await message({offset:7});await f.media(image);
 const {body}=await get();assert.equal(body.pending,2);
 const row=body.records.find(r=>r.id===image);assert.equal(new Date(row.receivedAt).getUTCSeconds(),7);
 assert.equal(new Date(row.media[0].receivedAt).toISOString(),new Date(row.receivedAt).toISOString());assert.notEqual(new Date(row.receivedAt).toISOString(),new Date(body.records.find(r=>r.id===text).receivedAt).toISOString());
 assert(!Object.keys(row).some(k=>/cipher|sender|session/i.test(k)));
});
test('receipts are atomic, idempotent, hash-bound and reject divergent retries',async()=>{
 await message();await message();const rows=(await get()).body.records;
 await assert.rejects(ack([receipt(rows[0]),{...receipt(rows[1]),rawSha256:'f'.repeat(64)}]),e=>e.code==='PANDILLAS_FEED_RECEIPT_CONFLICT');
 assert.equal((await get()).body.pending,2);
 await ack([receipt(rows[0])]);await ack([receipt(rows[0])]);assert.equal((await get()).body.pending,1);
 await assert.rejects(ack([{...receipt(rows[0]),receiptId:'e'.repeat(64)}]),e=>e.code==='PANDILLAS_FEED_RECEIPT_CONFLICT');
});
test('edits remain independent immutable revisions after acknowledging the original',async()=>{
 const providerId=randomUUID();await message({providerId});const original=(await get()).body.records[0];await ack([receipt(original)]);
 const edit=await message({providerId,kind:'EDIT'}),result=(await get()).body.records;
 assert.equal(result.length,1);assert.equal(result[0].id,edit);assert.equal(result[0].eventKind,'EDIT');assert.equal(result[0].providerMessageId,providerId);
});
test('pending image bytes are retained without blocking ready messages or reporting empty successful coverage',async()=>{
 const image=await message({offset:2}),asset=await f.media(image);await message({offset:4});
 await f.pool.query("UPDATE wa_ingest.media_assets SET state='AWAITING_BYTES' WHERE id=$1",[asset]);
 const before=(await get()).body;assert.equal(before.pending,2);assert.equal(before.records.length,1);
 await ack(before.records.map(receipt));const waiting=(await get()).body;assert.equal(waiting.pending,1);assert.equal(waiting.records.length,0);
 await f.pool.query("UPDATE wa_ingest.media_assets SET state='READY' WHERE id=$1",[asset]);assert.equal((await get()).body.records[0].id,image);
});
test('dedicated web role gains only delivery metadata, not encrypted originals or sessions',async()=>{
 await assert.rejects(f.webPool.query('SELECT raw_cipher FROM wa_ingest.raw_messages'),e=>e.code==='42501');
 await assert.rejects(f.webPool.query('SELECT content_cipher FROM wa_ingest.media_assets'),e=>e.code==='42501');
 await assert.rejects(f.webPool.query('SELECT state_cipher FROM wa_ingest.session_states'),e=>e.code==='42501');
});
