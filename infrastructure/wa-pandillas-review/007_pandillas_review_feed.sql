-- Additive delivery receipts. Originals and their dates remain immutable.
CREATE TABLE wa_ingest.pandillas_review_feed (
 account_id uuid PRIMARY KEY REFERENCES wa_ingest.accounts(id),
 starts_at timestamptz NOT NULL DEFAULT clock_timestamp()-interval '24 hours',
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wa_ingest.pandillas_review_receipts (
 account_id uuid NOT NULL, message_id uuid NOT NULL,
 raw_sha256 bytea NOT NULL CHECK(octet_length(raw_sha256)=32),
 receipt_id text NOT NULL CHECK(receipt_id ~ '^[a-f0-9]{64}$'),
 acknowledged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(account_id,message_id),
 FOREIGN KEY(account_id,message_id) REFERENCES wa_ingest.raw_messages(account_id,id)
);
