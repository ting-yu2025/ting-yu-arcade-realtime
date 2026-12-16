import { timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';

export function hasServiceSecret(c: Context): boolean {
  const expected = process.env.SERVICE_SECRET;
  const received = c.req.header('x-service-secret');
  if (!expected || expected.length < 32 || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
