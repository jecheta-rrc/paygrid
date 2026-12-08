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
npm start
```
Set TEST_DATABASE_URL to a separate test database to enable integration tests. Never use a production database.

POST /payments accepts JSON amount (integer cents) and currency (CAD or USD), with an Idempotency-Key header. GET /payments, /ledger, /reconciliation and /health provide sandbox inspection. Server binds to localhost.

## Limitations
No authentication, real processor, external settlement reconciliation, message broker, distributed workers or production deployment yet. The risk rule is a simulated amount threshold. SQL migrations and node-postgres are used instead of Prisma at this stage to expose transaction semantics directly.
