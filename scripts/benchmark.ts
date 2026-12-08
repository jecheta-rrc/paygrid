import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
const base = 'http://127.0.0.1:3000';
const token = process.env.BENCH_TOKEN;
if (!token) throw Error('BENCH_TOKEN required');
const count = Number(process.env.BENCH_COUNT ?? 60),
  concurrency = Number(process.env.BENCH_CONCURRENCY ?? 8);
if (
  !Number.isInteger(count) ||
  count < 2 ||
  count > 100 ||
  !Number.isInteger(concurrency) ||
  concurrency < 1 ||
  concurrency > 20
)
  throw Error('Invalid benchmark limits');
const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
const durations: number[] = [],
  ids = new Map<string, Set<string>>();
let errors = 0,
  next = 0;
const prefix = randomUUID(),
  start = performance.now();
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < count) {
      const i = next++,
        key = prefix + '-' + Math.floor(i / 2),
        t = performance.now();
      try {
        const r = await fetch(base + '/payments', {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': key },
          body: JSON.stringify({ amount: 2500, currency: 'CAD' }),
          signal: AbortSignal.timeout(10000),
        });
        if (!r.ok) throw Error(String(r.status));
        const p = await r.json();
        if (typeof p.id !== 'string') throw Error('Missing payment ID');
        if (!ids.has(key)) ids.set(key, new Set());
        ids.get(key)!.add(p.id);
      } catch {
        errors++;
      } finally {
        durations.push(performance.now() - t);
      }
    }
  }),
);
const elapsed = (performance.now() - start) / 1000;
durations.sort((a, b) => a - b);
const percentile = (p: number) => durations[Math.ceil(p * durations.length) - 1];
const duplicateViolations = [...ids.values()].filter((s) => s.size !== 1).length;
console.log(
  JSON.stringify(
    {
      requests: count,
      concurrency,
      errors,
      duplicateViolations,
      uniqueKeys: ids.size,
      requestsPerSecond: count / elapsed,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
    },
    null,
    2,
  ),
);
if (errors || duplicateViolations || ids.size !== Math.ceil(count / 2)) process.exitCode = 1;
