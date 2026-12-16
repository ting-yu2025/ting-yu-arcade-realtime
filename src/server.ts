import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import { Hono } from 'hono';
import { diceRoutes, attachDiceSockets } from './dice-service.js';
import { chatRoutes, attachChatSockets } from './chat-service.js';

export const app = new Hono();
app.route('/internal/dice', diceRoutes);
app.route('/internal/chat', chatRoutes);
app.get('/health', (c) => c.json({ status: 'ok' }));
app.notFound((c) => c.json({ error: 'Not found' }, 404));

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const port = Number(process.env.PORT || 3001);
  const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' });
  attachDiceSockets(server as Server);
  attachChatSockets(server as Server);
  server.on('upgrade', (request, socket) => {
    if (request.url !== '/ws/dice' && request.url !== '/ws/chat') socket.destroy();
  });
  console.log(`Realtime listening on port ${port}`);
}
