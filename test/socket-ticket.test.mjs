import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSocketTicket, verifySocketTicket } from '../dist/socket-ticket.js';

const secret = 'a-secret-of-at-least-thirty-two-characters';
const player = { roomId: 'room1', userId: 'user1', name: 'Alice', role: 'player' };

test('a socket ticket expires after twenty seconds', () => {
  const ticket = issueSocketTicket(secret, player, 1_000);
  assert.equal(verifySocketTicket(secret, ticket, 1_001).userId, 'user1');
  assert.equal(verifySocketTicket(secret, ticket, 21_000), null);
});

test('changing the signed payload invalidates the ticket', () => {
  const ticket = issueSocketTicket(secret, player, 1_000);
  const [payload, mac] = ticket.split('.');
  assert.equal(verifySocketTicket(secret, `${payload}x.${mac}`, 1_001), null);
});
