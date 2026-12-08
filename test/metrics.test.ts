import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observe, registry } from '../src/metrics.ts';
test('request metrics expose counts and latency', async () => {
  observe('GET', '/health', 200, 0.02);
  const output = await registry.metrics();
  assert.match(
    output,
    /paygrid_http_requests_total\{method="GET",route="\/health",status="200"\} 1/,
  );
  assert.match(output, /paygrid_http_duration_seconds_count/);
});
