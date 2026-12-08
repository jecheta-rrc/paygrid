CREATE TABLE IF NOT EXISTS outbox (
 id uuid PRIMARY KEY, payment_id uuid NOT NULL REFERENCES payments(id), event_type text NOT NULL, payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_pending ON outbox(created_at) WHERE published_at IS NULL;
CREATE TABLE IF NOT EXISTS processed_events (
 event_id uuid PRIMARY KEY, payment_id uuid NOT NULL REFERENCES payments(id), processed_at timestamptz NOT NULL DEFAULT now()
);
