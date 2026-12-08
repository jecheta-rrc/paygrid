# PayGrid

Payment engineering sandbox using synthetic transactions only. No real funds or card data.

## Implemented
- TypeScript HTTP API and in-memory engine.
- PostgreSQL adapter with unique idempotency keys, atomic payment/ledger/audit writes and ledger consistency checks.
- Unit tests and concurrent database integration test.
- GitHub Actions with PostgreSQL 16.

## Run locally
Requires Node 22.18+.
```sh
npm install
npm test
npm start
```
For persistent mode, create a PostgreSQL database, set DATABASE_URL to its connection string, and apply the schema:
```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_init.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/002_outbox.sql
npm start
```
Set TEST_DATABASE_URL to a separate test database to enable integration tests. Never use a production database.

POST /payments accepts JSON amount (integer cents) and currency (CAD or USD), with an Idempotency-Key header. GET /payments, /ledger, /reconciliation and /health provide sandbox inspection. Server binds to localhost.

## Limitations
No authentication, real processor, external settlement reconciliation, production deployment yet. The risk rule is a simulated amount threshold. SQL migrations and node-postgres are used instead of Prisma at this stage to expose transaction semantics directly.

## Event processing (initial implementation)
Run `docker compose up -d` for local PostgreSQL and RabbitMQ. Apply both SQL migrations to existing databases. Set DATABASE_URL and AMQP_URL (local default `amqp://guest:guest@localhost:5672`). Run `npm run publisher` and `npm run consumer` in separate terminals. Payment writes and outbox events commit together; the publisher marks events published after broker confirmation. The consumer records event IDs uniquely before acknowledging. Delivery is at least once; duplicates are expected. Failed consumer messages go to a dead-letter queue. Automatic retries, reconnect handling and broker integration tests are not implemented yet. The consumer currently records receipt only, not external settlement.

## Reliability
Consumers retry database writes up to four times with exponential backoff before dead-lettering. Broker startup retries are bounded; a closed broker connection exits the worker so an external supervisor can restart it. Optional REDIS_URL (local redis://localhost:6379) enables best-effort acknowledgement/dead-letter counters; PostgreSQL remains authoritative. Redis counters are not financial records. Retry unit tests cover transient recovery and exhaustion. Full broker/Redis integration and supervised restart testing remain pending.

## Operations dashboard
Open http://127.0.0.1:3000 after npm start. The responsive dashboard uses live API data, supports simulated payment creation, searchable history, currency-separated captured totals and ledger consistency views. API health is not full infrastructure health. Broker metrics and authentication are not exposed yet. Do not expose this unauthenticated sandbox publicly.

## API security
Set JWT_SECRET to a securely generated random secret of at least 32 bytes before starting the server. Generate a one-hour local token with `npm run token -- operator demo-user` (roles: admin, operator, auditor). Paste the token into the dashboard; it is not persisted. API requests require a Bearer token except the dashboard shell and health endpoint. Auditors cannot write. The server applies a process-local IP rate limit, request size and content-type checks, and browser security headers. This is local token issuance, not a user login or identity provider. Admin and operator currently have identical API permissions. TLS, token revocation, distributed rate limiting, strict CSP without inline scripts, and security integration testing remain pending. Do not expose publicly yet.

## Observability
Set JWT_SECRET and GRAFANA_PASSWORD before running `docker compose up -d --build`. Apply both migrations to existing databases. Local Grafana: http://localhost:3001; Prometheus: http://localhost:9090. Prometheus datasource is provisioned. Example queries: `sum(rate(paygrid_http_requests_total[5m]))`, `sum(rate(paygrid_http_requests_total{status=~"5.."}[5m]))`, `histogram_quantile(0.95,sum by(le)(rate(paygrid_http_duration_seconds_bucket[5m])))`. Metrics are opt-in and unauthenticated; keep them on private interfaces. Logs contain request IDs, normalized routes, status and latency, not tokens or payment bodies. Health currently reports API liveness only. Broker queue metrics, dependency readiness, tracing and monitoring stack verification remain pending.

## Performance benchmark
With a fresh local API process and a sandbox operator token in BENCH_TOKEN, run `npm run benchmark`. Defaults: 60 requests, concurrency 8, paired duplicate keys. BENCH_COUNT (2–100) and BENCH_CONCURRENCY (1–20) are bounded to respect the local rate limiter. Reports throughput, p50/p95/p99 latency, errors and duplicate-ID violations. CI runs the benchmark against PostgreSQL after unit/integration tests initialize the schema. Results are environment-specific, not production capacity. Broker outage and restart benchmarks remain pending.
