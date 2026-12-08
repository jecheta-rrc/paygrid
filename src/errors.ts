/** Map expected domain failures without exposing internal error details. */
export function apiError(error: unknown): { status: number; error: string } {
  const code = error instanceof Error ? error.message : '';
  if (code === 'IDEMPOTENCY_CONFLICT') return { status: 409, error: code };
  if (code === 'INVALID_INPUT' || error instanceof SyntaxError)
    return { status: 400, error: 'INVALID_INPUT' };
  return { status: 500, error: 'INTERNAL_ERROR' };
}
