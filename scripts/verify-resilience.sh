#!/usr/bin/env bash
set -euo pipefail
export JWT_SECRET=local-test-only-secret-123456789012345
export GRAFANA_PASSWORD=local-test-only-password
export COMPOSE_PROJECT_NAME=paygrid-verification
trap 'rc=$?; if [ "$rc" -ne 0 ]; then docker compose logs --tail=80; fi; docker compose down -v; exit "$rc"' EXIT
docker compose up -d --build
wait_status(){ for i in $(seq 1 60); do if [ "$(curl -s -o /dev/null -w '%{http_code}' "$1" || true)" = "$2" ]; then echo "PASS $1 -> $2"; return; fi; sleep 2; done; echo "FAIL $1 expected $2"; return 1; }
wait_status http://127.0.0.1:3000/ready 200
wait_status http://127.0.0.1:3000/payments 401
TOKEN=$(node src/token.ts auditor verification)
test "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $TOKEN" http://127.0.0.1:3000/payments)" = 403
docker compose stop postgres
wait_status http://127.0.0.1:3000/ready 503
wait_status http://127.0.0.1:3000/health 200
docker compose start postgres
wait_status http://127.0.0.1:3000/ready 200
wait_status http://127.0.0.1:3001/api/health 200
curl -fsS http://127.0.0.1:3000/metrics | grep -q paygrid_http_requests_total
echo "Database outage recovery, authorization and monitoring checks passed"

docker compose stop rabbitmq redis
PAYMENT_ID=$(node --input-type=module -e "import pg from 'pg'; import {PostgresEngine} from './src/postgres.ts'; import {randomUUID} from 'node:crypto'; const pool=new pg.Pool({connectionString:'postgresql://paygrid:local-only@127.0.0.1:5432/paygrid'}); try {console.log((await new PostgresEngine(pool).create(randomUUID(),2500,'CAD')).id)} finally {await pool.end()}")
[[ "$PAYMENT_ID" =~ ^[a-zA-Z0-9_-]+$ ]]
query(){ docker compose exec -T postgres psql -U paygrid -d paygrid -Atc "$1"; }
test "$(query "SELECT count(*) FROM outbox WHERE payment_id='$PAYMENT_ID' AND published_at IS NULL")" = 1
docker compose start rabbitmq
for i in $(seq 1 90); do
  if [ "$(query "SELECT count(*) FROM processed_events WHERE payment_id='$PAYMENT_ID'")" = 1 ]; then break; fi
  sleep 2
done
test "$(query "SELECT count(*) FROM processed_events WHERE payment_id='$PAYMENT_ID'")" = 1
docker compose start redis
echo "Broker outage preserved payment; event delivered with Redis offline"
