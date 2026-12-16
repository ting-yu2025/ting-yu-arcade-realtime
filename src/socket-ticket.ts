import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export type TicketClaims = {
  roomId: string;
  userId: string;
  name: string;
  role: 'player' | 'spectator';
  expiresAt: number;
  nonce: string;
};

function signature(secret: string, payload: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

export function issueSocketTicket(
  secret: string,
  player: Pick<TicketClaims, 'roomId' | 'userId' | 'name' | 'role'>,
  now = Date.now()
): string {
  if (secret.length < 32) throw new Error('SOCKET_TICKET_SECRET must be at least 32 characters');
  const claims: TicketClaims = {
    ...player, expiresAt: now + 20_000, nonce: randomBytes(16).toString('hex')
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${payload}.${signature(secret, payload).toString('base64url')}`;
}

export function verifySocketTicket(secret: string, ticket: string, now = Date.now()): TicketClaims | null {
  if (secret.length < 32) return null;
  const parts = ticket.split('.');
  if (parts.length !== 2 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return null;
  const expected = signature(secret, parts[0]);
  const received = Buffer.from(parts[1], 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  try {
    const claims: unknown = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (typeof claims !== 'object' || claims === null) return null;
    const value = claims as Record<string, unknown>;
    if (typeof value.roomId !== 'string' || typeof value.userId !== 'string' ||
        typeof value.name !== 'string' || typeof value.nonce !== 'string' ||
        (value.role !== 'player' && value.role !== 'spectator') ||
        typeof value.expiresAt !== 'number' || value.expiresAt <= now || value.expiresAt > now + 20_000) {
      return null;
    }
    return value as TicketClaims;
  } catch {
    return null;
  }
}
