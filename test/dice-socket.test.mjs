import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import WebSocket from 'ws';
import { attachDiceSockets, diceRooms, diceRoutes } from '../dist/dice-service.js';
import { issueSocketTicket, verifySocketTicket } from '../dist/socket-ticket.js';

test('three sockets receive separate private views after a bid', async () => {
  const secret = 'a-secret-of-at-least-thirty-two-characters';
  process.env.SOCKET_TICKET_SECRET = secret;
  process.env.SERVICE_SECRET = secret;
  const blocked = await diceRoutes.request('/rooms', { method: 'POST' });
  assert.equal(blocked.status, 403);
  const room = diceRooms.create({ id: 'a', name: 'Alice' });
  diceRooms.join(room.id, { id: 'b', name: 'Bob' });
  diceRooms.join(room.id, { id: 'c', name: 'Carol' });
  const server = createServer();
  attachDiceSockets(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const clients = [];
  try {
    for (const [id, name] of [['a', 'Alice'], ['b', 'Bob'], ['c', 'Carol']]) {
      const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws/dice`);
      clients.push(socket);
      await once(socket, 'open');
      const state = once(socket, 'message');
      socket.send(JSON.stringify({ type: 'authenticate', payload: {
        ticket: issueSocketTicket(secret, { roomId: room.id, userId: id, name, role: 'player' })
      } }));
      await state;
    }
    diceRooms.start(room.id, 'a', () => 0);
    const updates = clients.map((socket) => once(socket, 'message'));
    clients[0].send(JSON.stringify({ type: 'bid', payload: { quantity: 2, face: 2 } }));
    const views = (await Promise.all(updates)).map(([raw]) => JSON.parse(raw.toString()).payload);
    assert.equal(views[0].yourId, 'a');
    assert.equal(views[1].yourId, 'b');
    assert.equal(views[2].yourId, 'c');
    assert.deepEqual(views[0].yourDice, [1, 1, 1, 1, 1]);
    assert.equal('dice' in views[0].players[1], false);
    assert.equal(views[1].turnPlayerId, 'b');
  } finally {
    const closed = clients.map((socket) => socket.readyState === WebSocket.CLOSED
      ? Promise.resolve() : once(socket, 'close'));
    for (const socket of clients) socket.close();
    await Promise.all(closed);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('anonymous spectators receive live public views and cannot bid', async () => {
  const secret = 'a-secret-of-at-least-thirty-two-characters';
  process.env.SOCKET_TICKET_SECRET = secret;
  process.env.SERVICE_SECRET = secret;
  const room = diceRooms.create({ id: 'a', name: 'Alice' });
  diceRooms.join(room.id, { id: 'b', name: 'Bob' });
  diceRooms.join(room.id, { id: 'c', name: 'Carol' });
  for (const id of ['a', 'b', 'c']) diceRooms.setConnected(room.id, id, true);
  diceRooms.start(room.id, 'a', () => 0);

  const watch = await diceRoutes.request(`/rooms/${room.id}/watch`, {
    headers: { 'x-service-secret': secret }
  });
  assert.equal(watch.status, 200);
  assert.deepEqual((await watch.json()).game.yourDice, []);
  const ticketResponse = await diceRoutes.request(`/rooms/${room.id}/watch-ticket`, {
    method: 'POST', headers: { 'x-service-secret': secret }
  });
  assert.equal(ticketResponse.status, 200);
  const { ticket } = await ticketResponse.json();
  assert.equal(verifySocketTicket(secret, ticket).role, 'spectator');

  const server = createServer();
  attachDiceSockets(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const clients = [];
  try {
    const spectator = new WebSocket(`ws://127.0.0.1:${address.port}/ws/dice`);
    clients.push(spectator);
    await once(spectator, 'open');
    const firstState = once(spectator, 'message');
    spectator.send(JSON.stringify({ type: 'authenticate', payload: { ticket } }));
    const firstView = JSON.parse((await firstState)[0].toString()).payload;
    assert.equal(firstView.yourId, null);
    assert.deepEqual(firstView.yourDice, []);
    assert.equal(firstView.players.every((p) => !('dice' in p)), true);

    const error = once(spectator, 'message');
    spectator.send(JSON.stringify({ type: 'bid', payload: { quantity: 1, face: 2 } }));
    assert.equal(JSON.parse((await error)[0].toString()).type, 'error');
    assert.equal(diceRooms.get(room.id).lastBid, null);

    const player = new WebSocket(`ws://127.0.0.1:${address.port}/ws/dice`);
    clients.push(player);
    await once(player, 'open');
    const spectatorJoinUpdate = once(spectator, 'message');
    const playerJoinUpdate = once(player, 'message');
    player.send(JSON.stringify({ type: 'authenticate', payload: { ticket: issueSocketTicket(secret,
      { roomId: room.id, userId: 'a', name: 'Alice', role: 'player' }) } }));
    await Promise.all([spectatorJoinUpdate, playerJoinUpdate]);
    const bidUpdate = once(spectator, 'message');
    player.send(JSON.stringify({ type: 'bid', payload: { quantity: 2, face: 2 } }));
    const updatedView = JSON.parse((await bidUpdate)[0].toString()).payload;
    assert.deepEqual(updatedView.lastBid.bid, { quantity: 2, face: 2 });
    assert.deepEqual(updatedView.yourDice, []);
  } finally {
    const closed = clients.map((socket) => socket.readyState === WebSocket.CLOSED
      ? Promise.resolve() : once(socket, 'close'));
    for (const socket of clients) socket.close();
    await Promise.all(closed);
    await new Promise((resolve) => server.close(resolve));
  }
});
