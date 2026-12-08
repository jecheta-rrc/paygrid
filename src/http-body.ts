import { DomainError } from './errors.ts';

export async function readJsonBody(
  stream: AsyncIterable<Buffer | string>,
): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of stream) {
    const part = Buffer.from(chunk);
    bytes += part.length;
    if (bytes > 8192) return null;
    chunks.push(part);
  }
  const input: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new DomainError('INVALID_INPUT');
  return input as Record<string, unknown>;
}
