import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import WebSocket from 'ws';
import { attachChatSockets, chatRoutes } from '../dist/chat-service.js';
import { issueSocketTicket } from '../dist/socket-ticket.js';

test('chat stores messages and shows the server-verified sender after reconnecting', async () => {
  const secret = 'a-secret-of-at-least-thirty-two-characters';
  process.env.SOCKET_TICKET_SECRET = secret;
  process.env.SERVICE_SECRET = secret;
  const unauthenticated = await chatRoutes.request('/ticket', { method: 'POST' });
  assert.equal(unauthenticated.status, 403);
  const allowed = await chatRoutes.request('/ticket', {
    method: 'POST', headers: { 'x-service-secret': secret, 'content-type': 'application/json' },
    body: JSON.stringify({ userId: 'alice-id', name: 'Alice' })
  });
  assert.equal(allowed.status, 200);

  const saved = [];
  const store = {
    async history() { return [...saved]; },
    async save(userId, name, text) {
      const entry = { id: String(saved.length + 1), userId, name, text, sentAt: new Date().toISOString() };
      saved.push(entry);
      return entry;
    }
  };
  const server = createServer();
  attachChatSockets(server, store);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const clients = [];

  async function connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws/chat`);
    clients.push(socket);
    await once(socket, 'open');
    const history = once(socket, 'message');
    const ticket = issueSocketTicket(secret, {
      roomId: 'chat', userId: 'alice-id', name: 'Alice', role: 'player'
    });
    socket.send(JSON.stringify({ type: 'authenticate', payload: { ticket } }));
    return { socket, history: JSON.parse((await history)[0].toString()) };
  }

  try {
    const first = await connect();
    assert.deepEqual(first.history.payload.messages, []);
    const newMessage = once(first.socket, 'message');
    first.socket.send(JSON.stringify({ type: 'chat', payload: { text: 'Hello room', name: 'Mallory' } }));
    const received = JSON.parse((await newMessage)[0].toString());
    assert.equal(received.type, 'chat');
    assert.equal(received.payload.name, 'Alice');
    assert.equal(received.payload.text, 'Hello room');

    const error = once(first.socket, 'message');
    first.socket.send(JSON.stringify({ type: 'chat', payload: { text: 'x'.repeat(501) } }));
    assert.equal(JSON.parse((await error)[0].toString()).type, 'error');
    assert.equal(saved.length, 1);

    const second = await connect();
    assert.equal(second.history.type, 'history');
    assert.deepEqual(second.history.payload.messages, saved);
  } finally {
    const closed = clients.map((socket) => socket.readyState === WebSocket.CLOSED
      ? Promise.resolve() : once(socket, 'close'));
    for (const socket of clients) socket.close();
    await Promise.all(closed);
    await new Promise((resolve) => server.close(resolve));
  }
});
