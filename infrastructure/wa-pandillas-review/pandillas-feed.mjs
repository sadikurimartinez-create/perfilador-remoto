import {transaction} from '../wa1/database.mjs';
import {fail} from './common.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export async function pandillasFeed(pool,account,input){
  if(input.action==='pandillas-feed-ack'){
    if(Object.keys(input).some(k=>!['action','actorId','receipts'].includes(k))||!Array.isArray(input.receipts)||!input.receipts.length||input.receipts.length>20||input.receipts.some(r=>!r||Object.keys(r).sort().join()!=='messageId,rawSha256,receiptId'||!uuid(r.messageId)||!digest(r.rawSha256)||!digest(r.receiptId)))fail('PANDILLAS_FEED_INVALID',400);
    return transaction(pool,async c=>{
      for(const receipt of input.receipts){
        const {rowCount}=await c.query(`INSERT INTO wa_ingest.pandillas_review_receipts(account_id,message_id,raw_sha256,receipt_id)
          SELECT m.account_id,m.id,m.raw_sha256,$4 FROM wa_ingest.raw_messages m JOIN wa_ingest.monitored_groups g ON g.account_id=m.account_id AND g.id=m.group_id
          WHERE m.account_id=$1 AND m.id=$2 AND m.raw_sha256=decode($3,'hex') AND g.state<>'RETIRADO'
          ON CONFLICT(account_id,message_id) DO UPDATE SET receipt_id=wa_ingest.pandillas_review_receipts.receipt_id
          WHERE wa_ingest.pandillas_review_receipts.raw_sha256=excluded.raw_sha256 AND wa_ingest.pandillas_review_receipts.receipt_id=excluded.receipt_id`,[account,receipt.messageId,receipt.rawSha256,receipt.receiptId]);
        if(!rowCount)fail('PANDILLAS_FEED_RECEIPT_CONFLICT',409);
      }
      return {status:200,body:{ok:true,acknowledged:input.receipts.length}};
    });
  }
  if(Object.keys(input).some(k=>!['action','actorId','through','limit'].includes(k))||!Number.isFinite(Date.parse(input.through))||Date.parse(input.through)>Date.now()+60000||!Number.isInteger(input.limit)||input.limit<1||input.limit>20)fail('PANDILLAS_FEED_INVALID',400);
  await pool.query('INSERT INTO wa_ingest.pandillas_review_feed(account_id) VALUES($1) ON CONFLICT DO NOTHING',[account]);
  // Pending receipts, not a date cursor: late commits/backlogged messages cannot
  // fall behind a watermark. Source-sent/received dates are never rewritten.
  const base=`FROM wa_ingest.raw_messages m JOIN wa_ingest.monitored_groups g ON g.account_id=m.account_id AND g.id=m.group_id
    JOIN wa_ingest.pandillas_review_feed f ON f.account_id=m.account_id
    JOIN LATERAL (SELECT min(b.committed_at) AS ingested_at FROM wa_ingest.batch_messages bm JOIN wa_ingest.ingest_batches b ON b.account_id=bm.account_id AND b.id=bm.batch_id WHERE bm.account_id=m.account_id AND bm.message_id=m.id) arrival ON true
    LEFT JOIN wa_ingest.pandillas_review_receipts r ON r.account_id=m.account_id AND r.message_id=m.id
    WHERE m.account_id=$1 AND g.state<>'RETIRADO' AND r.message_id IS NULL AND arrival.ingested_at>=f.starts_at AND arrival.ingested_at<=$2`;
  const pending=Number((await pool.query('SELECT count(*) '+base,[account,input.through])).rows[0].count);
  const records=(await pool.query(`SELECT m.id,m.provider_message_id AS "providerMessageId",m.group_id AS "groupId",g.display_name AS "groupName",g.provider_group_id AS "groupRef",m.event_kind AS "eventKind",m.source_sent_at AS "sourceSentAt",m.observed_at AS "receivedAt",arrival.ingested_at AS "ingestedAt",encode(m.raw_sha256,'hex') AS "rawSha256",m.original_text AS text,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('assetId',a.id,'mimeType',a.mime_type,'state',a.state,'receivedAt',m.observed_at,'sourceSentAt',m.source_sent_at) ORDER BY a.id)
      FROM wa_ingest.message_media mm JOIN wa_ingest.media_assets a ON a.account_id=mm.account_id AND a.id=mm.asset_id WHERE mm.account_id=m.account_id AND mm.message_id=m.id),'[]'::jsonb) AS media
    ${base} AND NOT EXISTS(SELECT 1 FROM wa_ingest.message_media waiting JOIN wa_ingest.media_assets asset ON asset.account_id=waiting.account_id AND asset.id=waiting.asset_id WHERE waiting.account_id=m.account_id AND waiting.message_id=m.id AND asset.state='AWAITING_BYTES')
    ORDER BY arrival.ingested_at,m.id LIMIT $3`,[account,input.through,input.limit])).rows;
  const from=(await pool.query('SELECT starts_at FROM wa_ingest.pandillas_review_feed WHERE account_id=$1',[account])).rows[0].starts_at;
  return {status:200,body:{ok:true,records,pending,from,through:input.through,timeZone:'America/Mexico_City'}};
}
