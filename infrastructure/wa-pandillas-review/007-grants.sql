-- Additive service metadata grants; no encrypted payload/session permission.
GRANT SELECT,INSERT ON wa_ingest.pandillas_review_feed TO wa_ingestor_web;
GRANT SELECT,INSERT ON wa_ingest.pandillas_review_receipts TO wa_ingestor_web;
GRANT UPDATE(receipt_id) ON wa_ingest.pandillas_review_receipts TO wa_ingestor_web;
GRANT SELECT(raw_sha256) ON wa_ingest.raw_messages TO wa_ingestor_web;
GRANT SELECT(account_id,batch_id,message_id) ON wa_ingest.batch_messages TO wa_ingestor_web;
GRANT SELECT(account_id,id,committed_at) ON wa_ingest.ingest_batches TO wa_ingestor_web;
