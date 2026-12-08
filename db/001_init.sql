CREATE TABLE IF NOT EXISTS payments (
 id uuid PRIMARY KEY, idempotency_key text NOT NULL UNIQUE, amount integer NOT NULL CHECK(amount BETWEEN 1 AND 100000000), currency text NOT NULL CHECK(currency IN ('CAD','USD')), status text NOT NULL CHECK(status IN ('captured','declined')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ledger_entries (
 payment_id uuid NOT NULL REFERENCES payments(id), account text NOT NULL CHECK(account IN ('processor_receivable','merchant_payable')), amount integer NOT NULL CHECK(amount <> 0), currency text NOT NULL CHECK(currency IN ('CAD','USD')), PRIMARY KEY(payment_id,account)
);
CREATE TABLE IF NOT EXISTS audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, payment_id uuid NOT NULL REFERENCES payments(id), event_type text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
