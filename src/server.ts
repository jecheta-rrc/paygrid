import { observe, registry } from './metrics.ts';
import { randomUUID } from 'node:crypto';
import { authorize, limiter } from './auth.ts';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { PaymentEngine } from './engine.ts';
import pg from 'pg';
import { PostgresEngine } from './postgres.ts';
const secret = process.env.JWT_SECRET;
if (!secret || Buffer.byteLength(secret) < 32) throw Error('JWT_SECRET must be at least 32 bytes');
const allow = limiter();
const pool = process.env.DATABASE_URL
  ? new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 2000,
      query_timeout: 2000,
    })
  : null;
pool?.on('error', (error) => console.error('Idle database connection failed', error.message));
const engine = pool ? new PostgresEngine(pool) : new PaymentEngine();
createServer(
  { requestTimeout: 15000, headersTimeout: 10000, keepAliveTimeout: 5000, maxHeaderSize: 8192 },
  async (req, res) => {
    const started = performance.now(),
      requestId = randomUUID();
    const route = (req.url ?? '/').split('?')[0];
    const label = [
      '/',
      '/health',
      '/ready',
      '/payments',
      '/ledger',
      '/reconciliation',
      '/metrics',
    ].includes(route)
      ? route
      : 'other';
    const method = ['GET', 'POST'].includes(req.method ?? '') ? req.method! : 'OTHER';
    res.setHeader('X-Request-Id', requestId);
    res.on('finish', () => {
      const seconds = (performance.now() - started) / 1000;
      observe(method, label, res.statusCode, seconds);
      console.log(
        JSON.stringify({
          requestId,
          method,
          route: label,
          status: res.statusCode,
          durationMs: seconds * 1000,
        }),
      );
    });
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    if (req.method === 'GET' && route === '/metrics' && process.env.ENABLE_METRICS === 'true') {
      res.writeHead(200, { 'Content-Type': registry.contentType });
      return res.end(await registry.metrics());
    }
    if (!allow(req.socket.remoteAddress ?? 'unknown')) return send(429, { error: 'RATE_LIMITED' });
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (req.method === 'GET' && path === '/') {
        const html = await readFile(new URL('../public/index.html', import.meta.url));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        return res.end(html);
      }
      if (req.method === 'GET' && path === '/health')
        return send(200, { status: 'ok', mode: 'simulation' });
      if (req.method === 'GET' && path === '/ready') {
        try {
          if (pool) await pool.query('SELECT 1');
          return send(200, { status: 'ready', database: pool ? 'reachable' : 'memory-mode' });
        } catch {
          return send(503, { status: 'not_ready', database: 'unreachable' });
        }
      }
      const access = authorize(req.headers.authorization, secret, req.method !== 'GET');
      if (access !== 200)
        return send(access, { error: access === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN' });
      if (req.method === 'GET' && path === '/payments') return send(200, await engine.list());
      if (req.method === 'GET' && path === '/ledger') return send(200, await engine.entries());
      if (req.method === 'GET' && path === '/reconciliation')
        return send(200, await engine.reconcile());
      if (req.method === 'POST' && path === '/payments') {
        if (
          !req.headers['content-type']
            ?.split(';')[0]
            .trim()
            .toLowerCase()
            .match(/^application\/json$/)
        )
          return send(415, { error: 'UNSUPPORTED_MEDIA_TYPE' });
        const chunks: Buffer[] = [];
        let bytes = 0;
        for await (const chunk of req) {
          const part = Buffer.from(chunk);
          bytes += part.length;
          if (bytes > 8192) return send(413, { error: 'PAYLOAD_TOO_LARGE' });
          chunks.push(part);
        }
        const body = Buffer.concat(chunks).toString('utf8');
        const input = JSON.parse(body);
        if (!input || typeof input !== 'object' || Array.isArray(input))
          return send(400, { error: 'INVALID_INPUT' });
        return send(
          200,
          await engine.create(
            req.headers['idempotency-key'] as string,
            input.amount,
            input.currency,
          ),
        );
      }
      return send(404, { error: 'NOT_FOUND' });
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      return send(
        code === 'IDEMPOTENCY_CONFLICT'
          ? 409
          : code === 'INVALID_INPUT' || e instanceof SyntaxError
            ? 400
            : 500,
        {
          error:
            code === 'IDEMPOTENCY_CONFLICT'
              ? code
              : code === 'INVALID_INPUT' || e instanceof SyntaxError
                ? 'INVALID_INPUT'
                : 'INTERNAL_ERROR',
        },
      );
    }
  },
).listen(3000, process.env.BIND_HOST ?? '127.0.0.1', () =>
  console.log('PayGrid sandbox: http://127.0.0.1:3000'),
);
