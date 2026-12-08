# PayGrid engineering case study

## Problem
Payment requests may be repeated, concurrent, or interrupted. A sandbox should preserve transaction integrity without processing real funds.

## Design
The TypeScript API uses PostgreSQL unique idempotency keys and atomic writes for payment, ledger, audit and outbox records. A RabbitMQ publisher confirms delivery before marking an outbox event published. A consumer records event IDs before acknowledgement. This is at-least-once delivery, not exactly-once delivery. Bounded retries and dead-letter handling address transient failures. Redis counters are non-authoritative.

## Tradeoffs
Direct SQL makes transaction boundaries explicit. A separate browser-only public demo avoids exposing private infrastructure. Local JWT issuance and process-local rate limiting are not production identity or distributed security controls.

## Evidence
GitHub Actions run 47969208560 passed the automated suite and bounded concurrent API benchmark. The benchmark defaults to 60 requests with eight concurrent workers and paired idempotency keys. No latency or throughput numbers are claimed without inspecting measured output.

## Remaining verification
Broker and Redis integration, outage recovery, dependency readiness, browser interaction tests, and managed cloud backend deployment remain outstanding. No real settlement or payment provider integration is claimed.

## Demonstration
https://paygrid-demo.vercel.app
