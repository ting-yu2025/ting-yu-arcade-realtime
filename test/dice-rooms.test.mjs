import test from 'node:test';
import assert from 'node:assert/strict';
import { DiceRooms } from '../dist/dice-rooms.js';

function startedRoom() {
  const rooms = new DiceRooms();
  const room = rooms.create({ id: 'a', name: 'Alice' });
  rooms.join(room.id, { id: 'b', name: 'Bob' });
  rooms.join(room.id, { id: 'c', name: 'Carol' });
  for (const id of ['a', 'b', 'c']) rooms.setConnected(room.id, id, true);
  rooms.start(room.id, 'a', () => 0);
  return { rooms, id: room.id };
}

test('three connected players are needed to start', () => {
  const rooms = new DiceRooms();
  const room = rooms.create({ id: 'a', name: 'Alice' });
  rooms.join(room.id, { id: 'b', name: 'Bob' });
  assert.throws(() => rooms.start(room.id, 'a'));
});

test('a player sees their dice and only the others’ counts', () => {
  const { rooms, id } = startedRoom();
  const view = rooms.view(id, 'a');
  assert.deepEqual(view.yourDice, [1, 1, 1, 1, 1]);
  assert.equal(view.players[1].diceCount, 5);
  assert.equal('dice' in view.players[1], false);
  assert.throws(() => rooms.view(id, 'outsider'));
  assert.throws(() => rooms.join(id, { id: 'd', name: 'Dave' }));
});

test('a spectator sees no private dice before a challenge', () => {
  const { rooms, id } = startedRoom();
  const view = rooms.spectatorView(id);
  assert.equal(view.yourId, null);
  assert.deepEqual(view.yourDice, []);
  assert.equal(view.players.length, 3);
  assert.equal(view.players.every((player) => !('dice' in player)), true);
  assert.equal(view.lastChallenge, null);
});

test('the server enforces turns and resolves challenges', () => {
  const { rooms, id } = startedRoom();
  assert.throws(() => rooms.bid(id, 'b', { quantity: 1, face: 2 }));
  rooms.bid(id, 'a', { quantity: 2, face: 2 });
  assert.equal(rooms.view(id, 'b').turnPlayerId, 'b');
  rooms.challenge(id, 'b', () => 0);
  assert.equal(rooms.view(id, 'a').players[1].diceCount, 4);
  assert.equal(rooms.view(id, 'a').lastChallenge.matching, 15);
  assert.deepEqual(rooms.view(id, 'a').lastChallenge.bid, { quantity: 2, face: 2 });
});
