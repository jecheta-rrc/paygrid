import jwt from 'jsonwebtoken';
export type Role = 'admin' | 'operator' | 'auditor';
export function authorize(header: string | undefined, secret: string, write = false) {
  if (!header?.startsWith('Bearer ')) return 401;
  try {
    const p = jwt.verify(header.slice(7), secret, {
      algorithms: ['HS256'],
      issuer: 'paygrid',
      audience: 'paygrid-api',
    });
    if (
      typeof p === 'string' ||
      !p.sub ||
      typeof p.exp !== 'number' ||
      !['admin', 'operator', 'auditor'].includes(p.role)
    )
      return 401;
    return write && p.role === 'auditor' ? 403 : 200;
  } catch {
    return 401;
  }
}
export function limiter(max = 120, windowMs = 60000) {
  const buckets = new Map<string, { count: number; until: number }>();
  return (key: string, now = Date.now()) => {
    for (const [k, v] of buckets) if (v.until <= now) buckets.delete(k);
    let b = buckets.get(key);
    if (!b) {
      if (buckets.size >= 10000) return false;
      b = { count: 0, until: now + windowMs };
      buckets.set(key, b);
    }
    return ++b.count <= max;
  };
}
