import test from 'node:test';
import assert from 'node:assert/strict';
import { DiceRooms } from '../dist/dice-rooms.js';
import { saveFinished } from '../dist/dice-service.js';

test('a completed game is retried with the same result if the API is asleep', async () => {
  const rooms = new DiceRooms();
  const room = rooms.create({ id: 'a', name: 'Alice' });
  room.winnerId = 'a';
  room.status = 'finished';
  const sent = [];
  const send = async (path, options) => {
    sent.push({ path, body: JSON.parse(options.body) });
    if (sent.length === 1) throw new Error('API asleep');
    return { saved: true };
  };
  const oldLog = console.error;
  console.error = () => {};
  try {
    await saveFinished(room, send, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
  } finally { console.error = oldLog; }
  assert.equal(sent.length, 2);
  assert.equal(sent[0].path, '/api/dice/internal/finished');
  assert.deepEqual(sent[0].body, sent[1].body);
});
