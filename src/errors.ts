export class DomainError extends Error {
  readonly code: 'INVALID_INPUT' | 'IDEMPOTENCY_CONFLICT';

  constructor(code: 'INVALID_INPUT' | 'IDEMPOTENCY_CONFLICT') {
    super(code);
    this.code = code;
    this.name = 'DomainError';
  }
}

/** Map expected domain failures without exposing internal error details. */
export function apiError(error: unknown): { status: number; error: string } {
  if (error instanceof DomainError)
    return { status: error.code === 'IDEMPOTENCY_CONFLICT' ? 409 : 400, error: error.code };
  if (error instanceof SyntaxError) return { status: 400, error: 'INVALID_INPUT' };
  return { status: 500, error: 'INTERNAL_ERROR' };
}
