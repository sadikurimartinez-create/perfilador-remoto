-- Cover the reverse batch/message lookup used by the durable review feed.
CREATE INDEX batch_messages_review_arrival ON wa_ingest.batch_messages(account_id,message_id,batch_id);
