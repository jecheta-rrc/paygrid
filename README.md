# PayGrid — Payment Engineering Sandbox

A TypeScript distributed payment simulation. Synthetic transactions only; no real funds or card data.

[Interactive browser demo](https://paygrid-demo.vercel.app) · [Engineering case study](docs/engineering-case-study.md) · [CI evidence](https://github.com/jecheta-rrc/paygrid/actions)

The public demo runs entirely in the browser. The actual API, PostgreSQL, RabbitMQ, Redis and monitoring stack run locally using Docker Compose.

## Architecture

```mermaid
flowchart LR
 UI[Local dashboard] --> API[TypeScript API]
 API --> DB[(PostgreSQL: payments, ledger, outbox)]
 DB --> P[Publisher worker]
 P --> Q[RabbitMQ]
 Q --> C[Consumer worker]
 C --> DB
 C --> R[(Redis counters)]
 API --> M[Prometheus]
 M --> G[Grafana]
 Q --> D[Dead-letter queue]
```

## Engineering features

- Integer-cent CAD/USD payments, simulated risk rules, idempotency, double-entry ledger and reconciliation.
- Atomic PostgreSQL payment, ledger, audit and outbox writes; unique keys and duplicate-safe event receipt.
- At-least-once delivery, publisher confirms, bounded retries, dead-letter handling and supervised worker restarts.
- JWT authentication, read-only auditor role, process-local rate limiting, bounded HTTP requests and security headers.
- Prometheus metrics, provisioned Grafana dashboard, structured request logs, liveness and database readiness.

## Verified evidence

GitHub Actions tests #64, resilience #7 and security #1 passed. The resilience suite stops and restarts PostgreSQL and RabbitMQ and verifies event delivery while Redis is offline.

| Benchmark (CI #64) | Result |
|---|---:|
| Requests per second | 292.34 |
| Median latency | 15.17 ms |
| P95 latency | 71.49 ms |
| Duplicate violations | 0 |

This is a small synthetic CI benchmark (default 60 requests, concurrency 8), not production capacity or an SLA.

## Run locally

Requires Docker Compose and Node 22.18+.

```sh
npm install
export JWT_SECRET="$(openssl rand -hex 32)"
export GRAFANA_PASSWORD="$(openssl rand -hex 16)"
docker compose up -d --build
npm run token -- operator demo-user
```

Open http://127.0.0.1:3000 and paste the generated token into the local dashboard. Grafana is at http://127.0.0.1:3001 (admin and the configured password); Prometheus is at http://127.0.0.1:9090. Existing databases require both SQL migrations in db/. Local infrastructure credentials are development-only.

## Verification

Run npm test for unit tests; set TEST_DATABASE_URL, TEST_AMQP_URL and TEST_REDIS_URL to disposable test services for integration coverage. Run npm run benchmark with BENCH_TOKEN set to a sandbox operator token. The resilience script destroys its isolated Compose project volumes on exit; run it only in a disposable environment with the required ports free.

## Limitations and decisions

Direct SQL makes transaction boundaries explicit. PostgreSQL is authoritative; Redis counters are best effort and may need worker restart to resume after outages. The consumer records event receipt, not external settlement. The risk rule is synthetic. Admin and operator have identical permissions. No real payment processor, external identity provider, token revocation, distributed rate limiting, production TLS configuration, PCI certification or managed backend deployment. Grafana service and metrics endpoint checks pass; individual dashboard panels have not been visually verified. Keep the backend and metrics private.
