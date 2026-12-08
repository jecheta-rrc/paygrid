import { Registry, Counter, Histogram, collectDefaultMetrics } from 'prom-client';
export const registry = new Registry();
collectDefaultMetrics({ register: registry });
export const requests = new Counter({
  name: 'paygrid_http_requests_total',
  help: 'Completed HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});
export const latency = new Histogram({
  name: 'paygrid_http_duration_seconds',
  help: 'HTTP request duration',
  labelNames: ['method', 'route'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [registry],
});
export function observe(method: string, route: string, status: number, seconds: number) {
  requests.inc({ method, route, status: String(status) });
  latency.observe({ method, route }, seconds);
}
